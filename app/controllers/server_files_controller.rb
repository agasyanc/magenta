class ServerFilesController < WorkspaceController
  after_action only: %i[organize] do
    DocumentChannel.recheck(@workspace.id) if response.successful? && %w[move trash restore].include?(params[:operation])
  end

  CARD = %i[id name lock_version updated_at project_id favorite trashed_at].freeze

  def library
    # Personal installations may run without a background worker.
    @workspace.server_files.expired(@settings.trash_days).select(:id, :workspace_id, :trashed_at, :lock_version).find_each(&:destroy!) unless @access && @access.base != "owner"
    cards = all_files.select(*CARD, :restricted).order(updated_at: :desc, id: :desc)
    folders = projects.select(:id, :name).order(:name)
    render json: {
      projects: folders.map { |p| { id: p.id, name: p.name, role: @access&.project(p.id), standard: @access&.standard_project?(p.id) } },
      files: cards.map { |record| card(record) }, role: @access&.base,
      trash_days: @settings.trash_days
    }
  end

  def preview
    render json: all_files.select(:id, :content, :lock_version).find(params[:id])
  end

  def organize
    scope = all_files
    scope = scope.select(*CARD, :workspace_id, :restricted) unless params[:operation] == "rename"
    file = scope.find(params[:id])
    return head :conflict unless file.lock_version == params[:lock_version] && file.trashed_at.as_json == params[:trashed_at]

    require_editor!(file) unless params[:operation] == "favorite" && !file.trashed_at
    if file.trashed_at
      return head :conflict unless params[:operation] == "restore"
      change_metadata(file, trashed_at: nil)
    else
      case params[:operation]
      when "move"
        return head :bad_request unless params.key?(:project_id)
        # Moving can expose private content or bypass a project restriction.
        destination = project_id
        if @access && @access.base != "owner"
          raise Forbidden unless @access.movable?(file) && @access.standard_project?(destination)
        end
        change_metadata(file, project_id: destination)
      when "favorite"
        return head :bad_request unless [ true, false ].include?(params[:favorite])
        if @access
          stars = @access.membership.team_favorites
          params[:favorite] ? stars.find_or_create_by!(server_file_id: file.id) : stars.where(server_file_id: file.id).delete_all
        else
          change_metadata(file, favorite: params[:favorite])
        end
      when "trash"
        change_metadata(file, trashed_at: Time.current)
      when "rename"
        return head :bad_request unless params[:name].is_a?(String)

        name = params[:name].strip
        content = JSON.parse(file.content).merge("name" => name).to_json
        return head 413 if content.bytesize > ServerFile::MAX_BYTES

        file.update!(name: name, content: content)
      else
        return head :bad_request
      end
    end
    render json: card(file)
  end

  # Confirm exactly the documents shown in the dialog. A later deletion or
  # restore in another tab must not be included in this operation.
  def empty_trash
    require_owner!
    expected = params.expect(documents: [ [ :id, :trashed_at ] ]).to_h { |row| [ row[:id], row[:trashed_at] ] }
    ServerFile.transaction do
      entries = @workspace.server_files.trashed.select(:id, :workspace_id, :trashed_at, :lock_version).to_a
      actual = entries.to_h { |file| [ file.id, file.trashed_at.as_json ] }
      raise ActiveRecord::StaleObjectError unless actual == expected

      entries.each(&:destroy!)
    end
    head :no_content
  end

  def destroy
    require_owner!
    file = @workspace.server_files.trashed.find(params[:id])
    return head :conflict unless file.trashed_at.as_json == params[:trashed_at]

    file.destroy!
    head :no_content
  end

  def index
    render json: files.select(:id, :name, :lock_version, :updated_at).order(updated_at: :desc)
  end

  def show
    since = params[:since]
    file = files.select(:id, :project_id, :restricted, :name, :lock_version, :created_at, :updated_at)
      .find_by(id: params[:id], lock_version: since) if since.is_a?(String) && since.match?(/\A[0-9]{1,18}\z/)
    file ||= files.find(params[:id])
    data = file.as_json(only: %i[id name lock_version created_at updated_at])
    data["role"] = @access.file(file) if @access
    if file.has_attribute?(:content)
      delta = changes_since(file, since) if @access && params[:delta] == "1"
      if delta
        data.merge!(delta: delta, from_version: since.to_i)
      else
        data["content"] = file.content
      end
    end
    render json: data
  end

  def create
    require_project_editor!(project_id)
    token = request.headers["Idempotency-Key"]
    return write files.new(project_id: project_id), :created unless token
    return head :bad_request unless token.match?(/\A[a-f0-9]{32}\z/)

    existing = all_files.find_by(creation_token: token)
    return replay(existing) if existing

    write files.new(creation_token: token, project_id: project_id), :created
  rescue ActiveRecord::RecordNotUnique
    replay(all_files.find_by!(creation_token: token))
  end

  def update
    file = files.find(params[:id])
    require_editor!(file)
    if params[:lock_version] != file.lock_version
      return replay(file) if request.headers["Idempotency-Key"].present?
      return head :conflict
    end

    return apply_delta(file) if params.key?(:delta)

    write file, :ok
  end

  private
    def changes_since(file, since)
      return unless since.is_a?(String) && since.match?(/\A[0-9]{1,18}\z/) && since.to_i < file.lock_version

      previous = file.versions.where(number: since.to_i).pick(:content)
      DocumentDelta.between(previous, file.content) if previous
    end

    def apply_delta(file)
      return head :bad_request unless @access && request.media_type == "application/json" && !params.key?(:content)
      return head 413 if request.raw_post.bytesize > ServerFile::MAX_BYTES * 2

      # Preserve nulls in nested array values when parsing serialized artwork.
      delta = JSON.parse(request.raw_post)["delta"]
      content = DocumentDelta.new(file.content).apply(delta)
      return head 413 if content.bytesize > ServerFile::MAX_BYTES

      file.update!(content: content)
      render json: file, only: %i[id name lock_version updated_at]
    rescue DocumentDelta::Unsupported
      head :unsupported_media_type
    rescue DocumentDelta::Invalid, JSON::ParserError
      head :unprocessable_content
    end

    def card(file)
      data = file.as_json(only: CARD)
      if @access
        @stars ||= @access.membership.team_favorites.pluck(:server_file_id).to_set
        data["favorite"] = @stars.include?(file.id)
        data["role"] = @access.file(file)
        data["movable"] = @access.movable?(file)
        data["project_id"] = nil if @access.project(file.project_id) == "none"
      end
      data
    end

    def project_id
      return if params[:project_id].nil?
      raise ActiveRecord::RecordNotFound unless params[:project_id].is_a?(Integer)

      projects.find(params[:project_id]).id
    end

    # Organization changes leave the document revision and modified time intact.
    def change_metadata(file, attributes)
      raise ActiveRecord::StaleObjectError unless file.update_columns(attributes)
    end

    # A previous request may have committed before the connection dropped.
    def replay(file)
      require_editor!(file)
      return head :conflict if file.trashed_at
      return head :conflict unless file.name == params[:name] && file.content == params[:content]

      render json: file, only: [ :id, :name, :lock_version, :updated_at ]
    end

    def write(file, status)
      content = params[:content]
      return head :bad_request unless content.is_a?(String) && params[:name].is_a?(String)
      return head 413 if content.bytesize > ServerFile::MAX_BYTES

      file.update!(name: params[:name].strip, content: content)
      render json: file, only: [ :id, :name, :lock_version, :updated_at ], status: status
    end
end
