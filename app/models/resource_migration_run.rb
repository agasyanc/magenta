class ResourceMigrationRun < ApplicationRecord
  class Conflict < StandardError; end

  def self.start!(operation)
    scope = operation == "check" ? ServerFileVersion.all : ServerFileVersion.where(portable_digest: nil)
    through = scope.maximum(:id) || 0
    create!(operation: operation, status: "queued", token: SecureRandom.hex(16),
      through_id: through, total: scope.where(id: ..through).count)
  end

  def control!(operation)
    with_lock do
      target = case operation
      when "pause" then "paused" if %w[queued running].include?(status)
      when "resume" then "queued" if status == "paused"
      when "stop" then "stopped" if status == "paused"
      end
      raise Conflict unless target

      update!(status: target, token: SecureRandom.hex(16))
    end
  end

  def report
    as_json(only: %i[id operation status processed total counts issues created_at updated_at])
  end

  def enqueue!
    return if MigrateResourcesJob.perform_later(id, token)

    raise "Resource migration could not be queued"
  rescue StandardError
    fail_run!
    raise
  end

  def fail_run!
    self.class.where(id: id, token: token, status: %w[queued running]).update_all(status: "failed", updated_at: Time.current)
  end

  # A pause or restart invalidates older queued deliveries. Each version
  # commits independently, so an interrupted batch can safely be retried.
  def perform_batch!
    lease = self.class.where(id: id, token: token)
    return unless lease.where(status: "queued").update_all(status: "running", updated_at: Time.current) == 1

    migration = ResourceMigration.new(dry_run: operation == "check")
    running = lease.where(status: "running")
    scanned = 0
    following = migration.batch(cursor, through: through_id) do |revision_id|
      scanned += 1
      progress = summary(migration).merge(cursor: revision_id, processed: processed + scanned)
      return unless running.update_all(progress) == 1
    end
    if following
      next_token = SecureRandom.hex(16)
      return unless running.update_all(status: "queued", token: next_token, updated_at: Time.current) == 1

      self.class.find_by(id: id, token: next_token)&.enqueue!
    else
      migration.check_heads
      final = summary(migration)
      result = final[:counts].fetch("failed", 0).positive? ? "issues" : "completed"
      if running.update_all(final.merge(status: result, processed: total)) == 1
        Rails.logger.info("Resource migration complete, run=#{id} status=#{result} failures=#{final[:counts].fetch("failed", 0)}")
      end
    end
  rescue StandardError
    fail_run!
    raise
  end

  private
    def summary(migration)
      totals = counts.merge(migration.counts.stringify_keys) { |_key, previous, added| previous + added }
      { counts: totals, issues: (issues + migration.issues).first(10), updated_at: Time.current }
    end
end
