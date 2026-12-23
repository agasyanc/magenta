class PruneVersionsJob < ApplicationJob
  def perform
    policy = VersionRetention.current
    policy.with_lock do
      return if VersionRetention.busy?

      if policy.enabled? && (!policy.last_run || Time.iso8601(policy.last_run.fetch("at")) <= 24.hours.ago)
        VersionCleanup.new(policy).apply!(source: "automatic")
      end
    end

    # References can reappear during the grace period, including via undo
    # or a guest transfer. Blob deletion is enqueued only after commit.
    WorkspaceResource.where(unreferenced_at: ..24.hours.ago).find_each do |resource|
      WorkspaceResource.transaction do
        original = WorkspaceResource.lock.find_by(id: resource.id, unreferenced_at: ..24.hours.ago)
        next unless original
        next if original.revision_assets.exists? || VersionRetention.busy?

        original.destroy!
      end
    end
  end
end
