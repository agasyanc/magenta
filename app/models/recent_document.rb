class RecentDocument < ApplicationRecord
  belongs_to :membership
  belongs_to :server_file, primary_key: :id

  LIMIT = 50

  def self.record!(member, file)
    transaction do
      upsert({ membership_id: member.id, server_file_id: file.id, opened_at: Time.current },
        unique_by: %i[membership_id server_file_id])
      history = where(membership_id: Membership.where(user_id: member.user_id).select(:id))
      where(id: history.order(opened_at: :desc, id: :desc).offset(LIMIT).select(:id)).delete_all
    end
  end

  def self.for_account(account, personal, teams:)
    memberships = account.memberships.where(workspace_id: personal.id)
    memberships = memberships.or(account.memberships.where(workspace_id: Workspace.where(kind: "team"))) if teams
    entries = where(membership_id: memberships.select(:id)).order(opened_at: :desc, id: :desc)
      .limit(LIMIT).includes(membership: :workspace)
    # A history entry is never a grant. Resolve current file and project access
    # independently, including direct grants inside a hidden project.
    cards = {}
    entries.group_by(&:membership).each do |member, rows|
      workspace = member.workspace
      access = workspace.id == personal.id ? nil : TeamAccess.new(member)
      scope = workspace.server_files.active.where(id: rows.map(&:server_file_id))
      scope = access.visible_files(scope) if access
      projects = workspace.projects.where(id: scope.select(:project_id))
      projects = projects.where(id: access.visible_projects) if access
      names = projects.pluck(:id, :name).to_h
      scope.select(:id, :name, :lock_version, :updated_at, :project_id, :restricted).each do |file|
        cards[file.id] = file.as_json(only: %i[id name lock_version updated_at]).merge(
          team: access && member.summary, role: access&.file(file),
          project: file.project_id ? names[file.project_id] : "Unfiled")
      end
    end
    entries.filter_map { |entry| cards[entry.server_file_id]&.merge(opened_at: entry.opened_at) }
  end
end
