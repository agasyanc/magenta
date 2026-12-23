require "test_helper"

class AdminTest < ActionDispatch::IntegrationTest
  include Devise::Test::IntegrationHelpers

  setup do
    @settings = InstanceSetting.current
    @settings.update!(mode: "team", registration: "closed")
    @password = "owner-password"
    @owner, @admin, @member = %w[owner admin user].map do |role|
      User.create!(name: role, email: "#{role}@example.test", role: role, password: @password)
    end
  end

  test "server roles are enforced and administrators cannot manage owners or backups" do
    get "/admin"
    assert_response :forbidden
    sign_in @member
    get "/admin/state"
    assert_response :forbidden
    sign_in @admin
    get "/admin/state"
    assert_response :ok
    assert_not response.parsed_body.key?("backups")
    assert_not response.parsed_body.to_json.include?("encrypted_password")
    patch "/admin/settings", params: { changes: { guest_access: false } }, as: :json
    assert_response :forbidden
    post "/admin/backups", params: { password: @password }, as: :json
    assert_response :forbidden
    change(@owner, "suspend")
    assert_response :forbidden
    change(@member, "promote")
    assert_response :forbidden
    sign_in @owner
    change(@owner, "demote")
    assert_response :forbidden
    change(@member, "promote", "incorrect")
    assert_response :unprocessable_content
    change(@member, "promote")
    assert_response :no_content
    assert_equal "admin", @member.reload.role
    change(@member, "demote")
    assert_response :no_content
    assert_equal "user", @member.reload.role
    assert_equal 2, AdminEvent.count
  end

  test "closed registration allows explicit creation and a single use password link" do
    sign_in @admin
    post "/admin/users", params: { name: "Artist", email: "studio@example.test", role: "admin" }, as: :json
    assert_response :created
    artist = User.find_by!(email: "studio@example.test")
    assert artist.activation_pending?
    assert_equal "user", artist.role
    token = response.parsed_body.fetch("token")
    sign_out @admin
    2.times do |index|
      post reset_account_path, params: { token: token, password: "example-password" }, as: :json
      assert_response index.zero? ? :no_content : :unprocessable_content
    end
    assert artist.reload.active_for_authentication?
  end

  test "suspension revokes the existing session and links while retaining the workspace" do
    other = open_session
    other.post login_account_path, params: { email: @member.email, password: @password }, as: :json
    assert_equal 200, other.response.status
    key = @member.personal_workspace.sync_key
    old = @member.generate_token_for(:password_reset)
    sign_in @admin
    change(@member, "suspend")
    assert_response :no_content
    assert_nil User.find_by_token_for(:password_reset, old)
    assert_not @member.reload.active_for_authentication?
    change(@member, "resume")
    assert_response :no_content
    other.get account_path
    assert_nil other.response.parsed_body["user"]
    assert_equal key, @member.personal_workspace.sync_key
  end

  test "owner edits validated settings and cannot change environment overrides" do
    sign_in @owner
    get "/admin/state"
    version = response.parsed_body.fetch("version")
    patch "/admin/settings", params: { version: version, changes: { guest_access: false, trash_days: 0 } }, as: :json
    assert_response :unprocessable_content
    assert @settings.reload.guest_access
    patch "/admin/settings", params: { version: version, changes: { registration: "approval", trash_days: 90, guest_access: false } }, as: :json
    assert_response :no_content
    assert_equal "approval", @settings.reload.registration
    assert_equal 90, @settings.trash_days
    assert_not @settings.guest_access
    patch "/admin/settings", params: { version: version, changes: { trash_days: 45 } }, as: :json
    assert_response :conflict
    begin
      original = ENV["MAGENTA_REGISTRATION"]
      ENV["MAGENTA_REGISTRATION"] = "invite"
      patch "/admin/settings", params: { version: @settings.updated_at.iso8601(6), changes: { registration: "open" } }, as: :json
      assert_response :forbidden
    ensure
      ENV["MAGENTA_REGISTRATION"] = original
    end
    assert_equal "approval", @settings.reload.registration
  end

  test "backup downloads and deletion require the owner and current password" do
    Dir.mktmpdir do |dir|
      old = ENV["MAGENTA_BACKUP_DIR"]
      begin
        ENV["MAGENTA_BACKUP_DIR"] = dir
        id = "20261223T160000Z-0123456789ab"
        folder = File.join(dir, Rails.env)
        Dir.mkdir(folder)
        file = File.join(folder, "#{id}.sqlite3")
        File.write(file, "private data")
        sign_in @admin
        post "/admin/backups/#{id}/download", params: { password: @password }, as: :json
        assert_response :forbidden
        delete "/admin/backups/#{id}", params: { password: @password }, as: :json
        assert_response :forbidden
        sign_in @owner
        post "/admin/backups/#{id}/download", params: { password: "wrong" }, as: :json
        assert_response :unprocessable_content
        post "/admin/backups/invalid/download", params: { password: @password }, as: :json
        assert_response :not_found
        link_id = "20261223T160001Z-0123456789ab"
        File.symlink(file, File.join(folder, "#{link_id}.sqlite3"))
        post "/admin/backups/#{link_id}/download", params: { password: @password }, as: :json
        assert_response :not_found
        post "/admin/backups/#{id}/download", params: { password: @password }, as: :json
        assert_response :ok
        assert_equal "private data", response.body
        delete "/admin/backups/#{id}", params: { password: @password }, as: :json
        assert_response :no_content
        assert_not File.exist?(file)
        assert_equal [ "Downloaded backup", "Deleted backup" ], AdminEvent.order(:id).pluck(:operation)
      ensure
        ENV["MAGENTA_BACKUP_DIR"] = old
      end
    end
  end

  private
    def change(user, operation, password = @password)
      patch "/admin/users/#{user.id}", params: { operation: operation, password: password }, as: :json
    end
end
