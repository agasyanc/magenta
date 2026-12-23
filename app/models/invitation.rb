class Invitation < ApplicationRecord
  belongs_to :issuer, class_name: "User"
  belongs_to :workspace, optional: true
  validates :email, format: { with: Devise.email_regexp }, allow_nil: true
  scope :available, -> { where(used_at: nil, revoked_at: nil).where("expires_at > ?", Time.current) }
  scope :instance_links, -> { where(workspace_id: nil) }

  def self.issue!(issuer, email, **attributes)
    token = SecureRandom.urlsafe_base64(32)
    create!(issuer: issuer, email: email.presence, digest: Digest::SHA256.hexdigest(token), expires_at: 7.days.from_now, **attributes)
    token
  end

  # Call inside the transaction that creates the account or membership.
  def self.consume!(token, email)
    links = available.where(digest: Digest::SHA256.hexdigest(token), email: [ nil, email ])
    raise ActiveRecord::RecordNotFound unless links.update_all(used_at: Time.current) == 1

    find_by!(digest: Digest::SHA256.hexdigest(token))
  end

  def join!(user)
    raise ActiveRecord::RecordNotFound unless workspace&.kind == "team"

    manager = workspace.memberships.find_by!(user: issuer)
    raise ActiveRecord::RecordNotFound unless manager.manager? && (role != "admin" || manager.role == "owner")

    member = workspace.memberships.find_or_initialize_by(user: user)
    if project_id || server_file_id
      resource = project_id ? workspace.projects.find(project_id) : workspace.server_files.active.find(server_file_id)
      access = TeamAccess.new(manager)
      raise ActiveRecord::RecordNotFound unless access.manage?(project_id ? access.project(project_id) : access.file(resource))
      raise ActiveRecord::RecordNotFound if member.manager? || !AccessRule::ROLES.excluding("none").include?(role)

      member.update!(role: "viewer", limited: true) if member.new_record?
      member.access_rules.find_or_initialize_by(project_id: project_id, server_file_id: server_file_id).update!(role: role)
    else
      raise ActiveRecord::RecordNotFound if member.persisted? && !member.limited?

      member.update!(role: role, limited: false)
    end
    member
  end
end
