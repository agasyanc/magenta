require "test_helper"

class DocumentSnapshotsTest < ActiveSupport::TestCase
  setup do
    @workspace = Workspace.create!(kind: "personal", name: "Studio")
    @file = @workspace.server_files.build
    @snapshots = @file.snapshots
    @original = JSON.pretty_generate(format: "magenta", version: 12, name: "One", id: "art",
      objects: [], assets: [ { id: "image", data: "AQID" } ]) + "\n"
    @snapshots.write!(name: "One", content: @original)
  end

  test "portable bytes survive reads, retries and explicit restores" do
    first = @file.versions.sole
    assert_equal @original, @snapshots.read_version(first)
    assert @snapshots.matches?(name: "One", content: @original)
    assert_not @snapshots.matches?(name: "One", content: @original.strip)
    assert_raises(DocumentSnapshots::InvalidRestore) { @snapshots.restore!(first) }
    assert_no_difference "ServerFileVersion.count" do
      @snapshots.write!(name: "One", content: @original)
    end
    @snapshots.rename!("Two")
    assert_equal "Two", JSON.parse(@snapshots.read)["name"]
    2.times { @snapshots.restore!(first) }
    assert_equal @original, @file.reload.snapshots.read
    assert_equal [ 0, 1, 2, 3 ], @file.versions.order(:number).pluck(:number)
    assert_equal @original, @snapshots.read_version(@file.versions.find_by!(number: 3))
  end

  test "asset replacement leaves the historical asset unchanged and a missing base has no delta" do
    first = @file.versions.sole
    delta = { "assets" => { "put" => [ { "id" => "image", "data" => "BAUG" } ] } }
    @snapshots.apply_delta!(delta)
    assert_equal "BAUG", JSON.parse(@snapshots.read).dig("assets", 0, "data")
    assert_equal @original, @snapshots.read_version(first)
    assert_equal delta, @snapshots.changes_since(0)
    assert_nil @snapshots.changes_since(1)
    first.destroy!
    assert_nil @snapshots.changes_since(0)
  end

  test "a geometry patch reads a shared bitmap once across both revisions" do
    item = { "id" => "photo", "type" => "image", "assetId" => "image", "center" => { "x" => 5, "y" => 10 } }
    @snapshots.apply_delta!("objects" => { "put" => [ item ] })
    base = @file.lock_version
    moved = item.merge("center" => { "x" => 25, "y" => 20 })
    patch = { "objects" => { "put" => [ moved ] } }
    @snapshots.apply_delta!(patch)
    downloads = []
    listener = ->(*args) { downloads << args.last[:key] }
    ActiveSupport::Notifications.subscribed(listener, "service_download.active_storage") do
      assert_equal patch, @snapshots.changes_since(base)
    end
    assert_equal 1, downloads.size
  end

  test "a version from another file in the same workspace cannot be read or restored" do
    other = @workspace.server_files.create!(name: "Other", content: @original)
    foreign = other.versions.sole
    @snapshots.rename!("Two")
    assert_raises(ActiveRecord::RecordNotFound) { @snapshots.read_version(foreign) }
    assert_raises(ActiveRecord::RecordNotFound) { @snapshots.restore!(foreign) }
    assert_equal 1, @file.reload.lock_version
  end

  test "a stale writer cannot append a version" do
    stale = ServerFile.find(@file.id)
    @snapshots.rename!("New")
    assert_raises(ActiveRecord::StaleObjectError) { stale.snapshots.rename!("Stale") }
    assert_equal "New", stale.reload.name
    assert_equal 2, stale.versions.count
  end

  test "failure to insert the revision rolls back the head" do
    @file.versions.create!(number: 1, name: "Collision", content: @original)
    assert_raises(ActiveRecord::RecordNotUnique) { @snapshots.rename!("Two") }
    assert_equal 0, @file.reload.lock_version
    assert_equal @original, @snapshots.read
    assert_equal "One", @file.name
  end
end
