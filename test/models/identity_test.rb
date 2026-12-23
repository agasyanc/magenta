require "test_helper"

class IdentityModelTest < ActiveSupport::TestCase
  test "settings resolve environment over database and defaults" do
    settings = InstanceSetting.current
    assert_equal "closed", settings.registration_policy
    assert settings.guest_access
    assert_not settings.guest_storage
    settings.update!(mode: "team", guest_storage: true)
    assert_equal "invite", settings.registration_policy
    assert settings.guest_storage
    prior = ENV["MAGENTA_GUEST_STORAGE"]
    begin
      ENV["MAGENTA_GUEST_STORAGE"] = "false"
      assert_not settings.guest_storage
      ENV["MAGENTA_GUEST_STORAGE"] = "invalid"
      assert_raises(ArgumentError) { settings.guest_storage }
    ensure
      ENV["MAGENTA_GUEST_STORAGE"] = prior
    end
    assert settings.reload.guest_storage
  end

  test "Devise requires unique normalized credentials for regular accounts" do
    user = User.new(name: "Artist")
    assert_not user.valid?
    assert user.errors[:email].any?
    assert user.errors[:password].any?
    user.update!(email: " Artist@example.org ", password: "example-password")
    assert_equal "artist@example.org", user.email
    assert user.valid_password?("example-password")
    assert_not User.new(name: "Other", email: "ARTIST@example.org", password: "other-password").valid?
    assert_equal "personal", user.personal_workspace.kind
    assert_not user.memberships.build(workspace: user.personal_workspace, role: "viewer").valid?
  end
end
