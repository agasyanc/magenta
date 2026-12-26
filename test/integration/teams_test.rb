require "test_helper"

class TeamsTest < ActionDispatch::IntegrationTest
  include Devise::Test::IntegrationHelpers
  include ActionCable::TestHelper

  setup do
    @settings = InstanceSetting.current
    @settings.update!(mode: "team")
    @owner = User.create!(name: "Lead", email: "lead@example.org", password: "example-password", role: "owner")
    @artist = User.create!(name: "Artist", email: "artist@example.org", password: "example-password")
    sign_in @owner
    post account_teams_path, params: { name: "Studio" }, as: :json
    assert_response :created
    @team = Workspace.find(response.parsed_body.fetch("id"))
    @owner_key = response.parsed_body.fetch("key")
    @project = @team.projects.create!(name: "Client")
    @content = { format: "magenta", version: 12, name: "Draft", id: "abc", objects: [], assets: [] }.to_json
    @file = @team.server_files.create!(name: "Draft", content: @content, project: @project)
    @base = "/teams/#{@team.id}/server_files"
  end

  test "invite is bound, revocable and single use, membership loss revokes file and queue access" do
    token = invite("editor")
    delete revoke_account_team_path(@team), params: { invitation_id: Invitation.last.id }, as: :json
    assert_response :no_content
    valid = invite("editor")
    switch(@artist)
    join(token, :not_found)
    join(valid)
    assert_not_equal @owner_key, @key
    join(valid, :not_found)
    get @base, headers: { "X-Magenta-Workspace" => @owner_key }
    assert_response :forbidden
    get @base, headers: headers
    assert_equal [ @file.id ], response.parsed_body.pluck("id")
    post @base, headers: headers, params: { name: "Extra", content: @content }, as: :json
    assert_response :created
    post invite_account_team_path(@team), params: { role: "admin" }, as: :json
    assert_response :forbidden
    switch(@owner)
    delete remove_member_account_team_path(@team), params: { membership_id: @team.memberships.find_by(user: @artist).id }, as: :json
    assert_response :no_content
    switch(@artist)
    get @base, headers: headers
    assert_response :not_found
  end

  test "scoped invitation allows just one document, not project metadata or siblings" do
    sibling = @team.server_files.create!(name: "Secret", content: @content, project: @project)
    token = invite("viewer", kind: "file", resource_id: @file.id)
    switch(@artist)
    join(token)
    get "#{@base}/library", headers: headers
    assert_response :ok
    assert_empty response.parsed_body["projects"]
    row = response.parsed_body["files"].sole
    assert_equal @file.id, row["id"]
    assert_nil row["project_id"]
    assert_equal "viewer", row["role"]
    [ "", "/preview", "/versions", "/versions/0" ].each do |suffix|
      get "#{@base}/#{sibling.id}#{suffix}", headers: headers
      assert_response :not_found
    end
    get "#{@base}/#{@file.id}/versions", headers: headers
    assert_response :ok
    patch "#{@base}/#{@file.id}/versions/0", headers: headers, params: { label: "No" }, as: :json
    assert_response :forbidden
    patch "#{@base}/#{@file.id}/organize", headers: headers, params: { operation: "trash", lock_version: 0 }, as: :json
    assert_response :forbidden
    post @base, headers: headers, params: { name: "New", content: @content }, as: :json
    assert_response :forbidden
    patch "#{@base}/#{@file.id}/organize", headers: headers, params: { operation: "favorite", favorite: true, lock_version: 0 }, as: :json
    assert_response :ok
    assert response.parsed_body["favorite"]
    assert_not @file.reload.favorite?
  end

  test "workspace restrictions, project grants, document overrides and version checks" do
    member = @team.memberships.create!(user: @artist, role: "editor")
    @key = member.sync_key
    project = { kind: "project", resource_id: @project.id }
    file = { kind: "file", resource_id: @file.id }
    patch permissions_account_team_path(@team), params: project.merge(restricted: true), as: :json
    assert_response :no_content
    switch(@artist)
    get "#{@base}/library", headers: headers
    assert_empty response.parsed_body["files"]
    assert_empty response.parsed_body["projects"]
    post @base, headers: headers, params: { name: "No", content: @content, project_id: @project.id }, as: :json
    assert_response :not_found
    switch(@owner)
    rule(project, member, "commenter")
    switch(@artist)
    write_file(:forbidden)
    post "#{@base}/#{@file.id}/versions/0/restore", headers: headers, params: { lock_version: 0 }, as: :json
    assert_response :forbidden
    switch(@owner)
    rule(file, member, "editor")
    switch(@artist)
    write_file(:ok)
    switch(@owner)
    rule(file, member, "none")
    switch(@artist)
    get "#{@base}/#{@file.id}", headers: headers
    assert_response :not_found
    switch(@owner)
    rule(file, member, "inherit")
    switch(@artist)
    get "#{@base}/#{@file.id}", headers: headers
    assert_equal "commenter", response.parsed_body["role"]
  end

  test "team invitations support registration and do not appear in instance invitations" do
    token = invite("viewer", email: "new@example.org")
    get account_invitations_path
    assert_empty response.parsed_body
    switch(@artist)
    join(token, :not_found)
    sign_out :user
    post register_account_path, params: { name: "New", email: "new@example.org", password: "example-password", invitation: token }, as: :json
    assert_response :ok
    assert_equal "viewer", response.parsed_body["teams"].sole["role"]
  end

  test "owner is protected and team creation respects instance settings" do
    member = @team.memberships.create!(user: @artist, role: "admin")
    @settings.update!(team_creation: "admins")
    switch(@artist)
    post account_teams_path, params: { name: "Other" }, as: :json
    assert_response :forbidden
    patch member_role_account_team_path(@team), params: { membership_id: member.id, role: "owner" }, as: :json
    assert_response :forbidden
    delete remove_member_account_team_path(@team), params: { membership_id: @team.memberships.find_by(user: @owner).id }, as: :json
    assert_response :forbidden
    switch(@owner)
    post transfer_account_team_path(@team), params: { membership_id: member.id, password: "example-password" }, as: :json
    assert_response :no_content
    assert_equal "owner", member.reload.role
    assert_equal "admin", @team.memberships.find_by(user: @owner).role
  end

  test "project-only editor creates and edits in that project but cannot expose it by moving or deleting" do
    token = invite("editor", kind: "project", resource_id: @project.id)
    switch(@artist)
    join(token)
    get "#{@base}/library", headers: headers
    assert_equal "editor", response.parsed_body["projects"].sole["role"]
    assert_equal "editor", response.parsed_body["files"].sole["role"]
    post @base, params: { name: "Inside", content: @content, project_id: @project.id }, headers: headers, as: :json
    assert_response :created
    post @base, params: { name: "Outside", content: @content }, headers: headers, as: :json
    assert_response :forbidden
    patch "#{@base}/#{@file.id}/organize", params: { operation: "move", project_id: nil, lock_version: 0 }, headers: headers, as: :json
    assert_response :forbidden
    delete "#{@base}/projects/#{@project.id}", headers: headers
    assert_response :forbidden
    assert_equal @project.id, @file.reload.project_id
  end

  test "revoked access removes overrides and favorites, old offline requests cannot follow a new membership" do
    membership = @team.memberships.create!(user: @artist, role: "editor")
    membership.access_rules.create!(project: @project, role: "viewer")
    membership.team_favorites.create!(server_file: @file)
    @key = membership.sync_key
    delete remove_member_account_team_path(@team), params: { membership_id: membership.id }, as: :json
    assert_response :no_content
    assert_empty AccessRule.where(membership_id: membership.id)
    assert_empty TeamFavorite.where(membership_id: membership.id)
    fresh = @team.memberships.create!(user: @artist, role: "editor")
    assert_not_equal fresh.sync_key, @key
    switch(@artist)
    write_file(:forbidden)
    @key = fresh.sync_key
    write_file(:ok)
  end

  test "ordinary team managers cannot bypass instance registration by inviting someone" do
    @settings.update!(registration: "invite")
    @team.memberships.create!(user: @artist, role: "admin")
    switch(@artist)
    token = invite("viewer", email: "outside@example.org")
    sign_out :user
    post register_account_path, params: { invitation: token, name: "Outside", email: "outside@example.org", password: "example-password" }, as: :json
    assert_response :unprocessable_content
    assert_not User.exists?(email: "outside@example.org")
    assert_equal 1, Invitation.available.count
  end

  test "administrators can invite but cannot see restricted documents or permanently delete" do
    member = @team.memberships.create!(user: @artist, role: "admin")
    @key = member.sync_key
    patch permissions_account_team_path(@team), params: { kind: "file", resource_id: @file.id, restricted: true }, as: :json
    assert_response :no_content
    switch(@artist)
    get "#{@base}/library", headers: headers
    assert_empty response.parsed_body["files"]
    post invite_account_team_path(@team), params: { kind: "file", resource_id: @file.id, role: "viewer" }, as: :json
    assert_response :forbidden
    delete "#{@base}/#{@file.id}", headers: headers
    assert_response :forbidden
    switch(@owner)
    patch member_role_account_team_path(@team), params: { membership_id: member.id, role: "viewer" }, as: :json
    assert_response :no_content
    assert_equal "viewer", member.reload.role
  end

  test "only empty workspaces can be deleted and only by the authenticated owner" do
    delete account_team_path(@team), params: { password: "example-password" }, as: :json
    assert_response :forbidden
    post account_teams_path, params: { name: "Unused" }, as: :json
    id = response.parsed_body.fetch("id")
    delete account_team_path(id), params: { password: "incorrect" }, as: :json
    assert_response :forbidden
    delete account_team_path(id), params: { password: "example-password" }, as: :json
    assert_response :no_content
    assert_not Workspace.exists?(id)
  end

  test "legacy clients receive a versioned file when pages are introduced" do
    @key = @owner_key
    url = "#{@base}/#{@file.id}"
    pages = [ { id: "page-1", name: "Cover" } ]
    patch url, params: { lock_version: 0, delta: { version: 13, pages: { put: pages } } }, headers: headers, as: :json
    assert_response :ok

    get url, params: { since: 0, delta: 1 }, headers: headers
    assert_response :ok
    assert_equal 13, JSON.parse(response.parsed_body.fetch("content")).fetch("version")
    assert_not response.parsed_body.key?("delta")

    get url, params: { since: 0, delta: 1, pages: 1 }, headers: headers
    assert_response :ok
    assert_equal pages.as_json, response.parsed_body.dig("delta", "pages", "put")
    assert_not response.parsed_body.key?("content")
  end

  test "team deltas transfer changed objects and reuse assets across missed revisions" do
    @key = @owner_key
    url = "#{@base}/#{@file.id}"
    asset = { id: "asset", data: "AAAA" * 4096 }
    image = { id: "photo", type: "image", assetId: "asset", center: { x: 10, y: 20 } }
    shape = { id: "outline", type: "vector", fill: true }
    initial = { objects: { put: [ image, shape ] }, assets: { put: [ asset ] } }
    patch url, params: { lock_version: 0, delta: initial }, headers: headers, as: :json
    assert_response :ok
    assert_equal 1, response.parsed_body["lock_version"]
    assert_not response.parsed_body.key?("content")

    moved = image.merge(center: { x: 42, y: 20 })
    patch url, params: { lock_version: 1, delta: { objects: { put: [ moved ] } } }, headers: headers, as: :json
    assert_response :ok
    patch url, params: { lock_version: 2, delta: { timeline: { duration: 10 } } }, headers: headers, as: :json
    assert_response :ok
    get url, params: { since: 1, delta: 1 }, headers: headers
    assert_response :ok
    assert_equal 1, response.parsed_body["from_version"]
    assert_equal 3, response.parsed_body["lock_version"]
    assert_equal({ objects: { put: [ moved ] }, timeline: { duration: 10 } }.deep_stringify_keys, response.parsed_body["delta"])
    assert_not response.parsed_body.key?("content")
    assert_operator response.body.bytesize, :<, 1024
    get url, params: { since: 3, delta: 1 }, headers: headers
    assert_not response.parsed_body.key?("content")
    assert_not response.parsed_body.key?("delta")

    patch url, params: { lock_version: 1, delta: initial }, headers: headers, as: :json
    assert_response :conflict
    assert_equal 4, @file.versions.count
    get url, headers: headers
    assert_equal [ asset.stringify_keys ], JSON.parse(response.parsed_body["content"])["assets"]
    @file.versions.where(number: 1).delete_all
    get url, params: { since: 1, delta: 1 }, headers: headers
    assert_equal @file.reload.snapshots.read, response.parsed_body["content"]
  end

  test "invalid or unauthorized deltas cannot alter file history" do
    url = "#{@base}/#{@file.id}"
    @key = @owner_key
    shape = { id: "box", type: "vector" }
    invalid = [
      { objects: { put: [ shape, shape ] } }, { objects: { order: [ "missing" ] } },
      { objects: { remove: [ "missing" ] } }, { objects: { put: [ shape.merge(parentId: "missing") ] } },
      { objects: { put: [ { id: "photo", type: "image", assetId: "unknown" } ] } },
      { workspace_id: 23 }, { assets: { put: [ nil ] } }
    ]
    assert_no_difference "ServerFileVersion.count" do
      invalid.each do |delta|
        patch url, params: { lock_version: 0, delta: delta }, headers: headers, as: :json
        assert_response :unprocessable_content
      end
      @key = @team.memberships.create!(user: @artist, role: "commenter").sync_key
      switch(@artist)
      patch url, params: { lock_version: 0, delta: { objects: { put: [ shape ] } } }, headers: headers, as: :json
      assert_response :forbidden
    end
    assert_equal @content, @file.reload.content
  end

  test "team edits announce committed revisions, preserve stale writes and support conditional reads" do
    @key = @owner_key
    path = "#{@base}/#{@file.id}"
    stream = "document:#{@file.id}"
    get path, params: { since: 0 }, headers: headers
    assert_response :ok
    assert_not response.parsed_body.key?("content")
    assert_equal "owner", response.parsed_body["role"]
    assert_broadcast_on stream, type: "revision", revision: 1 do
      write_file(:ok)
    end
    assert_no_broadcasts stream do
      write_file(:conflict)
    end
    get path, params: { since: 0 }, headers: headers
    assert_equal 1, response.parsed_body["lock_version"]
    assert_equal @content, response.parsed_body["content"]
    assert_equal 2, @file.versions.count
  end

  test "commenter can discuss without writing a version, viewer can only read" do
    member = @team.memberships.create!(user: @artist, role: "viewer")
    grant = member.access_rules.create!(project: @project, role: "commenter")
    switch(@artist)
    @key = member.sync_key
    path = "#{@base}/#{@file.id}/discussions"
    anchor = { kind: "frame", x: 10, y: 30, target: "test", a: 2, b: 1, u: 0.1, v: 0.3 }
    assert_no_difference "ServerFileVersion.count" do
      assert_broadcast_on "document:#{@file.id}", type: "comments" do
        post path, headers: headers, params: { anchor: anchor, body: "  Feedback ", user_id: @owner.id }, as: :json
      end
      assert_response :created
      thread = response.parsed_body
      assert_equal anchor.stringify_keys, thread["anchor"]
      assert_equal "Artist", thread["comments"].first["author"]
      assert_equal "Feedback", thread["comments"].first["body"]
      url = "#{path}/#{thread["id"]}"
      post "#{url}/reply", headers: headers, params: { body: "More" }, as: :json
      assert_response :created
      assert_equal 2, response.parsed_body["comments"].size
      patch url, headers: headers, params: { resolved: true }, as: :json
      assert_response :ok
      post "#{url}/reply", headers: headers, params: { body: "Late" }, as: :json
      assert_response :forbidden
      patch url, headers: headers, params: { resolved: false }, as: :json
      assert_response :ok
      write_file(:forbidden)
      grant.destroy!
      get path, headers: headers
      assert_response :ok
      assert_equal false, response.parsed_body["writable"]
      post path, headers: headers, params: { anchor: anchor, body: "Hello" }, as: :json
      assert_response :forbidden
      patch url, headers: headers, params: { resolved: true }, as: :json
      assert_response :forbidden
      post "#{url}/reply", headers: headers, params: { body: "More" }, as: :json
      assert_response :forbidden
    end
    @file.update!(restricted: true)
    get path, headers: headers
    assert_response :not_found
  end

  test "discussions are file scoped, validate input and follow trash lifecycle" do
    @key = @owner_key
    path = "#{@base}/#{@file.id}/discussions"
    anchor = { kind: "canvas", x: 10, y: -3 }
    post path, headers: headers, params: { anchor: anchor, body: " " }, as: :json
    assert_response :unprocessable_content
    post path, headers: headers, params: { anchor: anchor.merge(kind: "object"), body: "Hello" }, as: :json
    assert_response :unprocessable_content
    assert_empty @file.discussions
    post path, headers: headers, params: { anchor: anchor, body: "Hello" }, as: :json
    assert_response :created
    id = response.parsed_body["id"]
    other = @team.server_files.create!(content: @content, name: "Other")
    post "#{@base}/#{other.id}/discussions/#{id}/reply", headers: headers, params: { body: "Wrong" }, as: :json
    assert_response :not_found
    @file.update!(trashed_at: Time.current)
    get path, headers: headers
    assert_response :not_found
    @file.update!(trashed_at: nil)
    get path, headers: headers
    assert_equal [ id ], response.parsed_body["threads"].pluck("id")
    @file.destroy!
    assert_empty Comment.where(discussion_id: id)
    assert_not Discussion.exists?(id)
  end

  private
    def headers
      { "X-Magenta-Workspace" => @key }
    end

    def switch(user)
      sign_out :user
      sign_in user
    end

    def write_file(status)
      patch "#{@base}/#{@file.id}", headers: headers, params: { name: "Updated", content: @content, lock_version: 0 }, as: :json
      assert_response status
    end

    def rule(resource, member, role)
      patch permissions_account_team_path(@team), params: resource.merge(membership_id: member.id, role: role), as: :json
      assert_response :no_content
    end

    def invite(role, **options)
      post invite_account_team_path(@team), params: { email: @artist.email, role: role, **options }, as: :json
      assert_response :created
      response.parsed_body.fetch("token")
    end

    def join(token, status = :ok)
      post accept_account_teams_path, params: { token: token }, as: :json
      assert_response status
      @key = response.parsed_body.fetch("key") if status == :ok
    end
end
