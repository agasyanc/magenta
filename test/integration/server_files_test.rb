require "test_helper"

class ServerFilesTest < ActionDispatch::IntegrationTest
  setup do
    InstanceSetting.current.update!(guest_storage: true)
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

  test "queued creates and updates can be retried after a lost response" do
    workspace = css_select("canvas").first["data-workspace"]
    assert_match(/\A[a-f0-9]{64}\z/, workspace)
    headers = { "Idempotency-Key" => "a" * 32, "X-Magenta-Workspace" => workspace }
    payload = { name: "Test", content: @content }
    assert_difference "ServerFile.count", 1 do
      post server_files_path, params: payload, headers: headers, as: :json
      assert_response :created
      original = response.parsed_body
      post server_files_path, params: payload, headers: headers, as: :json
      assert_response :ok
      assert_equal original, response.parsed_body
    end
    path = server_file_path(response.parsed_body["id"])
    patch_headers = headers.merge("Idempotency-Key" => "b" * 32)
    2.times do
      patch path, params: payload.merge(name: "After", lock_version: 0), headers: patch_headers, as: :json
      assert_response :ok
      assert_equal 1, response.parsed_body["lock_version"]
    end
    patch path, params: payload.merge(lock_version: 0), headers: patch_headers, as: :json
    assert_response :conflict
    post server_files_path, params: payload, headers: headers, as: :json
    assert_response :conflict
    get path
    assert_not response.parsed_body.key?("creation_token")
  end

  test "raw revisions preserve bytes, access checks, replay and validation" do
    post server_files_path, params: { name: "Test", content: @content }, as: :json
    file = ServerFile.find(response.parsed_body["id"])
    path = server_file_path(file)
    name = "Палитра + 50%"
    content = JSON.pretty_generate(JSON.parse(@content).merge("name" => name)) + "\n"
    headers = { "CONTENT_TYPE" => "application/octet-stream", "ACCEPT" => "application/json",
      "X-Magenta-Revision" => "0", "X-Magenta-Name" => CGI.escapeURIComponent(name), "Idempotency-Key" => "c" * 32 }
    patch path, params: content, headers: headers.merge("X-Magenta-Workspace" => "wrong")
    assert_response :forbidden
    patch path, params: content, headers: headers.except("X-Magenta-Revision")
    assert_response :bad_request
    patch path, params: content, headers: headers.merge("X-Magenta-Name" => "%FF")
    assert_response :bad_request
    patch path, params: +"{", headers: headers
    assert_response :unprocessable_content
    assert_difference "file.versions.count", 1 do
      2.times do
        patch path, params: content, headers: headers
        assert_response :ok
        assert_equal 1, response.parsed_body["lock_version"]
      end
    end
    patch path, params: @content, headers: headers
    assert_response :conflict
    assert_equal name, file.reload.name
    assert_equal Encoding::UTF_8, file.snapshots.read.encoding
    assert_equal content.b, file.snapshots.read.b
    assert_equal @content, file.versions.find_by!(number: 0).content
  end

  test "a pending upload cannot silently cross workspace boundaries" do
    assert_no_difference "ServerFile.count" do
      post server_files_path, params: { name: "Test", content: @content },
        headers: { "X-Magenta-Workspace" => "wrong" }, as: :json
      assert_response :forbidden
      post server_files_path, params: { name: "Test", content: @content },
        headers: { "Idempotency-Key" => "short" }, as: :json
      assert_response :bad_request
    end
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
