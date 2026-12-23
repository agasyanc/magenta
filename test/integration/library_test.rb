require "test_helper"

class LibraryTest < ActionDispatch::IntegrationTest
  setup do
    InstanceSetting.current.update!(guest_storage: true)
    get root_path
    @workspace = Workspace.find_by!(sync_key: css_select("canvas").first["data-workspace"])
    @content = { format: "magenta", version: 12, name: "One", id: "abc", objects: [], assets: [] }.to_json
    @file = @workspace.server_files.create!(name: "One", content: @content)
    @project = @workspace.projects.create!(name: "Print")
  end

  test "organizing a file does not create revisions or interfere with saves" do
    post projects_path, params: { name: "Web" }, as: :json
    assert_response :created
    project = response.parsed_body["id"]
    patch project_path(project), params: { name: "Mobile" }, as: :json
    assert_response :ok
    organize("move", project_id: project)
    organize("favorite", favorite: true)
    get library_server_files_path
    assert_equal %w[Mobile Print], response.parsed_body["projects"].pluck("name")
    row = response.parsed_body["files"].sole
    assert_equal true, row["favorite"]
    assert_equal project, row["project_id"]
    assert_not row.key?("content")
    assert_equal 0, @file.reload.lock_version
    assert_equal 1, @file.versions.count
    delete project_path(project), as: :json
    assert_response :no_content
    assert_nil @file.reload.project_id
    organize("rename", name: "Two")
    assert_equal "Two", JSON.parse(@file.reload.content)["name"]
    assert_equal 2, @file.versions.count
    post server_files_path, params: { name: "One", content: @content, project_id: @project.id }, as: :json
    assert_response :created
    assert_equal @project.id, ServerFile.find(response.parsed_body["id"]).project_id
  end

  test "trash blocks stale writes and keeps previews, favorites and versions until explicit deletion" do
    organize("move", project_id: @project.id)
    organize("favorite", favorite: true)
    stale = ServerFile.find(@file.id)
    organize("trash")
    assert_raises(ActiveRecord::StaleObjectError) { stale.update!(name: "Other tab") }
    get server_files_path
    assert_empty response.parsed_body
    get preview_server_file_path(@file)
    assert_equal @content, response.parsed_body["content"]
    patch server_file_path(@file), params: { name: "X", content: @content, lock_version: 0 }, as: :json
    assert_response :not_found
    get server_file_versions_path(@file)
    assert_response :not_found
    delete server_file_path(@file), as: :json
    assert_response :conflict
    organize("restore")
    assert_equal @project, @file.reload.project
    assert @file.favorite?
    assert_equal 1, @file.versions.count
    delete server_file_path(@file), as: :json
    assert_response :not_found
    organize("trash")
    delete server_file_path(@file), params: { trashed_at: @file.reload.trashed_at.as_json }, as: :json
    assert_response :no_content
    assert_empty ServerFileVersion.where(server_file_id: @file.id)
  end

  test "expiration cleans old trash only and deleted projects fall back to unfiled" do
    organize("move", project_id: @project.id)
    organize("trash")
    delete project_path(@project)
    organize("restore")
    assert_nil @file.reload.project_id
    organize("trash")
    travel 29.days do
      PurgeTrashJob.perform_now
      assert ServerFile.exists?(@file.id)
    end
    travel 31.days do
      get library_server_files_path
      assert_empty response.parsed_body["files"]
      assert_empty ServerFileVersion.where(server_file_id: @file.id)
    end
  end

  test "project and document operations are workspace scoped" do
    other = open_session
    other.get root_path
    other.get preview_server_file_path(@file)
    other.assert_response :not_found
    other.delete project_path(@project)
    other.assert_response :not_found
    other.post server_files_path, params: { name: "X", content: @content, project_id: @project.id }, as: :json
    other.assert_response :not_found
    other.patch organize_server_file_path(@file), params: { operation: "trash", lock_version: 0 }, as: :json
    other.assert_response :not_found
  end

  test "empty trash rejects a stale list and removes only confirmed files and their versions" do
    organize("trash")
    docs = [ { id: @file.id, trashed_at: @file.trashed_at.as_json } ]
    second = @workspace.server_files.create!(name: "Two", content: @content, trashed_at: Time.current)
    delete empty_trash_server_files_path, params: { documents: docs }, as: :json
    assert_response :conflict
    assert_equal 2, @workspace.server_files.trashed.count
    docs << { id: second.id, trashed_at: second.trashed_at.as_json }
    delete empty_trash_server_files_path, params: { documents: docs }, as: :json
    assert_response :no_content
    assert_empty @workspace.server_files.trashed
    assert_empty ServerFileVersion.where(server_file_id: [ second.id, @file.id ])
  end

  private
    def organize(operation, **attributes)
      @file = @workspace.server_files.find(@file.id)
      patch organize_server_file_path(@file), params: {
        operation: operation, lock_version: @file.lock_version, trashed_at: @file.trashed_at.as_json, **attributes
      }, as: :json
      assert_response :ok
      @file = @workspace.server_files.find(@file.id)
    end
end
