# The per-version digest doubles as a durable checkpoint. Only IDs are
# batched, so even large histories need one portable revision at a time.
class ResourceMigration
  BATCH_SIZE = 25
  class Inconsistent < StandardError; end

  attr_reader :counts, :issues

  def initialize(dry_run: false, output: Rails.logger)
    @dry_run = dry_run
    @output = output
    @counts = Hash.new(0)
    @issues = []
  end

  def run
    cursor = 0
    cursor = batch(cursor) while cursor
    check_heads
  end

  def batch(after_id, through: nil)
    scope = ServerFileVersion.where("id > ?", after_id)
    scope = scope.where(portable_digest: nil) unless @dry_run
    scope = scope.where(id: ..through) if through
    ids = scope.order(:id).limit(BATCH_SIZE).pluck(:id)
    ids.each do |id|
      begin
        counts[process(id)] += 1
      rescue Inconsistent, SnapshotAssets::Corrupt, ActiveStorage::FileNotFoundError, JSON::ParserError => error
        failure("revision_id=#{id} #{error.class}")
      end
      yield id if block_given?
    end
    @output.info("Resource migration through revision_id=#{ids.last} #{counts.inspect}") if ids.any?
    ids.last if ids.size == BATCH_SIZE
  end

  # Compare in SQLite to avoid loading all current document bodies in Ruby.
  def check_heads
    ids = ServerFile.joins(<<~SQL).where(<<~SQL).pluck(:id)
      LEFT JOIN server_file_versions AS head
        ON head.server_file_id = server_files.id AND head.number = server_files.lock_version
    SQL
      head.id IS NULL OR head.content IS NOT server_files.content
        OR head.portable_digest IS NOT server_files.portable_digest
    SQL
    ids.each { |id| failure("file_id=#{id} inconsistent current revision") }
    counts
  end

  private
    def failure(message)
      counts[:failed] += 1
      @issues << message if @issues.size < 10
      @output.error("Resource migration skipped #{message}")
    end

    def process(id)
      version = ServerFileVersion.find_by(id: id)
      return :skipped unless version
      if version.portable_digest
        return :skipped unless @dry_run

        file = ServerFile.select(:id, :workspace_id).find_by(id: version.server_file_id)
        return :skipped unless file

        file.snapshots.read_version(version)
        return :verified
      end
      original = version.content

      document = JSON.parse(original)
      raise Inconsistent unless document.is_a?(Hash) && document["assets"].is_a?(Array)
      return :without_assets if document["assets"].empty?

      assets = SnapshotAssets.extract(original, document["assets"])
      raise Inconsistent unless assets
      return :pending if @dry_run

      convert(id, original, assets)
    end

    def convert(id, original, assets)
      ServerFileVersion.transaction(requires_new: true) do
        # Re-read ownership and head after parsing. A guest claim, edit,
        # deletion or another migration may have committed in the meantime.
        version = ServerFileVersion.lock.find_by(id: id, portable_digest: nil)
        next :skipped unless version
        raise Inconsistent unless version.content == original && !version.revision_assets.exists?

        file = ServerFile.select(:id, :workspace_id, :lock_version).find(version.server_file_id)
        head = file.lock_version == version.number
        raise Inconsistent if version.number > file.lock_version
        if head
          current = ServerFile.where(id: file.id, lock_version: version.number, portable_digest: nil)
          raise Inconsistent unless current.pick(:content) == original
        end

        replacement = { content: assets.scene, portable_digest: assets.digest }
        # Storage-only updates bypass normal save callbacks and readonly
        # attributes. Preserve revision IDs, labels, timestamps and locks.
        raise Inconsistent unless ServerFileVersion.where(id: id, portable_digest: nil).update_all(replacement) == 1

        assets.bind!(version, file.workspace_id)
        raise Inconsistent unless file.snapshots.read_version(version.reload) == original

        if head
          raise Inconsistent unless current.update_all(replacement.merge(lock_version: version.number)) == 1
        end
        :converted
      end
    end
end
