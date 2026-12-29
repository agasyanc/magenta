require "test_helper"

class StyleLibrariesTest < ActionDispatch::IntegrationTest
  include Devise::Test::IntegrationHelpers

  setup do
    InstanceSetting.current.update!(mode: "team", guest_storage: true)
    @user = User.create!(name: "Artist", email: "artist@example.test", password: "example-password")
    @team = Workspace.create!(name: "Studio", kind: "team")
    @member = @team.memberships.create!(user: @user, role: "editor")
    @project = @team.projects.create!(name: "Design")
    @styles = [
      { id: "ink", kind: "color", name: "Ink", light: "#1234", dark: "rgba(255, 0, 68, 0.4)" },
      { id: "space", kind: "number", name: "Gap", light: 4, dark: 8 },
      { id: "private", kind: "color", name: "Private", light: "#ccc", dark: "#aaa" }
    ]
    @file = @team.server_files.create!(project: @project, name: "Source", content: drawing)
    @prefix = "/teams/#{@team.id}"
    @headers = { "X-Magenta-Workspace" => @member.sync_key }
    sign_in @user
  end

  test "publish selected saved entries, preserve stable IDs and retain snapshots after document history pruning" do
    publish(style_ids: %w[space ink], entries: [ { light: "forged" } ])
    assert_response :created
    first = response.parsed_body
    assert_equal [ 1, 0 ], first.values_at("number", "source_version")
    assert_equal %w[space ink], first.fetch("entries").pluck("style_id")
    assert_equal "#1234", first["entries"].last["light"]
    assert_equal 0, @file.reload.lock_version
    assert_no_match(/Private|forged|assets|objects/, response.body)
    @styles.first.merge!(name: "Primary", light: "#abcd00")
    @file.update!(content: drawing)
    publish(base_version: 1, name: "Palette")
    assert_response :created
    second = response.parsed_body
    assert_equal first["id"], second["id"]
    assert_equal first["entries"].last["id"], second["entries"].sole["id"]
    assert_equal [ 2, 1, "Palette" ], second.values_at("number", "source_version", "name")
    @file.versions.where(number: 0).delete_all
    path = "#{catalog}/#{first["id"]}"
    get path, headers: @headers
    assert_equal second, response.parsed_body
    get "#{path}/versions/1", headers: @headers
    assert_equal first, response.parsed_body
    get "#{path}/versions", headers: @headers
    assert_equal [ 2, 1 ], response.parsed_body.pluck("number")
    assert_not response.body.include?("entries")
    get "#{path}/versions?before=2", headers: @headers
    assert_equal 1, response.parsed_body.sole["number"]
    get catalog, headers: @headers
    assert_equal second.except("entries"), response.parsed_body.sole
    version = StyleLibraryVersion.first
    assert_raises(ActiveRecord::ReadOnlyRecord) { version.update!(name: "Changed") }
    assert_raises(ActiveRecord::ReadOnlyRecord) { version.destroy! }
  end

  test "publish only supported values for typography and effects" do
    type = { family: "Inter", bold: false, size: 12, tracking: 0, leading: 130, weight: 420, extra: "hidden" }
    shadow = [ { type: "shadow", visible: true, x: 1, y: 2, blur: 3, color: "#333", extra: "hidden" } ]
    @styles << { id: "body", kind: "typography", name: "Body", light: type, dark: type }
    @styles << { id: "fx", kind: "effects", name: "Elevation", light: shadow, dark: shadow }
    @file.update!(content: drawing)
    publish(style_ids: %w[body fx])
    assert_response :created
    assert_no_match(/hidden|extra/, response.body)
    body, fx = response.parsed_body["entries"]
    assert_equal 420, body.dig("light", "weight")
    assert_equal "#333", fx.dig("dark", 0, "color")
  end

  test "invalid selections and stale publishers never advance the head" do
    [ [], %w[ink missing], %w[ink ink], "ink", [ 1 ] ].each do |ids|
      publish(style_ids: ids)
      assert_response :unprocessable_content
    end
    publish(name: " ")
    assert_response :unprocessable_content
    assert_empty StyleLibrary.all
    publish
    assert_response :created
    publish
    assert_response :conflict
    @styles.first[:source] = { styleId: "foreign" }
    @file.update!(content: drawing)
    publish(lock_version: 0, base_version: 1)
    assert_response :conflict
    publish(base_version: 1)
    assert_response :unprocessable_content
    @styles.first.delete(:source)
    @styles.first[:dark] = "rgb(300,0,0)"
    @file.update!(content: drawing)
    publish(base_version: 1)
    assert_response :unprocessable_content
    assert_equal 1, StyleLibrary.sole.latest_number
    assert_equal 1, StyleLibraryVersion.count
  end

  test "read access follows the active source including direct grants, revocation and trash" do
    publish
    path = "#{catalog}/#{response.parsed_body.fetch("id")}"
    @project.update!(restricted: true)
    get catalog, headers: @headers
    assert_empty response.parsed_body
    get "#{path}/versions/1", headers: @headers
    assert_response :not_found
    publish(base_version: 1)
    assert_response :not_found
    rule = @member.access_rules.create!(server_file: @file, role: "viewer")
    get path, headers: @headers
    assert_response :ok
    publish(base_version: 1)
    assert_response :forbidden
    rule.update!(role: "none")
    get "#{path}/versions", headers: @headers
    assert_response :not_found
    rule.update!(role: "editor")
    @file.update_columns(trashed_at: Time.current)
    get path, headers: @headers
    assert_response :not_found
    @file.update_columns(trashed_at: nil)
    get path, headers: @headers
    assert_response :ok
    @file.destroy!
    assert_empty StyleLibrary.all
    assert_empty StyleLibraryVersion.all
  end

  test "personal copies have independent identities and cannot use team library IDs or stale credentials" do
    publish
    first = response.parsed_body
    @prefix = ""
    get catalog, headers: @headers
    assert_response :forbidden
    space = @user.personal_workspace
    @headers = { "X-Magenta-Workspace" => space.sync_key }
    publish
    assert_response :not_found
    get "#{catalog}/#{first["id"]}", headers: @headers
    assert_response :not_found
    @file = space.server_files.create!(name: "Copy", content: drawing)
    publish
    assert_response :created
    assert_not_equal first["id"], response.parsed_body["id"]
    assert_not_equal first["entries"].sole["id"], response.parsed_body["entries"].sole["id"]
    sign_out @user
    get root_path
    get catalog
    assert_response :forbidden
    get "/guest/style_libraries"
    assert_response :forbidden
  end

  test "a second team cannot read history or publish against the first team's source" do
    publish
    first = response.parsed_body
    lab = Workspace.create!(name: "Lab", kind: "team")
    member = lab.memberships.create!(user: @user, role: "owner")
    @prefix = "/teams/#{lab.id}"
    get catalog, headers: @headers
    assert_response :forbidden
    @headers = { "X-Magenta-Workspace" => member.sync_key }
    get catalog, headers: @headers
    assert_equal [], response.parsed_body
    [ "", "/versions", "/versions/1" ].each do |suffix|
      get "#{catalog}/#{first["id"]}#{suffix}", headers: @headers
      assert_response :not_found
    end
    publish(base_version: 1)
    assert_response :not_found
    assert_equal 1, StyleLibraryVersion.count
  end

  test "limited members only see granted sources and lose access when removed" do
    publish
    id = response.parsed_body.fetch("id")
    @member.update!(limited: true)
    get catalog, headers: @headers
    assert_equal [], response.parsed_body
    grant = @member.access_rules.create!(server_file: @file, role: "commenter")
    get catalog, headers: @headers
    assert_equal id, response.parsed_body.sole["id"]
    publish(base_version: 1)
    assert_response :forbidden
    grant.update!(role: "editor")
    publish(base_version: 1)
    assert_response :created
    grant.destroy!
    @member.destroy!
    get "#{catalog}/#{id}", headers: @headers
    assert_response :not_found
  end

  test "publishing from extracted storage leaves the source, assets and history alone" do
    data = JSON.parse(drawing)
    data["assets"] << { id: "original", data: Base64.strict_encode64("original image") }
    @file.update!(content: data.to_json)
    assert_predicate @file, :portable_digest?
    assert_no_difference [ "WorkspaceResource.count", "ServerFileVersion.count" ] do
      publish
      assert_response :created
    end
    assert_equal data.to_json, @file.reload.snapshots.read
    assert_equal [ "ink" ], response.parsed_body.fetch("entries").pluck("style_id")
  end

  private
    def catalog
      "#{@prefix}/style_libraries"
    end

    def drawing
      { format: "magenta", version: 20, id: "doc", name: "Source", pages: [ { id: "page", name: "Page" } ],
        library: { theme: "light", entries: @styles }, objects: [], assets: [] }.to_json
    end

    def publish(**options)
      post "#{@prefix}/server_files/#{@file.id}/style_library", headers: @headers,
        params: { name: "Kit", style_ids: [ "ink" ], lock_version: @file.lock_version, base_version: 0 }.merge(options), as: :json
    end
end
