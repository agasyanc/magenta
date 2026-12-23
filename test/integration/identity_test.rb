require "test_helper"

class IdentityTest < ActionDispatch::IntegrationTest
  include Devise::Test::IntegrationHelpers

  setup do
    host! "127.0.0.1:3187"
    @local = { "magenta.local_port" => 3187, "REMOTE_ADDR" => "127.0.0.1" }
    @payload = { name: "Example", content: { format: "magenta", version: 12, id: "abc",
      name: "Example", objects: [], assets: [] }.to_json }
  end

  test "only the dedicated listener can start a shared local profile" do
    get root_path, headers: { "Magenta-Local-Port" => "3187" }
    assert_response :ok
    assert_select "canvas[data-files='']"
    assert_empty User.all
    post server_files_path, params: @payload, as: :json
    assert_response :forbidden

    assert_difference [ "User.count", "Workspace.count", "Membership.count" ], 1 do
      2.times { get root_path, env: @local }
    end
    owner = User.sole
    assert owner.local_profile?
    assert_nil owner.email
    assert_equal "owner", owner.role
    assert_not owner.active_for_authentication?
    assert_equal owner.personal_workspace.sync_key, css_select("canvas").first["data-workspace"]
    post server_files_path, params: @payload, env: @local, as: :json
    assert_response :created
    assert_equal owner.personal_workspace, ServerFile.sole.workspace
    get server_files_path
    assert_response :forbidden
    other = open_session
    other.host! "127.0.0.1:3187"
    other.get server_files_path, env: @local
    assert_equal "Example", other.response.parsed_body.sole["name"]
    assert_equal 1, User.count
  end

  test "enabling Team preserves the local owner and files and ends automatic login" do
    post server_files_path, params: @payload, env: @local, as: :json
    assert_response :created
    owner = User.sole
    key = owner.personal_workspace.sync_key
    file = ServerFile.sole
    versions = file.versions.ids
    credentials = { name: "Artist", email: "artist@example.test", password: "example-password" }
    post enable_team_account_path, params: credentials.merge(password: "short"), env: @local, as: :json
    assert_response :unprocessable_content
    assert owner.reload.local_profile?
    assert_equal "personal", InstanceSetting.current.mode

    post enable_team_account_path, params: credentials, env: @local, as: :json
    assert_response :ok
    assert_equal "team", response.parsed_body.fetch("mode")
    assert_equal owner.id, response.parsed_body.dig("user", "id")
    assert_equal "owner", response.parsed_body.dig("user", "role")
    assert_equal key, response.parsed_body.fetch("workspace")
    assert_equal 5, response.parsed_body.fetch("codes").uniq.size
    post logout_account_path, env: @local, as: :json
    assert_response :ok
    get server_files_path, env: @local
    assert_response :forbidden
    post login_account_path, params: credentials, env: @local, as: :json
    assert_response :ok
    get server_file_path(file), env: @local, as: :json
    assert_response :ok
    assert_equal @payload[:content], response.parsed_body.fetch("content")
    assert_equal versions, file.reload.versions.ids
  end

  test "rejects indirect requests, proxy headers and unexpected origins" do
    [ { "REMOTE_ADDR" => "192.0.2.1" }, { "HTTP_HOST" => "other.example:3187" },
      { "HTTP_X_FORWARDED_FOR" => "127.0.0.1" }, { "HTTP_ORIGIN" => "https://other.example" } ].each do |extra|
      get root_path, env: @local.merge(extra)
      assert_response :forbidden
    end
    assert_empty User.all
  end

  test "Team and credentialed Personal owners never sign in automatically" do
    settings = InstanceSetting.current
    settings.update!(mode: "team")
    get root_path, env: @local
    assert_empty User.all
    owner = User.create!(name: "Owner", email: "owner@example.org", password: "example-password", role: "owner")
    settings.update!(mode: "personal", guest_access: false)
    get root_path, env: @local
    assert_response :forbidden
    sign_in owner
    get root_path, env: @local
    assert_response :ok
    assert_equal owner.personal_workspace.sync_key, css_select("canvas").first["data-workspace"]
  end

  test "system roles do not grant document access or accept another queue" do
    InstanceSetting.current.update!(mode: "team")
    user = User.create!(name: "Artist", email: "artist@example.org", password: "example-password")
    admin = User.create!(name: "Admin", email: "admin@example.org", password: "example-password", role: "admin")
    sign_in user
    post server_files_path, params: @payload, as: :json
    assert_response :created
    id = response.parsed_body.fetch("id")
    sign_out user
    sign_in admin
    get server_file_path(id)
    assert_response :not_found
    get server_file_versions_path(id)
    assert_response :not_found
    post server_files_path, params: @payload, as: :json,
      headers: { "X-Magenta-Workspace" => user.personal_workspace.sync_key }
    assert_response :forbidden
  end

  test "legacy encrypted cookies retain their queue and separate guest files" do
    get root_path
    key = SecureRandom.hex(32)
    jar = ActionDispatch::Cookies::CookieJar.build(request, {})
    jar.encrypted[:magenta_workspace] = key
    cookies[:magenta_workspace] = jar[:magenta_workspace]
    scope = Digest::SHA256.hexdigest(key)
    guest = Workspace.create!(name: "Guest", kind: "guest", sync_key: scope)
    file = guest.server_files.create!(@payload)
    get root_path, env: @local
    assert_select "a[href='/guest']"
    get guest_path, env: @local
    assert_equal scope, css_select("canvas").first["data-workspace"]
    get guest_server_files_path, env: @local
    assert_equal file.id, response.parsed_body.sole["id"]
    get server_files_path, env: @local
    assert_empty response.parsed_body
    post guest_server_files_path, params: @payload, headers: { "X-Magenta-Workspace" => scope }, env: @local, as: :json
    assert_response :created
    assert_equal 2, guest.server_files.count
    InstanceSetting.current.update!(guest_storage: false)
    get guest_server_files_path, env: @local
    assert_response :forbidden
  end
end
