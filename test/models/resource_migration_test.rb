require "test_helper"

class ResourceMigrationTest < ActiveSupport::TestCase
  include ActiveJob::TestHelper

  setup do
    @workspace = Workspace.create!(kind: "personal", name: "One")
    @original = drawing("AQID")
    @second = drawing("BAUG")
  end

  test "resume a partial run without changing document identity, metadata or portable bytes" do
    contents = Array.new(ResourceMigration::BATCH_SIZE + 2, @original)
    contents[1] = @second
    file = legacy_file(contents)
    file.update_columns(trashed_at: Time.current, favorite: true)
    file.versions.find_by!(number: 1).update!(label: "Keep")
    before = metadata(file)
    other = legacy_file([ @original ], Workspace.create!(kind: "team", name: "Two"))
    assert_equal contents.size + 1, ResourceMigration.new(dry_run: true).run[:pending]
    assert_empty WorkspaceResource.all

    assert ResourceMigration.new.batch(0)
    assert_equal ResourceMigration::BATCH_SIZE, file.versions.where.not(portable_digest: nil).count
    assert_equal @original, file.reload.snapshots.read
    assert_equal 3, ResourceMigration.new.run[:converted]
    assert_equal before, metadata(file.reload)
    assert_equal 2, @workspace.workspace_resources.count
    assert_equal 3, WorkspaceResource.count
    assert_equal @original, other.reload.snapshots.read
    assert_equal @original, file.snapshots.read
    assert_equal contents, file.versions.order(:number).map { |v| file.snapshots.read_version(v) }
    assert_equal 0, ResourceMigration.new.run[:converted]
    assert_equal contents.size + 1, ResourceMigration.new(dry_run: true).run[:verified]
    assert_equal contents.size + 1, RevisionAsset.count
    assert_equal 3, ActiveStorage::Blob.count
  end

  test "the background worker advances its cursor past inline revisions without assets" do
    file = legacy_file(Array.new(ResourceMigration::BATCH_SIZE, drawing) + [ @original ])
    perform_enqueued_jobs { MigrateResourcesJob.perform_later }
    run = ResourceMigrationRun.last
    assert_equal "completed", run.status
    assert_equal ResourceMigration::BATCH_SIZE + 1, run.processed
    assert_equal ResourceMigration::BATCH_SIZE, run.counts["without_assets"]
    assert_equal 1, run.counts["converted"]
    assert_equal 1, file.versions.where.not(portable_digest: nil).count
    assert_equal @original, file.reload.snapshots.read
    assert_equal ResourceMigration::BATCH_SIZE, ResourceMigration.new.run[:without_assets]
  end

  test "reuse an existing original and keep unsupported assets and inconsistent heads untouched" do
    @workspace.server_files.create!(name: "New", content: @original)
    mixed = legacy_file([ drawing("invalid!"), @original ])
    bad = legacy_file([ @second ])
    bad.update_columns(content: @original)
    missing = legacy_file([ @original ])
    missing.versions.delete_all
    result = ResourceMigration.new.run
    assert_predicate result[:failed], :positive?
    assert_equal 1, result[:converted]
    assert_equal 1, WorkspaceResource.count
    assert_equal drawing("invalid!"), mixed.versions.find_by!(number: 0).content
    assert_equal @second, bad.versions.sole.content
    assert_equal @original, bad.reload.content
    assert_nil bad.portable_digest
    assert_equal @original, missing.reload.content
    assert_empty missing.versions
  end

  test "failed verification rolls back just that revision and can be retried" do
    @workspace.server_files.create!(name: "New", content: @original)
    blob = @workspace.workspace_resources.sole.blob
    file = legacy_file([ @original, @second ])
    blob.service.upload(blob.key, StringIO.new("damaged"))
    assert_equal 1, ResourceMigration.new(dry_run: true).run[:failed]
    result = ResourceMigration.new.run
    assert_equal 1, result[:failed]
    assert_equal 1, result[:converted]
    first = file.versions.find_by!(number: 0)
    assert_equal @original, first.content
    assert_empty first.revision_assets
    assert_nil first.portable_digest
    assert_equal @second, file.reload.snapshots.read
    blob.service.upload(blob.key, StringIO.new(Base64.strict_decode64("AQID")))
    assert_equal 1, ResourceMigration.new.run[:converted]
    assert_equal @original, file.snapshots.read_version(first.reload)
  end

  test "pending edits loaded before migration still save with the correct encoding" do
    edit = legacy_file([ @original ])
    rename = legacy_file([ @original ])
    assert_equal 2, ResourceMigration.new.run[:converted]
    edit.snapshots.write!(name: "Poster", content: drawing)
    rename.update!(name: "Renamed")
    assert_nil edit.reload.portable_digest
    assert_equal drawing, edit.snapshots.read
    assert_equal @original, rename.reload.snapshots.read
    assert_equal @original, rename.snapshots.read_version(rename.versions.find_by!(number: 1))
    assert_equal 0, ResourceMigration.new.run[:failed]
  end

  private
    def legacy_file(contents, workspace = @workspace)
      file = workspace.server_files.create!(name: "Poster", content: drawing)
      file.versions.delete_all
      contents.each_with_index do |content, number|
        file.versions.create!(number: number, content: content, name: "Poster")
      end
      file.update_columns(content: contents.last, lock_version: contents.size - 1)
      file.reload
    end

    def metadata(file)
      [ file, *file.versions.order(:id) ].map { |record| record.attributes.except("content", "portable_digest") }
    end

    def drawing(data = nil)
      assets = data ? [ { id: "image", data: data } ] : []
      JSON.pretty_generate(format: "magenta", version: 12, name: "Афиша", id: "art", objects: [], assets: assets) + "\n"
    end
end
