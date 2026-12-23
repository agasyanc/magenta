class AccessRule < ApplicationRecord
  ROLES = %w[editor commenter viewer none].freeze
  belongs_to :membership
  belongs_to :project, optional: true
  belongs_to :server_file, optional: true, foreign_key: :server_file_id, primary_key: :id
  validates :role, inclusion: { in: ROLES }
  validate :same_workspace

  private
    def same_workspace
      resource = project || server_file
      errors.add(:membership, :invalid) unless resource && resource.workspace_id == membership&.workspace_id
    end
end
