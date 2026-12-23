require "test_helper"

class AccountsTest < ActionDispatch::IntegrationTest
  include Devise::Test::IntegrationHelpers
  include ActiveJob::TestHelper

  setup do
    @settings = InstanceSetting.current
    @settings.update!(mode: "team", registration: "open")
    @credentials = { name: "Artist", email: "Artist@example.org", password: "example-password" }
    @owner = User.create!(name: "Owner", email: "owner@example.org", password: "owner-password", role: "owner")
  end

  test "registration creates a regular account, rotates sessions and restricts administration" do
    post register_account_path, params: @credentials.merge(role: "owner", local_profile: true), as: :json
    assert_response :ok
    body = response.parsed_body
    assert_equal "user", body.dig("user", "role")
    assert_equal "artist@example.org", body.dig("user", "email")
    assert_not body["user"].key?("encrypted_password")
    assert_equal 5, body["codes"].uniq.size
    get account_invitations_path
    assert_response :forbidden
    post logout_account_path, as: :json
    assert_response :ok
    assert_nil response.parsed_body["user"]
    get server_files_path
    assert_response :forbidden
    post login_account_path, params: @credentials.merge(password: "bad"), as: :json
    assert_response :unauthorized
    post login_account_path, params: @credentials, as: :json
    assert_response :ok
    assert_equal body["workspace"], response.parsed_body["workspace"]
    get root_path
    assert_select "button#account", text: "A"
  end

  test "single use email-bound invitations enforce expiry, revocation and transaction rollback" do
    @settings.update!(registration: "invite")
    sign_in @owner
    tokens = Array.new(3) do
      post account_invitations_path, params: { email: @credentials[:email] }, as: :json
      assert_response :created
      response.parsed_body["token"]
    end
    get account_invitations_path
    assert_equal 3, response.parsed_body.length
    assert_not response.parsed_body.first.key?("digest")
    delete account_invitation_path(Invitation.first), as: :json
    assert_response :no_content
    sign_out @owner
    post register_account_path, params: @credentials, as: :json
    assert_response :unprocessable_content
    post register_account_path, params: @credentials.merge(invitation: tokens.first), as: :json
    assert_response :unprocessable_content
    travel 8.days do
      post register_account_path, params: @credentials.merge(invitation: tokens.last), as: :json
      assert_response :unprocessable_content
    end
    payload = @credentials.merge(invitation: tokens.last)
    post register_account_path, params: payload.merge(email: "somebody@example.org"), as: :json
    assert_response :unprocessable_content
    post register_account_path, params: payload.merge(password: "short"), as: :json
    assert_response :unprocessable_content
    post register_account_path, params: payload, as: :json
    assert_response :ok
    assert_equal 1, Invitation.available.count
    post logout_account_path, as: :json
    post register_account_path, params: payload, as: :json
    assert_response :unprocessable_content
  end

  test "approval and closed registration policies work even with guest editing disabled" do
    @settings.update!(guest_access: false, registration: "closed")
    get root_path
    assert_response :forbidden
    assert_select "#locked #account"
    assert_select "canvas", 0
    post register_account_path, params: @credentials, as: :json
    assert_response :forbidden
    @settings.update!(registration: "approval")
    post register_account_path, params: @credentials, as: :json
    assert response.parsed_body["pending"]
    assert_nil response.parsed_body["user"]
    post login_account_path, params: @credentials, as: :json
    assert_response :forbidden
    sign_in @owner
    get pending_account_path
    id = response.parsed_body.sole.fetch("id")
    post approve_account_path, params: { id: id }, as: :json
    assert_response :no_content
    sign_out @owner
    post login_account_path, params: @credentials, as: :json
    assert_response :ok
    get root_path
    assert_response :ok
  end

  test "claim is explicit and preserves file ids, versions and optimistic locks" do
    @settings.update!(guest_storage: true)
    get root_path
    key = css_select("canvas").first["data-workspace"]
    content = { format: "magenta", version: 12, name: "File", id: "abc", objects: [], assets: [ { id: "original", data: "AQID" } ] }.to_json
    guest = Workspace.find_by!(sync_key: key)
    project = guest.projects.create!(name: "Print")
    file = guest.server_files.create!(content: content, name: "File", project: project, favorite: true)
    file.update!(name: "Renamed")
    versions = file.versions.ids
    post register_account_path, params: @credentials, as: :json
    claim = response.parsed_body.slice("guest_key", "count", "workspace")
    destination = Workspace.find_by!(sync_key: claim["workspace"])
    destination.server_files.create!(content: content, name: "Existing")
    original_id = destination.workspace_resources.sole.id
    destination.projects.create!(name: "Print")
    assert_equal 1, claim["count"]
    get server_file_path(file)
    assert_response :not_found
    post claim_account_path, params: claim.merge("workspace" => "other"), as: :json
    assert_response :forbidden
    post claim_account_path, params: claim, as: :json
    assert_response :ok
    assert_equal 1, response.parsed_body["moved"]
    file = ServerFile.find(file.id)
    assert_equal 1, file.lock_version
    assert_equal versions, file.versions.ids
    assert_empty guest.workspace_resources
    assert_equal original_id, destination.workspace_resources.sole.id
    assert_equal content, file.snapshots.read
    assert_equal content, file.snapshots.read_version(file.versions.find_by!(number: 0))
    assert_equal claim["workspace"], file.workspace.sync_key
    assert_equal "Print (2)", file.project.name
    assert_equal destination, file.project.workspace
    assert file.favorite?
    get guest_server_file_path(file)
    assert_response :not_found
    get server_file_path(file)
    assert_response :ok
  end

  test "recovery codes rotate, survive failed reset and work once" do
    post register_account_path, params: @credentials, as: :json
    original = response.parsed_body["codes"].first
    post codes_account_path, params: { password: @credentials[:password] }, as: :json
    code = response.parsed_body["codes"].first
    post logout_account_path, as: :json
    payload = { email: @credentials[:email], code: code, password: "new-example-password" }
    post reset_account_path, params: payload.merge(code: original), as: :json
    assert_response :unprocessable_content
    post reset_account_path, params: payload.merge(password: "bad"), as: :json
    assert_response :unprocessable_content
    post reset_account_path, params: payload, as: :json
    assert_response :no_content
    post reset_account_path, params: payload, as: :json
    assert_response :unprocessable_content
    post login_account_path, params: @credentials, as: :json
    assert_response :unauthorized
    post login_account_path, params: payload, as: :json
    assert_response :ok
  end

  test "admin reset links expire and cannot be reused or issued for the owner" do
    user = User.create!(@credentials)
    sign_in @owner
    post admin_reset_account_path, params: { password: "owner-password", email: @owner.email }, as: :json
    assert_response :unprocessable_content
    post admin_reset_account_path, params: { password: "owner-password", email: user.email }, as: :json
    payload = { token: response.parsed_body.fetch("token"), password: "replacement-password" }
    sign_out @owner
    travel 31.minutes do
      post reset_account_path, params: payload, as: :json
      assert_response :unprocessable_content
    end
    post reset_account_path, params: payload, as: :json
    assert_response :no_content
    post reset_account_path, params: payload, as: :json
    assert_response :unprocessable_content
  end

  test "mail recovery requires a verified email and links use configured public origin" do
    keys = %w[SMTP_ADDRESS MAGENTA_PUBLIC_URL MAGENTA_MAIL_FROM]
    prior = ENV.values_at(*keys)
    ENV.update(keys.zip(%w[mail.example.org https://example.org owner@example.org]).to_h)
    assert_no_enqueued_jobs do
      post recover_account_path, params: { email: @owner.email }, as: :json
      assert_response :accepted
    end
    @settings.update!(registration: "invite")
    sign_in @owner
    perform_enqueued_jobs do
      post account_invitations_path, params: { email: @credentials[:email], send_mail: true }, as: :json
      assert_response :created
    end
    invitation = mailed_token("invite")
    sign_out @owner
    perform_enqueued_jobs do
      post register_account_path, params: @credentials.merge(invitation: invitation), as: :json
      assert_response :ok
    end
    assert_nil response.parsed_body["user"]
    code = response.parsed_body.fetch("codes").first
    token = mailed_token("verify")
    travel 25.hours do
      post verify_account_path, params: { token: token }, as: :json
      assert_response :unprocessable_content
    end
    perform_enqueued_jobs do
      post login_account_path, params: @credentials, as: :json
      assert_response :forbidden
    end
    token = mailed_token("verify")
    post verify_account_path, params: { token: token }, as: :json
    assert_response :no_content
    post login_account_path, params: @credentials, as: :json
    assert_response :ok
    workspace = response.parsed_body.fetch("workspace")
    post logout_account_path, as: :json
    perform_enqueued_jobs do
      post recover_account_path, params: { email: @credentials[:email] }, as: :json
      assert_response :accepted
    end
    reset = { token: mailed_token("reset"), password: "replacement-password" }
    post reset_account_path, params: reset, as: :json
    assert_response :no_content
    post reset_account_path, params: reset, as: :json
    assert_response :unprocessable_content
    post reset_account_path, params: @credentials.merge(code: code), as: :json
    assert_response :unprocessable_content
    post login_account_path, params: @credentials, as: :json
    assert_response :unauthorized
    post login_account_path, params: @credentials.merge(password: reset[:password]), as: :json
    assert_response :ok
    assert_equal workspace, response.parsed_body.fetch("workspace")
  ensure
    keys.zip(prior).each { |key, value| ENV[key] = value }
  end

  private
    def mailed_token(kind)
      message = ActionMailer::Base.deliveries.last
      assert_equal [ @credentials[:email].downcase ], message.to
      token = message.body.decoded[%r{https://example.org/##{kind}=(\S+)}, 1]
      assert token
      CGI.unescape(token)
    end
end
