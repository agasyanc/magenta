require "test_helper"

class InstanceSetupTest < ActionDispatch::IntegrationTest
  include ActiveJob::TestHelper

  setup do
    @settings = InstanceSetting.current
    @data = { name: "Artist", email: "Artist@example.test", password: "example-password",
      mode: "team", registration: "approval", guest_access: true, guest_storage: true }
    @env = %w[SMTP_ADDRESS MAGENTA_PUBLIC_URL MAGENTA_MAIL_FROM MAGENTA_MODE MAGENTA_REGISTRATION
      MAGENTA_GUEST_ACCESS MAGENTA_GUEST_STORAGE].index_with { |key| ENV.delete(key) }
  end

  teardown { ENV.update(@env) }

  test "only the latest unexpired code unlocks setup and it cannot be replayed" do
    @settings.update!(guest_access: false)
    old = InstanceSetup.issue!
    token = InstanceSetup.issue!
    get root_path
    assert_redirected_to setup_path
    follow_redirect!
    assert_select "#setup"
    assert_includes response.headers["Cache-Control"], "no-store"
    post register_account_path, params: @data, as: :json
    assert_response :forbidden
    post "/setup/unlock", params: { token: old }, as: :json
    assert_response :forbidden
    post setup_path, params: @data.merge(token: old), as: :json
    assert_response :forbidden
    travel 31.minutes do
      post setup_path, params: @data.merge(token: token), as: :json
      assert_response :forbidden
    end
    assert_empty User.all
    post setup_path, params: @data.merge(token: token, role: "user", local_profile: true), as: :json
    assert_response :ok
    assert_equal 5, response.parsed_body.fetch("codes").uniq.size
    owner = User.sole
    assert_equal "owner", owner.role
    assert_not owner.local_profile?
    assert_equal 5, owner.recovery_codes.count
    assert_equal "personal", owner.personal_workspace.kind
    assert_nil @settings.reload.setup_digest
    assert @settings.guest_storage
    get account_path
    assert_equal owner.id, response.parsed_body.dig("user", "id")
    post setup_path, params: @data.merge(token: token), as: :json
    assert_response :not_found
    assert_raises(InstanceSetup::Closed) { InstanceSetup.issue! }
    post logout_account_path, as: :json
    post register_account_path, params: @data.merge(email: "new@example.test"), as: :json
    assert User.find_by!(email: "new@example.test").pending_approval?
  end

  test "invalid settings and credentials roll back together and allow retry" do
    token = InstanceSetup.issue!
    post setup_path, params: @data.merge(token: token, guest_storage: "yes"), as: :json
    assert_response :bad_request
    post setup_path, params: @data.merge(token: token, password: "short"), as: :json
    assert_response :unprocessable_content
    assert_equal "personal", @settings.reload.mode
    assert_empty User.all
    post setup_path, params: @data.merge(token: token, mode: "personal", guest_access: false), as: :json
    assert_response :ok
    assert_equal "closed", @settings.reload.registration
    assert_not @settings.guest_storage
    post logout_account_path, as: :json
    get root_path
    assert_response :forbidden
    post login_account_path, params: @data.slice(:email, :password), as: :json
    assert_response :ok
    assert_equal "owner", response.parsed_body.dig("user", "role")
  end

  test "environment overrides stay read only and verification precedes login" do
    ENV.update("MAGENTA_MODE" => "team", "MAGENTA_REGISTRATION" => "invite", "MAGENTA_GUEST_ACCESS" => "false",
      "SMTP_ADDRESS" => "smtp.example.test", "MAGENTA_PUBLIC_URL" => "https://example.test", "MAGENTA_MAIL_FROM" => "mail@example.test")
    token = InstanceSetup.issue!
    post "/setup/unlock", params: { token: token }, as: :json
    assert_equal %w[mode registration guest_access], response.parsed_body["managed"]
    assert_enqueued_jobs 1, only: ActionMailer::MailDeliveryJob do
      post setup_path, params: @data.merge(token: token, mode: "personal"), as: :json
      assert_response :ok
    end
    assert response.parsed_body["verify"]
    assert_nil @settings.reload[:mode]
    assert_equal "invite", @settings.registration_policy
    assert_not @settings.guest_access
    get account_path
    assert_nil response.parsed_body["user"]
  end

  test "existing local profile and workspace survive setup attempts" do
    owner = User.local_owner
    workspace = owner.personal_workspace
    assert_raises(InstanceSetup::Closed) { InstanceSetup.issue! }
    get setup_path
    assert_response :not_found
    assert_equal workspace, User.sole.personal_workspace
    assert User.sole.local_profile?
    assert_nil @settings.reload.setup_digest
  end
end
