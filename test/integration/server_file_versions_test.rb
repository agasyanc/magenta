require "test_helper"

class ServerFileVersionsTest < ActionDispatch::IntegrationTest
  setup do
    InstanceSetting.current.update!(guest_storage: true)
    get root_path
    @content = { format: "magenta", version: 12, name: "One", id: "abc", objects: [], assets: [] }.to_json
    post server_files_path, params: { name: "One", content: @content }, as: :json
    @id = response.parsed_body.fetch("id")
    @path = server_file_versions_path(@id)
    @first = server_file_version_path(@id, 0)
    @restore = restore_server_file_version_path(@id, 0)
  end

  test "history follows committed revisions including restores, skipping replays" do
    patch @first, params: { label: "  Original  ", content: "overwrite" }, as: :json
    assert_response :ok
    assert_equal "Original", response.parsed_body["label"]
    payload = { name: "Two", content: @content.sub("One", "Two"), lock_version: 0 }
    assert_difference "ServerFileVersion.count", 1 do
      2.times do
        patch server_file_path(@id), params: payload, headers: { "Idempotency-Key" => "a" * 32 }, as: :json
        assert_response :ok
      end
    end
    get @path
    assert_equal [ 1, 0 ], response.parsed_body.pluck("number")
    assert_equal %w[created_at label name number], response.parsed_body.first.keys.sort
    get @path, params: { before: 1 }
    assert_equal [ "Original" ], response.parsed_body.pluck("label")
    get @first
    assert_equal @content, response.parsed_body["content"]
    post @restore, params: { lock_version: 0 }, as: :json
    assert_response :conflict
    post @restore, params: { lock_version: 1 }, as: :json
    assert_response :ok
    assert_equal 2, response.parsed_body["lock_version"]
    assert_equal @content, response.parsed_body["content"]
    get server_file_path(@id)
    assert_equal "One", response.parsed_body["name"]
    get server_file_version_path(@id, 1)
    assert_equal payload[:content], response.parsed_body["content"]
    post @restore, params: { lock_version: 2 }, as: :json
    assert_equal 3, response.parsed_body["lock_version"]
    get @path
    assert_equal [ 3, 2, 1, 0 ], response.parsed_body.pluck("number")
  end

  test "history pages keep the oldest snapshot available for restore" do
    file = ServerFile.find(@id)
    51.times do |index|
      name = "Revision #{index + 1}"
      file.update!(name: name, content: @content.sub("One", name))
    end
    get @path
    assert_response :ok
    first = response.parsed_body.pluck("number")
    assert_equal 50, first.size
    get @path, params: { before: first.last }
    assert_response :ok
    assert_equal 51.downto(0).to_a, first + response.parsed_body.pluck("number")
    post @restore, params: { lock_version: 51 }, as: :json
    assert_response :ok
    assert_equal @content, response.parsed_body.fetch("content")
    assert_equal 52, file.reload.lock_version
    assert_equal 53, file.versions.count
  end

  test "invalid edits leave history intact" do
    assert_no_difference "ServerFileVersion.count" do
      patch @first, params: { label: "a" * 121 }, as: :json
      assert_response :unprocessable_content
      post @restore, params: { lock_version: 0 }, as: :json
      assert_response :unprocessable_content
      patch server_file_path(@id), params: { name: "One", content: @content, lock_version: 0 }, as: :json
      assert_response :ok
      patch server_file_path(@id), params: { name: "Two", content: "bad", lock_version: 0 }, as: :json
      assert_response :unprocessable_content
    end
  end

  test "versions are private to the file workspace" do
    get @path, headers: { "X-Magenta-Workspace" => "wrong" }
    assert_response :forbidden
    other = open_session
    other.get root_path
    other.get @path
    other.assert_response :not_found
    other.get @first
    other.assert_response :not_found
    other.patch @first, params: { label: "Other" }, as: :json
    other.assert_response :not_found
    other.post @restore, params: { lock_version: 0 }, as: :json
    other.assert_response :not_found
  end
end
