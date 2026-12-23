# The local admin download has always been a single SQLite file. Expand
# originals in the stopped copy only, without modifying live revisions.
class PortableDatabaseBackup
  def self.embed!(path)
    SQLite3::Database.open(path.to_s) do |db|
      db.transaction do
        ids = db.execute("SELECT id FROM server_file_versions WHERE portable_digest IS NOT NULL")
        ids.each do |(id)|
          scene, digest, file_id, number = db.get_first_row(
            "SELECT content, portable_digest, server_file_id, number FROM server_file_versions WHERE id = ?", [ id ])
          bindings = db.execute(<<~SQL, [ id ])
            SELECT a.asset_id, a.insertion_offset, b.key
            FROM revision_assets a JOIN workspace_resources r ON r.id = a.workspace_resource_id
            JOIN active_storage_blobs b ON b.id = r.blob_id
            WHERE a.server_file_version_id = ? ORDER BY a.insertion_offset
          SQL
          entries = bindings.map do |asset_id, offset, key|
            SnapshotAssets::Entry.new(asset_id, offset, ActiveStorage::Blob.service.download(key))
          end
          portable = SnapshotAssets.expand(scene, digest, entries)
          db.execute("UPDATE server_file_versions SET content = ?, portable_digest = NULL WHERE id = ?", [ portable, id ])
          db.execute("UPDATE server_files SET content = ?, portable_digest = NULL WHERE id = ? AND lock_version = ? AND portable_digest = ?",
            [ portable, file_id, number, digest ])
        end
        raise SnapshotAssets::Corrupt if db.get_first_value("SELECT 1 FROM server_files WHERE portable_digest IS NOT NULL LIMIT 1")

        db.execute("DELETE FROM revision_assets")
        db.execute("CREATE TEMP TABLE originals AS SELECT blob_id FROM workspace_resources")
        db.execute("DELETE FROM workspace_resources")
        db.execute("DELETE FROM active_storage_blobs WHERE id IN (SELECT blob_id FROM originals)")
      end
      db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    end
  end
end
