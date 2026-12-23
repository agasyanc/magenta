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
