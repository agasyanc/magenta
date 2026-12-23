class WorkspaceResource < ApplicationRecord
  belongs_to :workspace
  belongs_to :blob, class_name: "ActiveStorage::Blob"
  has_many :revision_assets, dependent: :restrict_with_exception
  after_destroy_commit { blob.purge_later }

  # The head write has already acquired SQLite's writer lock. The unique
  # workspace/digest index also protects against duplicate reservations.
  def self.store!(workspace_id, bytes)
    digest = Digest::SHA256.hexdigest(bytes)
    existing = find_by(workspace_id: workspace_id, digest: digest)
    if existing
      existing.update!(unreferenced_at: nil) if existing.unreferenced_at
      existing
    else
      blob = ActiveStorage::Blob.new(filename: "original", content_type: "application/octet-stream")
      transaction do |tx|
        tx.after_rollback { blob.delete }
        blob.upload(StringIO.new(bytes), identify: false)
        blob.save!
        create!(workspace_id: workspace_id, digest: digest, blob: blob)
      end
    end
  end

  def download
    bytes = blob.download
    raise SnapshotAssets::Corrupt unless Digest::SHA256.hexdigest(bytes) == digest

    bytes
  end

  # Claim transfers every file, including trash and history, in one transaction.
  def self.transfer_all!(source, destination)
    where(workspace: source).find_each do |resource|
      existing = find_by(workspace: destination, digest: resource.digest)
      if existing
        existing.update!(unreferenced_at: nil) if existing.unreferenced_at && resource.revision_assets.exists?
        resource.revision_assets.update_all(workspace_resource_id: existing.id)
        resource.destroy!
      else
        resource.update!(workspace: destination)
      end
    end
  end
end
