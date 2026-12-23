require "test_helper"

class WorkspaceIsolationTest < ActionDispatch::IntegrationTest
  include Devise::Test::IntegrationHelpers

  setup do
    InstanceSetting.current.update!(mode: "team")
    @owner = create_user("Lead")
    @member = create_user("Artist")
    @studio = team("Studio")
    @lab = team("Lab")
    @editor = @studio.memberships.create!(user: @member, role: "editor")
    @viewer = @lab.memberships.create!(user: @member, role: "viewer")
    @content = { format: "magenta", version: 12, name: "Sample", id: "shared", objects: [], assets: [] }.to_json
    @first = document(@studio)
    @second = document(@lab)
    sign_in @member
  end

  test "libraries, favorites and roles follow the current membership even for identical drawings" do
    patch "#{path(@editor)}/#{@first.id}/organize", headers: headers(@editor),
      params: { operation: "favorite", favorite: true, lock_version: 0 }, as: :json
    assert_response :ok
    [ [ @editor, @first, true ], [ @viewer, @second, false ] ].each do |membership, file, favorite|
      data = library(membership)
      assert_equal [ file.project_id ], data.fetch("projects").pluck("id")
      card = data.fetch("files").sole
      assert_equal [ file.id, membership.role, favorite ], card.values_at("id", "role", "favorite")
      get "#{path(membership)}/#{file.id}", headers: headers(membership)
      assert_response :ok
      assert_equal membership.role, response.parsed_body.fetch("role")
    end
    sign_in @owner
    assert_equal false, library(@studio.memberships.find_by!(user: @owner)).fetch("files").sole.fetch("favorite")
  end

  test "a workspace switch cannot redirect previous file operations into the next team" do
    get "#{path(@viewer)}/library", headers: headers(@editor)
    assert_response :forbidden
    scope = path(@editor)
    [ "", "/preview", "/versions", "/versions/0", "/discussions", "?since=0&delta=1" ].each do |suffix|
      get "#{scope}/#{@second.id}#{suffix}", headers: headers(@editor)
      assert_response :not_found
    end
    patch "#{scope}/#{@second.id}", headers: headers(@editor),
      params: { name: "Changed", content: @content, lock_version: 0 }, as: :json
    assert_response :not_found
    post scope, headers: headers(@editor), params: { name: "Copy", content: @content, project_id: @second.project_id }, as: :json
    assert_response :not_found
    assert_equal [ @first.id ], @studio.server_files.ids
    assert_equal 0, @second.reload.lock_version
    assert_equal 1, @second.versions.count
    get "/server_files/library"
    assert_response :ok
    assert_empty response.parsed_body.fetch("files")
  end

  test "project restriction and direct grant change visibility without affecting the other team" do
    @first.project.update!(restricted: true)
    hidden = library(@editor)
    assert_empty hidden.fetch("files")
    assert_empty hidden.fetch("projects")
    rule = @editor.access_rules.create!(server_file: @first, role: "commenter")
    card = library(@editor).fetch("files").sole
    assert_nil card.fetch("project_id")
    assert_equal "commenter", card.fetch("role")
    post "#{path(@editor)}/#{@first.id}/discussions", headers: headers(@editor),
      params: { anchor: { kind: "canvas", x: 4, y: 7 }, body: "Review" }, as: :json
    assert_response :created
    rule.update!(role: "none")
    assert_empty library(@editor).fetch("files")
    get "#{path(@editor)}/#{@first.id}/discussions", headers: headers(@editor)
    assert_response :not_found
    assert_equal [ @second.id ], library(@viewer).fetch("files").pluck("id")
    assert_empty @second.discussions
  end

  test "instance administration does not grant workspace access" do
    admin = create_user("Admin", role: "admin")
    sign_in admin
    get account_teams_path, as: :json
    assert_response :ok
    assert_empty response.parsed_body
    get account_team_path(@studio), as: :json
    assert_response :not_found
    get "#{path(@editor)}/library"
    assert_response :not_found
  end

  private
    def create_user(name, role: "user")
      User.create!(name: name, email: "#{name.downcase}@example.test", role: role, password: "example-password")
    end

    def team(name)
      workspace = Workspace.create!(name: name, kind: "team")
      workspace.memberships.create!(user: @owner, role: "owner")
      workspace
    end

    def document(workspace)
      project = workspace.projects.create!(name: "Design")
      workspace.server_files.create!(project: project, name: "Sample", content: @content)
    end

    def headers(membership)
      { "X-Magenta-Workspace" => membership.sync_key }
    end

    def path(membership)
      "/teams/#{membership.workspace_id}/server_files"
    end

    def library(membership)
      get "#{path(membership)}/library", headers: headers(membership)
      assert_response :ok
      response.parsed_body
    end
end
