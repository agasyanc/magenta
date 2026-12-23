require "test_helper"

class WorkspaceResourceTest < ActiveSupport::TestCase
  setup do
    @workspace = Workspace.create!(kind: "personal", name: "Studio")
    @other = Workspace.create!(kind: "team", name: "Gallery")
    @data = Base64.strict_encode64(Random.new(3).bytes(1024))
  end

  test "one original serves different IDs, documents and revisions with byte-exact reads" do
    original = drawing(@data, @data)
    assert_difference "ActiveStorage::Blob.count", 1 do
      file = @workspace.server_files.create!(name: "Poster", content: original)
      second = @workspace.server_files.create!(name: "Copy", content: drawing(@data))
      file.snapshots.rename!("Угол")
      assert_equal original, file.snapshots.read_version(file.versions.find_by!(number: 0))
      assert_equal drawing(@data), second.snapshots.read
      assert_equal [ @data, @data ], JSON.parse(file.reload.snapshots.read)["assets"].pluck("data")
      assert_not_includes file.content, @data
      assert file.versions.all? { |version| !version.content.include?(@data) }
      resource = @workspace.workspace_resources.sole
      assert_equal 5, resource.revision_assets.count
      assert_equal 1024, resource.blob.byte_size
      assert_equal @data, Base64.strict_encode64(resource.download)
    end
  end

  test "identical originals in two workspaces are isolated even with a bad binding" do
    one = @workspace.server_files.create!(name: "One", content: drawing(@data))
    two = @other.server_files.create!(name: "Two", content: drawing(@data))
    first = one.versions.sole.revision_assets.sole
    other = two.versions.sole.revision_assets.sole.workspace_resource
    assert_not_equal first.workspace_resource.blob.key, other.blob.key
    assert_not first.update(workspace_resource: other)
    first.update_columns(workspace_resource_id: other.id)
    assert_raises(SnapshotAssets::Corrupt) { one.reload.snapshots.read }
  end

  test "replacement at the same ID and offset retains history even for equal length originals" do
    file = @workspace.server_files.create!(name: "One", content: drawing("AQID"))
    file.snapshots.write!(name: "One", content: drawing("BAUG"))
    assert_equal 1, file.lock_version
    assert_equal drawing("BAUG"), file.reload.snapshots.read
    first = file.versions.find_by!(number: 0)
    file.snapshots.restore!(first)
    assert_equal drawing("AQID"), file.reload.snapshots.read
    assert_equal 2, @workspace.workspace_resources.count
    assert_equal drawing("BAUG"), file.snapshots.read_version(file.versions.find_by!(number: 1))
    file.snapshots.write!(name: "One", content: drawing)
    assert_nil file.reload.portable_digest
    assert_equal drawing, file.snapshots.read
  end

  test "legacy inline bytes can coexist with compact history" do
    file = @workspace.server_files.create!(name: "One", content: drawing)
    file.update_columns(content: drawing(@data))
    ServerFileVersion.where(server_file_id: file.id).update_all(content: drawing(@data))
    assert_equal drawing(@data), file.reload.snapshots.read
    file.snapshots.rename!("Another")
    assert_equal drawing(@data), file.snapshots.read_version(file.versions.find_by!(number: 0))
    assert_equal @data, JSON.parse(file.reload.snapshots.read).fetch("assets").first.fetch("data")
    assert_equal 1, @workspace.workspace_resources.count
  end

  test "rollback removes uploaded files and leaves no new resource or version" do
    file = @workspace.server_files.create!(name: "One", content: drawing)
    key = nil
    ServerFile.transaction(requires_new: true) do
      file.snapshots.write!(name: "One", content: drawing(@data))
      key = @workspace.workspace_resources.sole.blob.key
      assert ActiveStorage::Blob.service.exist?(key)
      raise ActiveRecord::Rollback
    end
    assert_not ActiveStorage::Blob.service.exist?(key)
    assert_empty @workspace.workspace_resources
    assert_equal drawing, file.reload.snapshots.read
    assert_equal 1, file.versions.count
  end

  test "unusual encodings stay inline and damaged originals are never returned" do
    legacy = drawing("not base64")
    file = @workspace.server_files.create!(name: "One", content: legacy)
    assert_equal legacy, file.reload.snapshots.read
    assert_empty @workspace.workspace_resources
    file.snapshots.write!(name: "One", content: drawing(@data))
    blob = @workspace.workspace_resources.sole.blob
    blob.service.upload(blob.key, StringIO.new("damaged"))
    assert_raises(SnapshotAssets::Corrupt) { file.reload.snapshots.read }
  end

  test "trash and retained history keep the original until the final document is destroyed" do
    first = @workspace.server_files.create!(name: "One", content: drawing(@data))
    second = @workspace.server_files.create!(name: "Two", content: drawing(@data))
    first.snapshots.write!(name: "One", content: drawing)
    first.update_columns(trashed_at: Time.current)
    second.destroy!
    assert_equal 1, @workspace.workspace_resources.count
    assert_equal drawing(@data), first.snapshots.read_version(first.versions.find_by!(number: 0))
    first.destroy!
    assert_empty @workspace.workspace_resources
  end

  test "local SQLite backup includes original bytes for every revision without sidecar files" do
    file = @workspace.server_files.create!(name: "One", content: drawing(@data))
    file.snapshots.rename!("Second")
    Dir.mktmpdir do |dir|
      path = File.join(dir, "snapshot.sqlite3")
      File.binwrite(path, ActiveRecord::Base.connection.raw_connection.serialize)
      PortableDatabaseBackup.embed!(path)
      FileUtils.cp(path, File.join(dir, "restored.sqlite3"))
      SQLite3::Database.open(File.join(dir, "restored.sqlite3")) do |db|
        assert_equal file.snapshots.read, db.get_first_value("SELECT content FROM server_files WHERE id = ?", [ file.id ])
        assert_equal drawing(@data), db.get_first_value("SELECT content FROM server_file_versions WHERE server_file_id = ? AND number = 0", [ file.id ])
        assert_equal 0, db.get_first_value("SELECT count(*) FROM workspace_resources")
        assert_empty db.execute("PRAGMA foreign_key_check")
      end
    end
    assert_equal 1, @workspace.workspace_resources.count
  end

  private
    def drawing(*data)
      assets = data.each_with_index.map { |value, index| { id: "asset-#{index}", data: value } }
      JSON.pretty_generate(format: "magenta", version: 12, name: "Плакат 🎨", id: "abc", objects: [], assets: assets) + "\n"
    end
end
