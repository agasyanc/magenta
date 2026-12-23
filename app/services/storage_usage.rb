# Logical storage counts each saved revision once, even though SQLite also
# holds a copy of the head. Original bytes are charged once per workspace.
class StorageUsage
  PAGE = 40
  MEASURES = %i[documents current versions history trashed trash originals resources total].freeze

  def initialize(owner)
    @owner = owner
  end

  def overview
    # Keep binary joins independent of the scene aggregates. One revision
    # may use several IDs for the same original.
    originals = WorkspaceResource.joins(:blob).group(:workspace_id)
      .pluck(:workspace_id, Arel.sql("COUNT(*)"), Arel.sql("SUM(active_storage_blobs.byte_size)"))
      .to_h { |id, count, size| [ id, [ count, size ] ] }
    personal = Membership.joins(:user, :workspace).where(workspaces: { kind: "personal" })
      .pluck(:workspace_id, "users.name").to_h
    usage = ServerFile.joins(:versions).group(:workspace_id).pluck(:workspace_id, *measures).index_by(&:first)
    rows = Workspace.pluck(:id, :name, :kind).filter_map do |id, name, kind|
      next if kind == "guest" && !usage[id] && !originals[id]

      _, documents, current, versions, history, trashed, trash = usage[id]
      count, size = originals[id]
      values = { documents: documents.to_i, current: current.to_i, versions: versions.to_i, history: history.to_i,
        trashed: trashed.to_i, trash: trash.to_i, originals: count.to_i, resources: size.to_i }
      values[:total] = values.values_at(:current, :history, :trash, :resources).sum
      values.merge(id: id, name: personal[id] || name, kind: kind)
    end
    { workspaces: rows.sort_by { |row| [ -row[:total], row[:id] ] },
      totals: MEASURES.index_with { |key| rows.sum { |row| row[key] } }, disk: disk }
  end

  def details(workspace, section, offset, file_id: nil)
    case section
    when "history"
      file = workspace.server_files.select(:id, :lock_version).find(file_id)
      visible = visible_titles(workspace, [ file.id ]).key?(file.id)
      versions = file.versions.order(number: :desc).limit(PAGE + 1).offset(offset)
        .pluck(:id, :number, :label, :created_at, Arel.sql("octet_length(content)"))
      links = RevisionAsset.where(server_file_version_id: versions.map(&:first))
        .distinct.select("server_file_version_id AS entry_id", :workspace_resource_id)
      sizes = referenced_sizes(workspace, links)
      items = versions.map do |id, number, label, date, bytes|
        { number: number, label: visible ? label : nil, date: date, bytes: bytes, resources: sizes[id].to_i,
          head: number == file.lock_version }
      end
    when "resources"
      items = workspace.workspace_resources.joins(:blob).left_joins(revision_assets: :server_file_version)
        .group("workspace_resources.id").order("active_storage_blobs.byte_size DESC", "workspace_resources.id")
        .offset(offset).limit(PAGE + 1).pluck("workspace_resources.id", "active_storage_blobs.byte_size",
          Arel.sql("COUNT(DISTINCT server_file_versions.server_file_id)"), Arel.sql("COUNT(DISTINCT revision_assets.server_file_version_id)"))
        .map { |id, bytes, files, revisions| { id: id, bytes: bytes, files: files, revisions: revisions } }
    when "documents", "trash"
      scope = section == "trash" ? workspace.server_files.trashed : workspace.server_files.active
      records = scope.joins(:versions).group("server_files.id").order(Arel.sql("SUM(octet_length(server_file_versions.content)) DESC, server_files.id"))
        .offset(offset).limit(PAGE + 1)
        .pluck("server_files.id", Arel.sql("octet_length(server_files.content)"),
          Arel.sql("COUNT(*) - 1"), Arel.sql("SUM(octet_length(server_file_versions.content)) - octet_length(server_files.content)"))
      ids = records.map(&:first)
      titles = visible_titles(workspace, ids)
      links = RevisionAsset.joins(:server_file_version).where(server_file_versions: { server_file_id: ids })
        .distinct.select("server_file_versions.server_file_id AS entry_id", :workspace_resource_id)
      sizes = referenced_sizes(workspace, links)
      items = records.map do |id, current, versions, history|
        { id: id, name: titles[id], current: current, versions: versions, history: history, resources: sizes[id].to_i }
      end
    else
      raise ActiveRecord::RecordNotFound
    end
    { items: items.first(PAGE), more: items.size > PAGE, page_size: PAGE }
  end

  private
    def measures
      [
        Arel.sql("COUNT(*) FILTER (WHERE trashed_at IS NULL AND number = lock_version)"),
        Arel.sql("SUM(octet_length(server_file_versions.content)) FILTER (WHERE trashed_at IS NULL AND number = lock_version)"),
        Arel.sql("COUNT(*) FILTER (WHERE trashed_at IS NULL AND number != lock_version)"),
        Arel.sql("SUM(octet_length(server_file_versions.content)) FILTER (WHERE trashed_at IS NULL AND number != lock_version)"),
        Arel.sql("COUNT(*) FILTER (WHERE trashed_at IS NOT NULL AND number = lock_version)"),
        Arel.sql("SUM(octet_length(server_file_versions.content)) FILTER (WHERE trashed_at IS NOT NULL)")
      ]
    end

    def referenced_sizes(workspace, links)
      workspace.workspace_resources.joins(:blob)
        .joins("JOIN (#{links.to_sql}) links ON links.workspace_resource_id = workspace_resources.id")
        .group("links.entry_id").sum("active_storage_blobs.byte_size")
    end

    def visible_titles(workspace, ids)
      membership = @owner.memberships.find_by(workspace_id: workspace.id)
      return {} unless membership

      scope = workspace.server_files.where(id: ids)
      scope = TeamAccess.new(membership).visible_files(scope) if workspace.kind == "team"
      scope.pluck(:id, :name).to_h
    end

    def disk
      path = ServerFile.connection_db_config.database
      db = ServerFile.connection
      { database: File.size?(path).to_i, wal: File.size?("#{path}-wal").to_i,
        reusable: db.select_value("PRAGMA freelist_count") * db.select_value("PRAGMA page_size"),
        pending: WorkspaceResource.where.not(unreferenced_at: nil).joins(:blob).sum("active_storage_blobs.byte_size"),
        backups: ServerBackup.list.sum { |row| row[:bytes] } }
    end
end
