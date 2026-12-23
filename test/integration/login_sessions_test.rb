require "test_helper"

class LoginSessionsTest < ActionDispatch::IntegrationTest
  setup do
    InstanceSetting.current.update!(mode: "team")
    @user = User.create!(name: "Alex", email: "alex@example.test", password: "example-password")
    @path = "/account/sessions"
    @first, @id = login(@user, "Mozilla/5.0 (Macintosh) Chrome/125.0 Safari/537.36")
  end

  test "accounts see only their own sessions and can revoke another browser without revoking themselves" do
    second, id = login(@user, "Mozilla/5.0 (iPhone) Version/17.0 Mobile Safari/604.1")
    other = User.create!(name: "B", email: "b@example.test", password: "example-password")
    third, foreign = login(other)
    @first.get @path
    rows = @first.response.parsed_body
    assert_equal 2, rows.size
    assert_equal @id, rows.select { |item| item["current"] }.sole["id"]
    assert_equal [ "Chrome · macOS", "Safari · iPhone" ], rows.pluck("device").sort
    assert_equal %w[created_at current device id last_active_at], rows.first.keys.sort
    @first.delete "#{@path}/#{foreign}"
    assert_equal 404, @first.response.status
    @first.delete "#{@path}/#{@id}"
    assert_equal 422, @first.response.status
    @first.delete "#{@path}/#{id}"
    assert_equal 204, @first.response.status
    second.get "#{@path}/current"
    assert_equal 401, second.response.status
    second.get "/account"
    assert_nil second.response.parsed_body["user"]
    assert_current @first, @id
    assert_current third, foreign
  end

  test "ending all others also blocks unseen legacy cookies but allows a new sign in" do
    second, = login(@user)
    third, = login(@user)
    @first.delete "#{@path}/others"
    assert_equal 204, @first.response.status
    assert @user.reload.legacy_sessions_closed?
    assert_equal [ @id ], @user.login_sessions.ids
    [ second, third ].each do |client|
      client.get @path
      assert_equal 401, client.response.status
    end
    assert_current @first, @id
    fresh, id = login(@user)
    assert_current fresh, id
    fresh.post "/account/logout", as: :json
    assert_equal [ @id ], @user.login_sessions.ids
  end

  test "last activity is throttled and a passive status poll does not keep a device active" do
    before = LoginSession.find(@id).last_active_at
    travel 20.seconds
    @first.get "/account"
    assert_equal before, LoginSession.find(@id).last_active_at
    travel 2.minutes
    assert_current @first, @id
    assert_equal before, LoginSession.find(@id).last_active_at
    @first.get "#{@path}/current?active=1"
    assert_operator LoginSession.find(@id).last_active_at, :>, before
    @user.update!(password: "example-password-changed")
    assert_empty @user.login_sessions
    @first.get @path
    assert_equal 401, @first.response.status
  end

  test "a revoked cookie cannot write, even if the client keeps its old session cookie" do
    second, id = login(@user)
    cookie = Rails.application.config.session_options.fetch(:key)
    original = second.cookies[cookie]
    assert original.present?
    @first.delete "#{@path}/#{id}"
    2.times do
      second.cookies[cookie] = original
      second.post "/server_files", params: { name: "Blocked", content: File.read("examples/bloom.magenta") },
        headers: { "X-Magenta-Workspace" => @user.personal_workspace.sync_key }, as: :json
      assert_equal 401, second.response.status
    end
    assert_empty @user.personal_workspace.server_files
  end

  test "anonymous requests cannot list or revoke logins" do
    get @path
    assert_response :unauthorized
    delete "#{@path}/others"
    assert_response :unauthorized
    assert_current @first, @id
  end

  test "a pre-registry cookie is enrolled once and cannot recreate a revoked entry" do
    legacy = Struct.new(:id).new(Struct.new(:public_id).new("legacy-one"))
    request = Struct.new(:session, :user_agent).new({}.tap { |s| s.define_singleton_method(:id) { legacy.id } }, "Firefox/120")
    login = LoginSession.resolve(@user, request)
    assert_equal login, LoginSession.resolve(@user, request)
    @first.delete "#{@path}/#{login.id}"
    assert_nil LoginSession.resolve(@user, request)
    @first.delete "#{@path}/others"
    legacy.id.public_id = "legacy-two"
    assert_nil LoginSession.resolve(@user.reload, request)
  end

  private
    def login(user, agent = "Firefox")
      client = open_session
      client.post "/account/login", params: { email: user.email, password: "example-password" },
        headers: { "User-Agent" => agent }, as: :json
      assert_equal 200, client.response.status
      id = client.response.parsed_body.fetch("login_id")
      assert id
      [ client, id ]
    end

    def assert_current(client, id)
      client.get "#{@path}/current"
      assert_equal 200, client.response.status
      assert_equal id, client.response.parsed_body["id"]
    end
end
