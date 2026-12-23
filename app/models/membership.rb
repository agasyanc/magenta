class Membership < ApplicationRecord
  ROLES = %w[owner admin editor commenter viewer].freeze
  has_many :access_rules
  has_many :team_favorites
  belongs_to :user
  belongs_to :workspace
  validates :role, inclusion: { in: ROLES }
  validate :workspace_accepts_member

  scope :teams, -> { joins(:workspace).where(workspaces: { kind: "team" }) }

  def manager?
    !limited? && %w[owner admin].include?(role)
  end

  def sync_key
    Digest::SHA256.hexdigest("#{workspace.sync_key}/#{id}/#{user_id}")
  end

  def summary
    { id: workspace_id, name: workspace.name, role: limited? ? "limited" : role, key: sync_key }
  end

  private
    def workspace_accepts_member
      return unless workspace
      errors.add(:workspace, :invalid) if workspace.kind == "guest" || (workspace.kind == "personal" && role != "owner")
    end
end
