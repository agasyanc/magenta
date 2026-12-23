class ServerFile < ApplicationRecord
  MAX_BYTES = 32.megabytes

  # A save in flight must not follow a file into trash or a different workspace.
  query_constraints :id, :workspace_id, :trashed_at
  scope :active, -> { where(trashed_at: nil) }
  scope :trashed, -> { where.not(trashed_at: nil) }
  scope :expired, ->(days) { where(trashed_at: ..days.days.ago) }

  belongs_to :project, foreign_key: :project_id, optional: true
  validate :same_workspace, if: :will_save_change_to_project_id?

  has_many :discussions, foreign_key: :server_file_id, primary_key: :id
  has_many :versions, foreign_key: :server_file_id, primary_key: :id, inverse_of: :server_file, class_name: "ServerFileVersion", dependent: :delete_all
  after_save :record_version, if: -> { saved_change_to_id? || saved_change_to_lock_version? }

  belongs_to :workspace, foreign_key: :workspace_id
  after_update_commit :announce_revision, if: :saved_change_to_lock_version?
  validates :name, presence: true, length: { maximum: 120 }
  validate :magenta_document, if: :will_save_change_to_content?

  private
    def announce_revision
      DocumentChannel.publish(id, type: "revision", revision: lock_version) if workspace.kind == "team"
    rescue StandardError => error
      # The write already committed. Clients also check for missed revisions.
      Rails.error.report(error, handled: true)
    end

    def same_workspace
      errors.add(:project, :invalid) if project_id && project&.workspace_id != workspace_id
    end

    def record_version
      versions.create!(number: lock_version, name: name, content: content, created_at: updated_at)
    end

    def magenta_document
      data = JSON.parse(content.to_s)
      return if data.is_a?(Hash) && data["format"] == "magenta" && (1..12).include?(data["version"]) &&
        data["id"].is_a?(String) && data["id"].present? && data["name"].is_a?(String) &&
        data["objects"].is_a?(Array) && data["assets"].is_a?(Array)

      errors.add(:content, :invalid)
    rescue JSON::ParserError
      errors.add(:content, :invalid)
    end
end
