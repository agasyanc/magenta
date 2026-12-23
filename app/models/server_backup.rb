require_relative "../../script/installation_backup"

# A separate directory keeps archives and work requests out of restored storage.
class ServerBackup
  ID = /\A\d{8}T\d{6}Z-[a-f0-9]{12}\z/

  class << self
    def list
      directory.children.filter_map do |path|
        id, suffix = path.basename.to_s.split(".", 2)
        next unless ID.match?(id) && [ extension, "pending", "failed" ].include?(suffix) && path.file? && !path.symlink?

        status = suffix == extension ? "ready" : suffix
        { id: id, name: "#{id}.#{extension}", status: status, bytes: path.size, at: path.mtime }
      rescue Errno::ENOENT
        nil
      end.sort_by { |row| row[:at] }.reverse
    end

    def enqueue
      id = Time.now.utc.strftime("%Y%m%dT%H%M%SZ-") + SecureRandom.hex(6)
      File.open(directory) do |dir|
        dir.flock(File::LOCK_EX)
        return if list.any? { |row| row[:status] == "pending" }

        File.open(directory.join("#{id}.pending"), "wx", 0o600) { }
      end
      job = ServerBackupJob.perform_later(id)
      raise "Could not enqueue backup" unless job

      id
    rescue StandardError
      fail_request(id)
      raise
    end

    def perform(id)
      validate!(id)
      marker = directory.join("#{id}.pending")
      # Restored queues may contain a copy of this job without its request.
      return unless marker.file?

      File.open(marker) do |lock|
        return unless lock.flock(File::LOCK_EX | File::LOCK_NB) && marker.exist?

        Tempfile.create("snapshot", directory) do |temp|
          if Rails.env.production?
            archive(temp)
          else
            database_snapshot(ActiveRecord::Base.connection_db_config.database, temp.path)
            PortableDatabaseBackup.embed!(temp.path)
          end
          temp.flush
          temp.fsync
          File.rename(temp.path, directory.join("#{id}.#{extension}"))
        end
        marker.unlink
      end
    rescue StandardError
      fail_request(id) if ID.match?(id)
      raise
    end

    def with_ready_file(id)
      row = list.find { |item| item[:status] == "ready" && item[:id] == id }
      raise ActiveRecord::RecordNotFound unless row

      yield directory.join(row[:name]).to_s
    end

    def remove(id)
      validate!(id)
      failed = directory.join("#{id}.failed")
      return failed.unlink if failed.file?

      with_ready_file(id) { |path| File.unlink(path) }
    end

    private
      def validate!(id)
        raise ActiveRecord::RecordNotFound unless ID.match?(id)
      end

      def extension
        Rails.env.production? ? "magenta-backup" : "sqlite3"
      end

      def directory
        path = Rails.root.join(ENV.fetch("MAGENTA_BACKUP_DIR", "backups"), Rails.env)
        FileUtils.mkdir_p(path, mode: 0o700)
        path
      end

      def fail_request(id)
        marker = directory.join("#{id}.pending")
        marker.rename(directory.join("#{id}.failed")) if marker.exist?
      end

      def database_snapshot(source, destination)
        # Pass the path via SQLite's parameter quoting, without a shell.
        SQLite3::Database.open(source.to_s, readonly: true) do |db|
          db.busy_timeout(5000)
          db.execute("VACUUM INTO ?", [ destination.to_s ])
        end
        SQLite3::Database.open(destination.to_s, readonly: true) do |db|
          raise "Invalid SQLite snapshot" unless db.get_first_value("PRAGMA integrity_check") == "ok"
        end
      end

      def archive(temp)
        Dir.mktmpdir do |stage|
          storage = Rails.root.join("storage")
          InstallationBackup::DATABASES.each_key do |name|
            database_snapshot(storage.join(name), File.join(stage, name))
          end
          storage.children.each do |file|
            next if InstallationBackup::DATABASES.key?(file.basename.to_s.sub(/-(wal|shm|journal)\z/, ""))
            raise "Unsupported storage entry" if file.symlink?

            FileUtils.copy_entry(file, File.join(stage, file.basename))
          end
          InstallationBackup.new(stage, ENV.fetch("SECRET_KEY_BASE")).run("backup", output: temp)
          temp.rewind
          InstallationBackup.new(stage, ENV.fetch("SECRET_KEY_BASE")).run("verify", input: temp)
        end
      end
  end
end
