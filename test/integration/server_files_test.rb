require "test_helper"

class ServerFilesTest < ActionDispatch::IntegrationTest
  setup do
    @content = { format: "magenta", version: 12, name: "Test", id: "abc", objects: [], assets: [] }.to_json
    get root_path
  end

  test "create list open and update, rejecting stale writes" do
    post server_files_path, params: { name: "Test", content: @content }, as: :json
    assert_response :created
    file = response.parsed_body
    assert_equal 0, file["lock_version"]
    assert_not file.key?("owner_key")
    assert_not file.key?("content")
    get server_files_path
    assert_equal [ file ], response.parsed_body
    path = server_file_path(file["id"])
    get path
    assert_equal @content, response.parsed_body["content"]
    assert_not response.parsed_body.key?("owner_key")
    patch path, params: { name: "New", content: @content, lock_version: 0 }, as: :json
    assert_response :ok
    assert_equal 1, response.parsed_body["lock_version"]
    patch path, params: { name: "Old", content: @content, lock_version: 0 }, as: :json
    assert_response :conflict
    get path
    assert_equal "New", response.parsed_body["name"]
  end

  test "keeps the original image, pattern transform and stroke settings in a saved file" do
    document = JSON.parse(@content)
    data = Base64.strict_encode64(Rails.root.join("public/icon.png").binread)
    document["assets"] << { id: "image", data: data }
    texture = { kind: "pattern", asset: "image", repeat: "repeat-x", width: 40, height: 40,
                transform: { a: 0, b: 1, c: -1, d: 0, tx: 8, ty: 5 } }
    nodes = [ [ 0, 0 ], [ 100, 0 ], [ 100, 100 ] ].map { |x, y| { p: { x: x, y: y } } }
    layer = { id: "paint", kind: "fill", visible: true, blendMode: "normal", texture: texture }
    stroke = { id: "line", kind: "stroke", visible: true, blendMode: "normal", color: "#ff7833",
               width: 16, cap: "round", join: "miter", miterLimit: 4, position: "outside", dash: [ 40, 24, 0, 24 ], dashOffset: -8 }
    shadow = { id: "fx", kind: "effect", type: "inner", visible: true, color: "#000000", x: 2, y: -3, blur: 6 }
    tracks = [ { path: [ "layer", "fx", "blur" ], keys: [ { time: 0, value: 6 }, { time: 1, value: 12 } ] } ]
    document["objects"] << { type: "frame", id: "frame", name: "Cover", color: "#ffffff", clip: true,
                             center: { x: 50, y: 50 }, width: 100, height: 100, rotation: 0 }
    document["objects"] << { type: "vector", id: "shape", parentId: "frame", tracks: tracks,
                             appearance: [ layer, stroke, shadow ], paths: [ { closed: true, nodes: nodes } ] }
    content = document.to_json
    post server_files_path, params: { name: "Pattern", content: content }, as: :json
    assert_response :created
    get server_file_path(response.parsed_body["id"])
    assert_equal content, response.parsed_body["content"]
  end

  test "other browsers cannot see or update a file by ID" do
    post server_files_path, params: { name: "Private", content: @content }, as: :json
    path = server_file_path(response.parsed_body["id"])
    other = open_session
    other.get server_files_path
    other.assert_response :forbidden
    other.get root_path
    other.get server_files_path
    assert_empty other.response.parsed_body
    other.get path
    other.assert_response :not_found
    other.patch path, params: { name: "New", content: @content, lock_version: 0 }, as: :json
    other.assert_response :not_found
  end

  test "rejects malformed or unsupported documents" do
    assert_no_difference "ServerFile.count" do
      [ "not json", "{}", @content.sub('"version":12', '"version":120') ].each do |bad|
        post server_files_path, params: { name: "Bad", content: bad }, as: :json
        assert_response :unprocessable_content
      end
    end
  end
end
