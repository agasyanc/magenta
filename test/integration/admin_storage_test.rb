require "test_helper"

class AdminStorageTest < ActionDispatch::IntegrationTest
  include Devise::Test::IntegrationHelpers
  include ActiveJob::TestHelper

  setup do
    InstanceSetting.current.update!(mode: "team")
    @password = "owner-password"
    @owner = User.create!(name: "Owner", email: "owner@example.test", password: @password, role: "owner")
    @workspace = @owner.personal_workspace
    @url = "/admin/storage/migration"
    sign_in @owner
  end

  test "disjoint scene sizes, document references and shared originals" do
    file = @workspace.server_files.create!(name: "First", content: drawing)
    first = file.content.bytesize
    file.snapshots.rename!("Second")
    trash = @workspace.server_files.create!(name: "Trash", content: drawing, trashed_at: Time.current)
    trash.snapshots.rename!("Archived")
    get "/admin/storage"
    assert_response :ok
    totals = response.parsed_body.fetch("totals")
    assert_equal 1, totals["documents"]
    assert_equal 1, totals["versions"]
    assert_equal 1, totals["trashed"]
    assert_equal first, totals["history"]
    assert_equal file.content.bytesize, totals["current"]
    assert_equal first + trash.content.bytesize, totals["trash"]
    assert_equal 1, totals["originals"]
    assert_equal 3, totals["resources"]
    assert_equal totals.values_at("current", "history", "trash", "resources").sum, totals["total"]
    get "/admin/storage/#{@workspace.id}/documents"
    assert_equal "Second", response.parsed_body["items"].sole["name"]
    assert_equal 3, response.parsed_body["items"].sole["resources"]
    get "/admin/storage/#{@workspace.id}/history", params: { file_id: file.id }
    assert_equal [ 1, 0 ], response.parsed_body["items"].pluck("number")
    assert_equal [ 3, 3 ], response.parsed_body["items"].pluck("resources")
    assert_equal [ file.content.bytesize, first ], response.parsed_body["items"].pluck("bytes")
    get "/admin/storage/#{@workspace.id}/trash"
    assert_equal "Archived", response.parsed_body["items"].sole["name"]
    get "/admin/storage/#{@workspace.id}/resources"
    assert_equal({ "bytes" => 3, "files" => 2, "revisions" => 4 }, response.parsed_body["items"].sole.except("id"))
    assert_not_includes response.body, @workspace.workspace_resources.sole.blob.key
  end

  test "only owner can view storage, with no private titles or data" do
    team = Workspace.create!(name: "Studio", kind: "team")
    team.server_files.create!(name: "Confidential", content: drawing)
    path = "/admin/storage/#{team.id}/documents"
    get path
    assert_nil response.parsed_body["items"].sole["name"]
    assert_not_includes response.body, "Confidential"
    sign_in User.create!(name: "Admin", email: "admin@example.test", role: "admin", password: @password)
    [ "/admin/storage", path, @url ].each do |url|
      get url
      assert_response :forbidden
    end
    command("check")
    assert_response :forbidden
  end

  test "verify, pause, resume and migrate without duplicate workers or new revisions" do
    file = @workspace.server_files.create!(name: "One", content: drawing(false))
    file.update_columns(content: drawing)
    ServerFileVersion.where(server_file_id: file.id).update_all(content: drawing)
    post @url, params: { operation: "check", password: "wrong" }, as: :json
    assert_response :unprocessable_content
    command("check")
    assert_response :accepted
    id = response.parsed_body.fetch("id")
    command("migrate")
    assert_response :conflict
    command("pause", id)
    perform_enqueued_jobs
    get @url
    assert_equal "paused", response.parsed_body["migration"]["status"]
    command("resume", id)
    perform_enqueued_jobs
    get @url
    assert_equal 1, response.parsed_body.dig("migration", "counts", "pending")
    assert_nil file.reload.portable_digest
    command("migrate")
    perform_enqueued_jobs
    get @url
    run = response.parsed_body.fetch("migration")
    assert_equal "completed", run["status"]
    assert_equal 1, run["processed"]
    assert_equal 1, run.dig("counts", "converted")
    assert_not run.key?("token")
    assert_equal drawing, file.reload.snapshots.read
    assert_equal 1, file.versions.count
    assert_equal "Storage migrate", AdminEvent.last.operation
  end

  test "stopped jobs stay stopped and an interrupted run can be restarted" do
    command("check")
    id = response.parsed_body.fetch("id")
    command("pause", id)
    command("stop", id)
    assert_response :accepted
    command("resume", id)
    assert_response :conflict
    command("check")
    assert_response :accepted
    perform_enqueued_jobs
    assert_equal "stopped", ResourceMigrationRun.find(id).status
    assert_equal "completed", ResourceMigrationRun.last.status
  end

  test "an unsupported asset reports a safe issue and leaves the original intact" do
    malformed = drawing.sub("AQID", "not-base64")
    file = @workspace.server_files.create!(name: "One", content: malformed)
    command("migrate")
    perform_enqueued_jobs
    get @url
    report = response.parsed_body.fetch("migration")
    assert_equal "issues", report["status"]
    assert_equal 1, report.dig("counts", "failed")
    assert_includes report["issues"].sole, "revision_id=#{file.versions.sole.id}"
    assert_not_includes response.body, "not-base64"
    assert_equal malformed, file.reload.snapshots.read
  end

  private
    def drawing(assets = true)
      JSON.generate(format: "magenta", version: 12, name: "Плакат", id: "art", objects: [],
        assets: assets ? [ { id: "image", data: "AQID" }, { id: "copy", data: "AQID" } ] : [])
    end

    def command(operation, id = nil)
      post @url, params: { operation: operation, id: id, password: @password }, as: :json
    end
end
