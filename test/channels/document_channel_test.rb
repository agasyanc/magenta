require "test_helper"

class DocumentChannelTest < ActionCable::Channel::TestCase
  setup do
    InstanceSetting.current.update!(mode: "team")
    @user = User.create!(name: "Mira", email: "mira@example.test", password: "example-password")
    @team = Workspace.create!(name: "Studio", kind: "team")
    @member = @team.memberships.create!(user: @user, role: "viewer")
    content = { format: "magenta", version: 12, id: "demo", name: "Review", objects: [], assets: [] }
    @file = @team.server_files.create!(name: "Review", content: content.to_json)
    @stream = "document:#{@file.id}"
    @login = @user.login_sessions.create!(fingerprint: "test", device: "Browser", last_active_at: Time.current)
    stub_connection current_user: @user, browser_session: @login.fingerprint
  end

  test "presence is file scoped, authenticated, bounded and ordered" do
    subscribe file: @file.id, team: @team.id
    assert subscription.confirmed?
    assert_has_stream @stream
    assert_has_stream "permissions:#{@team.id}"
    payload = { sequence: 2, hello: true, name: "Fake", user: 928, cursor: [ 20, -7.5 ], selection: [ [ "box", "p1" ] ] }
    assert_broadcasts @stream, 1 do
      perform :presence, payload
      perform :presence, payload.merge(sequence: 1)
      perform :presence, payload.merge(sequence: 3, cursor: [ "bad", nil ])
      perform :presence, payload.merge(sequence: 4, selection: [ [ "x" ] ] * 101)
    end
    state = JSON.parse(broadcasts(@stream).last)
    assert_equal @user.name, state["name"]
    assert_equal @user.id, state["user"]
    assert_equal payload[:selection], state["selection"]
    assert_equal payload[:cursor], state["cursor"]
    assert_broadcast_on @stream, type: "leave", peer: state["peer"] do
      unsubscribe
    end
  end

  test "periodic access check removes a revoked login if the disconnect broadcast was missed" do
    subscribe file: @file.id, team: @team.id
    assert subscription.confirmed?
    @login.destroy!
    subscription.send(:verify_access)
    assert_no_streams
    assert_equal "revoked", transmissions.last["type"]
  end

  test "only editors can share gesture previews" do
    subscribe file: @file.id, team: @team.id
    preview = [ "M1 0L2 4Z" ]
    perform :presence, sequence: 1, selection: [], paths: preview
    assert_empty JSON.parse(broadcasts(@stream).last)["paths"]
    @member.update!(role: "editor")
    subscription.send(:verify_access)
    perform :presence, sequence: 2, selection: [], paths: preview
    assert_equal preview, JSON.parse(broadcasts(@stream).last)["paths"]
    assert_no_broadcasts @stream do
      perform :presence, sequence: 3, selection: [], paths: [ "<svg>" ]
      perform :presence, sequence: 4, selection: [], paths: [ "M" * 12_001 ]
    end
  end

  test "rejects other workspaces and restricted files" do
    subscribe file: @file.id
    assert subscription.rejected?
    @file.update_columns(restricted: true)
    subscribe file: @file.id, team: @team.id
    assert subscription.rejected?
    @member.access_rules.create!(server_file: @file, role: "commenter")
    subscribe file: @file.id, team: @team.id
    assert subscription.confirmed?
    @file.update_columns(trashed_at: Time.current)
    subscribe file: @file.id, team: @team.id
    assert subscription.rejected?
  end

  test "access loss stops both reception and publication" do
    subscribe file: @file.id, team: @team.id
    @member.destroy!
    subscription.send(:verify_access)
    assert_no_streams
    assert_equal "revoked", transmissions.last["type"]
    assert_no_broadcasts @stream do
      perform :presence, sequence: 1, selection: [], cursor: nil
    end
  end
end
