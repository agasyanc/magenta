# Standalone maintenance process. Never boot Rails or run migrations against a restore target.
require "digest"
require "find"
require "open3"
require "openssl"
require "tempfile"
require "tmpdir"

class InstallationBackup
  HEADER = "MAGENTA-BACKUP-1\n".b.freeze
  DATABASES = {
    "production.sqlite3" => %w[users recovery_codes workspaces memberships invitations access_rules team_favorites
      projects server_files server_file_versions discussions comments instance_settings],
    "production_queue.sqlite3" => %w[solid_queue_jobs],
    "production_cache.sqlite3" => %w[solid_cache_entries],
    "production_cable.sqlite3" => %w[solid_cable_messages]
  }.freeze

  def initialize(root, key)
    @root = root
    raise "Missing SECRET_KEY_BASE" if key.empty?

    @signature = OpenSSL::HMAC.new(key, "SHA256")
    @signature << HEADER
  end

  def run(action, input: $stdin, output: $stdout)
    File.open(@root) do |volume|
      raise "Another maintenance operation is active" unless volume.flock(File::LOCK_EX | File::LOCK_NB)

      case action
      when "backup"
        check(@root)
        write_archive(output.binmode)
      when "restore", "verify"
        restoring = action == "restore"
        raise "Restore requires an empty storage volume" if restoring && (Dir.children(@root) - [ ".keep" ]).any?

        Tempfile.create("magenta", binmode: true) do |archive|
          authenticate(input.binmode, archive)
          Dir.mktmpdir(".restore-", restoring ? @root : nil) do |stage|
            system("tar", "-xzf", archive.path, "-C", stage, exception: true)
            check(stage)
            activate(stage) if restoring
          end
        end
      else
        raise "Unknown maintenance operation"
      end
    end
  end

  private
    def check(root)
      Find.find(root) do |path|
        stat = File.lstat(path)
        raise "Unsupported entry in storage" unless stat.directory? || (stat.file? && stat.nlink == 1)
      end
      check_schema(root)
      DATABASES.each do |name, tables|
        db = File.join(root, name)
        raise "Missing database: #{name}" unless File.file?(db)
        sql = "PRAGMA integrity_check; PRAGMA foreign_key_check;" +
          tables.map { |table| "SELECT 1 FROM #{table} LIMIT 0;" }.join
        result, status = Open3.capture2("sqlite3", "-readonly", db, sql)
        raise "Database check failed: #{name}" unless status.success? && result.strip == "ok"
      end
    end

    def check_schema(root)
      db = File.join(root, "production.sqlite3")
      raise "Missing primary database" unless File.file?(db)

      version, status = Open3.capture2("sqlite3", "-readonly", db, "SELECT max(version) FROM schema_migrations")
      latest = Dir[File.expand_path("../db/migrate/*.rb", __dir__)].map { |file| File.basename(file).to_i }.max
      raise "Unknown database schema" unless status.success? && version.to_i.positive?
      raise "Database requires a newer Magenta release" if version.to_i > latest

      check_originals(root, db) if version.to_i >= 20261223000011
      warn "Magenta database schema #{version.strip}"
    end

    # DiskService shards its random keys into two two-character folders.
    def check_originals(root, db)
      sql = <<~SQL
        SELECT b.key, r.digest FROM workspace_resources r JOIN active_storage_blobs b ON r.blob_id = b.id;
        SELECT 'invalid', '' FROM revision_assets a JOIN workspace_resources r ON a.workspace_resource_id = r.id
        JOIN server_file_versions v ON a.server_file_version_id = v.id JOIN server_files f ON v.server_file_id = f.id
        WHERE f.workspace_id != r.workspace_id LIMIT 1;
      SQL
      rows, status = Open3.capture2("sqlite3", "-readonly", db, sql)
      raise "Cannot read resource inventory" unless status.success?

      rows.each_line do |row|
        key, digest = row.chomp.split("|", 2)
        raise "Invalid resource binding" unless /\A[a-z0-9]{28}\z/.match?(key)

        path = File.join(root, "originals", key[0, 2], key[2, 2], key)
        raise "Missing or damaged original" unless File.file?(path) && Digest::SHA256.file(path).hexdigest == digest
      end
    end

    # Include any uncheckpointed WAL along with its database. SQLite rebuilds shared memory.
    def write_archive(output)
      output.write(HEADER)
      excludes = DATABASES.keys.map { |name| "--exclude=./#{name}-shm" }
      IO.popen([ "tar", "-czf", "-", *excludes, "-C", @root, "." ], "rb") do |stream|
        while (chunk = stream.read(1024 * 1024))
          @signature << chunk
          output.write(chunk)
        end
      end
      raise "Could not archive storage" unless $?.success?

      output.write(@signature.digest)
      output.flush
    end

    # Check the entire compressed payload with the original Rails key before invoking tar.
    def authenticate(input, archive)
      raise "Unknown backup format" unless input.read(HEADER.bytesize) == HEADER

      tail = +"".b
      while (chunk = input.read(1024 * 1024))
        tail << chunk
        next if tail.bytesize <= 32

        data = tail.slice!(0, tail.bytesize - 32)
        @signature << data
        archive.write(data)
      end
      raise "Damaged backup or wrong SECRET_KEY_BASE" unless OpenSSL.secure_compare(@signature.digest, tail)

      archive.flush
    end

    def activate(stage)
      moved = []
      begin
        Dir.children(stage).each do |entry|
          next if entry == ".keep"

          source = File.join(stage, entry)
          destination = File.join(@root, entry)
          File.rename(source, destination)
          moved << [ source, destination ]
        end
      rescue SystemCallError
        moved.reverse_each { |source, destination| File.rename(destination, source) }
        raise
      end
    end
end

if $PROGRAM_NAME == __FILE__
  InstallationBackup.new("/rails/storage", ENV.fetch("SECRET_KEY_BASE")).run(ARGV.fetch(0))
end
