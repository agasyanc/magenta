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
  around_save :persist_snapshot
  after_destroy :release_originals

  belongs_to :workspace, foreign_key: :workspace_id
  after_update_commit :announce_revision, if: :saved_change_to_lock_version?
  validates :name, presence: true, length: { maximum: 120 }
  validate :magenta_document, if: :will_save_change_to_content?

  def snapshots
    DocumentSnapshots.new(self)
  end

  private
    def persist_snapshot(&save)
      assets = @validated_assets.last if @validated_assets && @validated_assets.first == content
      snapshots.persist!(validated_assets: assets, &save)
    ensure
      @validated_assets = nil
    end

    # Revision bindings cascade on permanent deletion. Trashing a file
    # does not invoke this callback. Blob purge waits for commit.
    def release_originals
      WorkspaceResource.where(workspace_id: workspace_id, unreferenced_at: nil).where.missing(:revision_assets).find_each(&:destroy!)
    end

    def announce_revision
      DocumentChannel.publish(id, type: "revision", revision: lock_version) if workspace.kind == "team"
    rescue StandardError => error
      # The write already committed. Clients also check for missed revisions.
      Rails.error.report(error, handled: true)
    end

    def same_workspace
      errors.add(:project, :invalid) if project_id && project&.workspace_id != workspace_id
    end

    def magenta_document
      @validated_assets = nil
      data = JSON.parse(content.to_s)
      if data.is_a?(Hash) && data["format"] == "magenta" && data["version"].is_a?(Integer) &&
          data["version"].between?(1, DocumentDelta::MAX_VERSION) && data["id"].is_a?(String) &&
          data["id"].present? && data["name"].is_a?(String) && data["objects"].is_a?(Array) && data["assets"].is_a?(Array)
        if data["version"] >= 13
          DocumentDelta.new(data).validate_references
        elsif data.key?("pages") || data.key?("library") || data["objects"].any? { |item| item.is_a?(Hash) && item.key?("pageId") }
          raise DocumentDelta::Invalid
        end
        # A copy-on-write key also detects in-place edits between callbacks.
        @validated_assets = [ content.dup.freeze, data["assets"] ]
        return
      end

      errors.add(:content, :invalid)
    rescue JSON::ParserError, DocumentDelta::Invalid
      errors.add(:content, :invalid)
    end
end
