class PurgeTrashJob < ApplicationJob
  def perform
    ServerFile.expired(InstanceSetting.current.trash_days).select(:id, :workspace_id, :trashed_at, :lock_version).find_each(&:destroy!)
  end
end
