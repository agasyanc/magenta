require "test_helper"

class FileSizeTest < ActionDispatch::IntegrationTest
  test "a document at the byte limit saves and a larger edit preserves the last version" do
    InstanceSetting.current.update!(guest_storage: true)
    get root_path
    content = { format: "magenta", version: 12, name: "Плакат", id: "large", objects: [], assets: [] }.to_json
    content << " " * (ServerFile::MAX_BYTES - content.bytesize)
    post server_files_path, params: { name: "Плакат", content: content }, as: :json
    assert_response :created
    file = ServerFile.find(response.parsed_body.fetch("id"))
    assert_equal ServerFile::MAX_BYTES, file.content.bytesize
    content << " "
    patch server_file_path(file), params: { name: "Changed", content: content, lock_version: 0 }, as: :json
    assert_response 413
    assert_equal 0, file.reload.lock_version
    assert_equal "Плакат", file.name
    assert_equal 1, file.versions.count
    assert file.versions.sole.content == file.content
    assert_equal ServerFile::MAX_BYTES, file.content.bytesize
  end
end
