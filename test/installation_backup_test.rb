require "test_helper"
require_relative "../script/installation_backup"

class InstallationBackupTest < ActiveSupport::TestCase
  setup do
    @root = Dir.mktmpdir
    @source = File.join(@root, "source")
    Dir.mkdir(@source)
    @target = File.join(@root, "target")
    Dir.mkdir(@target)
    @key = SecureRandom.hex(64)
    InstallationBackup::DATABASES.each do |name, tables|
      SQLite3::Database.open(File.join(@source, name)) do |db|
        if name == "production.sqlite3"
          db.execute("CREATE TABLE schema_migrations (version TEXT)")
          db.execute("INSERT INTO schema_migrations VALUES ('20261223000008')")
        end
        tables.each { |table| db.execute("CREATE TABLE #{table} (id INTEGER PRIMARY KEY)") }
      end
    end
    @upload = SecureRandom.random_bytes(1_100_000)
    Dir.mkdir(File.join(@source, "uploads"))
    File.binwrite(File.join(@source, "uploads", "sample"), @upload)
  end

  teardown { FileUtils.remove_entry(@root) }

  test "verify is read only and restore requires an empty destination" do
    data = backup
    assert_not_includes data, @key
    run_import(data, "verify")
    assert_empty Dir.children(@target)
    run_import(data)
    assert_equal @upload, File.binread(File.join(@target, "uploads", "sample"))
    assert_match(/empty/, assert_raises(RuntimeError) { run_import(data) }.message)
    assert_equal @upload, File.binread(File.join(@target, "uploads", "sample"))
  end

  test "wrong secret, truncation and corruption leave no partial files" do
    data = backup
    assert_raises(RuntimeError) { run_import(data, "restore", "wrong key") }
    assert_raises(RuntimeError) { run_import(data[0...-1]) }
    data.setbyte(70, data.getbyte(70) ^ 1)
    assert_raises(RuntimeError) { run_import(data) }
    assert_empty Dir.children(@target)
  end

  test "committed changes still in the WAL survive a restore" do
    SQLite3::Database.open(File.join(@source, "production.sqlite3")) do |db|
      db.execute("PRAGMA journal_mode = WAL")
      db.execute("INSERT INTO users VALUES (42)")
      run_import(backup)
    end
    SQLite3::Database.open(File.join(@target, "production.sqlite3")) do |db|
      assert_equal 42, db.get_first_value("SELECT id FROM users")
    end
  end

  test "links and missing databases prevent a backup" do
    path = File.join(@source, "link")
    File.symlink("/tmp", path)
    assert_raises(RuntimeError) { backup }
    File.unlink(path)
    File.unlink(File.join(@source, "production_queue.sqlite3"))
    assert_raises(RuntimeError) { backup }
  end

  test "a resource inventory requires the matching original in the archive" do
    key = "a" * 28
    folder = File.join(@source, "originals", "aa", "aa")
    FileUtils.mkdir_p(folder)
    path = File.join(folder, key)
    SQLite3::Database.open(File.join(@source, "production.sqlite3")) do |db|
      db.execute_batch(<<~SQL)
        UPDATE schema_migrations SET version = '20261223000011';
        CREATE TABLE active_storage_blobs (id INTEGER, key TEXT);
        CREATE TABLE workspace_resources (id INTEGER, blob_id INTEGER, digest TEXT, workspace_id INTEGER);
        CREATE TABLE revision_assets (workspace_resource_id INTEGER, server_file_version_id INTEGER);
        ALTER TABLE server_file_versions ADD server_file_id INTEGER;
        ALTER TABLE server_files ADD workspace_id INTEGER;
      SQL
      db.execute("INSERT INTO active_storage_blobs VALUES (1, ?)", [ key ])
      db.execute("INSERT INTO workspace_resources VALUES (1, 1, ?, 1)", [ Digest::SHA256.hexdigest(@upload) ])
    end
    assert_raises(RuntimeError) { backup }
    File.binwrite(path, "damaged")
    assert_raises(RuntimeError) { backup }
    File.binwrite(path, @upload)
    run_import(backup)
    assert_equal @upload, File.binread(File.join(@target, "originals", "aa", "aa", key))
  end

  private
    def backup
      output = StringIO.new
      InstallationBackup.new(@source, @key).run("backup", output: output)
      output.string
    end

    def run_import(data, action = "restore", key = @key)
      InstallationBackup.new(@target, key).run(action, input: StringIO.new(data))
    end
end
