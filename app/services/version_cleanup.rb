# The preview and commit use the same selection. No scene body or original
# is loaded into Ruby. Only the server can issue a confirmation for a plan.
class VersionCleanup
  class Changed < StandardError; end

  def initialize(policy, now: Time.current)
    @policy = policy
    @now = now.utc
    @rows = candidates
    @originals = released_originals
  end

  def preview
    summary.merge(token: verifier.generate(fingerprint, expires_in: 15.minutes))
  end

  def confirm!(token)
    raise Changed unless verifier.verified(token) == fingerprint
  end

  # Call only while holding the policy lock, in the same transaction
  # that selected the candidates and checked any supplied preview.
  def apply!(source:)
    @rows.each_slice(500) do |rows|
      removed = ServerFileVersion.where(id: rows.map(&:first), label: [ nil, "" ]).delete_all
      raise Changed unless removed == rows.size
    end
    @originals.keys.each_slice(500) do |ids|
      free = WorkspaceResource.where(id: ids).where.not(id: RevisionAsset.select(:workspace_resource_id))
      raise Changed unless free.update_all(unreferenced_at: @now) == ids.size
    end
    @policy.update!(last_run: summary.merge(at: @now.iso8601, source: source))
  end

  def summary
    { versions: @rows.size, documents: @rows.map { |r| r[1] }.uniq.size,
      scene_bytes: @rows.sum { |r| r[3] }, originals: @originals.size, original_bytes: @originals.values.sum }
  end

  private
    def verifier
      Rails.application.message_verifier(:version_cleanup)
    end

    def fingerprint
      policy = @policy.report.except("last_run")
      Digest::SHA256.hexdigest([ policy, @rows, @originals.sort ].to_json)
    end

    # UTC calendar buckets start on the hour, day and Monday respectively.
    # Rank protected versions too, but never include them in the delete set.
    def candidates
      sql = <<~SQL
        WITH ranked AS (
          SELECT v.id, f.id AS file_id, f.workspace_id, octet_length(v.content) AS bytes,
                 v.number, v.created_at, v.label, f.lock_version,
                 ROW_NUMBER() OVER (
                   PARTITION BY f.id,
                     CASE
                       WHEN v.created_at >= :hourly THEN 'h' || substr(v.created_at, 1, 13)
                       WHEN v.created_at >= :daily THEN 'd' || substr(v.created_at, 1, 10)
                       ELSE 'w' || date(substr(v.created_at, 1, 10), 'weekday 0')
                     END
                   ORDER BY v.created_at DESC, v.number DESC
                 ) AS position
          FROM server_file_versions v
          JOIN server_files f ON v.server_file_id = f.id
          JOIN server_file_versions head ON head.server_file_id = f.id AND head.number = f.lock_version
          WHERE f.trashed_at IS NULL AND v.created_at < :recent AND v.number <= f.lock_version
        )
        SELECT id, file_id, workspace_id, bytes, number, created_at FROM ranked
        WHERE position > 1 AND number < lock_version AND (label IS NULL OR label = '')
        ORDER BY id
      SQL
      cutoffs = { recent: @now - @policy.all_hours.hours, hourly: @now - @policy.hourly_days.days,
        daily: @now - @policy.daily_days.days }
      ServerFileVersion.connection.select_rows(ServerFileVersion.sanitize_sql_array([ sql, cutoffs ]))
    end

    # Count all bindings, including multiple IDs per version and references
    # from other documents, named snapshots and the trash.
    def released_originals
      removed = Hash.new(0)
      @rows.each_slice(500) do |rows|
        RevisionAsset.where(server_file_version_id: rows.map(&:first)).group(:workspace_resource_id).count.each do |id, n|
          removed[id] += n
        end
      end
      released = {}
      removed.keys.each_slice(500) do |ids|
        WorkspaceResource.joins(:blob, :revision_assets).where(id: ids).group("workspace_resources.id")
          .pluck("workspace_resources.id", "active_storage_blobs.byte_size", Arel.sql("COUNT(*)")).each do |id, bytes, total|
            released[id] = bytes if removed[id] == total
          end
      end
      released
    end
end
