require "test_helper"
require_relative "../../db/migrate/20261222000001_create_server_files"
require_relative "../../db/migrate/20261223000001_add_creation_token_to_server_files"
require_relative "../../db/migrate/20261223000002_create_server_file_versions"
require_relative "../../db/migrate/20261223000003_create_identity_and_workspaces"

class WorkspaceUpgradeTest < ActiveSupport::TestCase
  class LegacyDatabase < ActiveRecord::Base
    self.abstract_class = true
  end

  test "legacy files retain guest ownership and revisions without printing keys" do
    LegacyDatabase.establish_connection(adapter: "sqlite3", database: ":memory:")
    LegacyDatabase.connection_pool.with_connection do |db|
      keys = [ SecureRandom.hex(32), SecureRandom.hex(32) ]
      output, = capture_io do
        CreateServerFiles.new.exec_migration(db, :up)
        [ 0, 0, 1 ].each_with_index do |owner, index|
          db.execute <<~SQL
            INSERT INTO server_files (owner_key, name, content, lock_version, created_at, updated_at)
            VALUES (#{db.quote(keys.fetch(owner))}, 'File #{index}', 'Content #{index}', #{index}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          SQL
        end
        [ AddCreationTokenToServerFiles, CreateServerFileVersions, CreateIdentityAndWorkspaces ].each do |migration|
          migration.new.exec_migration(db, :up)
        end
      end

      digests = keys.map { |key| Digest::SHA256.hexdigest(key) }
      (keys + digests).each { |value| assert_not_includes output, value }
      assert_equal 2, db.select_value("SELECT COUNT(*) FROM workspaces WHERE kind = 'guest'")
      assert_not_includes db.columns(:server_files).map(&:name), "owner_key"
      rows = db.select_rows(<<~SQL)
        SELECT f.id, w.sync_key, f.name, f.content, f.lock_version
        FROM server_files f JOIN workspaces w ON w.id = f.workspace_id
        JOIN server_file_versions v ON v.server_file_id = f.id AND v.number = f.lock_version
          AND v.content = f.content AND v.name = f.name AND v.created_at = f.updated_at
        ORDER BY f.id
      SQL
      assert_equal [ digests.first, digests.first, digests.last ].each_with_index.map { |digest, i|
        [ i + 1, digest, "File #{i}", "Content #{i}", i ]
      }, rows
      assert_empty db.select_rows("PRAGMA foreign_key_check")
    end
  ensure
    LegacyDatabase.remove_connection
  end
end
