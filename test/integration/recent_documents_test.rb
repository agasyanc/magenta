require "test_helper"

class RecentDocumentsTest < ActionDispatch::IntegrationTest
  include Devise::Test::IntegrationHelpers

  setup do
    InstanceSetting.current.update!(mode: "team")
    @owner, @user = %w[Lead Artist].map do |name|
      User.create!(name: name, email: "#{name}@example.org", password: "example-password")
    end
    sign_in @user
    @personal = @user.personal_workspace
    @team = Workspace.create!(name: "Studio", kind: "team")
    @member = @team.memberships.create!(user: @user, role: "viewer")
    @project = @team.projects.create!(name: "Private")
    data = File.read(Rails.root.join("examples/bloom.magenta"))
    @file = @team.server_files.create!(name: "Poster", project: @project, content: data)
    @local = @personal.server_files.create!(name: "Solo", content: data)
    @path = "/teams/#{@team.id}/server_files/#{@file.id}"
    @headers = key(@member)
  end

  test "only explicit opens affect account order and never touch files" do
    before = @file.attributes
    get "#{@path}/preview", headers: @headers
    assert_response :ok
    get @path, headers: @headers
    assert_response :ok
    assert_empty recent
    post "#{@path}/recent", headers: @headers
    assert_response :no_content
    post "/server_files/#{@local.id}/recent", headers: key(@personal)
    assert_equal %w[Solo Poster], recent.pluck("name")
    post "#{@path}/recent", headers: @headers
    assert_equal %w[Poster Solo], recent.pluck("name")
    assert_equal "Private", recent.first["project"]
    assert_equal "Studio", recent.first.dig("team", "name")
    assert_equal before, @file.reload.attributes
    assert_equal 1, @file.versions.count
    delete "#{@path}/recent", headers: @headers
    assert_response :no_content
    assert_equal [ "Solo" ], recent.pluck("name")
    assert @file.reload
    @local.destroy!
    assert_empty recent
  end

  test "filter trash, restrictions, membership loss and private project names" do
    post "#{@path}/recent", headers: @headers
    @file.update_columns(trashed_at: Time.current)
    assert_empty recent
    @file.update_columns(trashed_at: nil)
    @project.update!(restricted: true)
    assert_empty recent
    post "#{@path}/recent", headers: @headers
    assert_response :not_found
    grant = @member.access_rules.create!(server_file: @file, role: "viewer")
    assert_nil recent.sole.fetch("project")
    paths = [ @path, "#{@path}/preview", "#{@path}/versions/0" ]
    paths.each do |path|
      get path, headers: @headers
      assert_response :ok
    end
    grant.destroy!
    assert_empty recent
    paths.each do |path|
      get path, headers: @headers
      assert_response :not_found
    end
    @member.destroy!
    assert_empty recent
    assert_empty RecentDocument.all
    get @path, headers: @headers
    assert_response :not_found
  end

  test "history is private and stale cookies or guest workspaces cannot write it" do
    post "#{@path}/recent", headers: @headers
    sign_in @owner
    assert_empty recent(@owner.personal_workspace)
    get "/server_files/recent", headers: key(@personal)
    assert_response :forbidden
    post "#{@path}/recent", headers: @headers
    assert_response :not_found
    sign_out @owner
    get "/server_files/recent"
    assert_response :forbidden
    post "/guest/server_files/#{@local.id}/recent", headers: key(@personal)
    assert_response :forbidden
    assert_equal 1, RecentDocument.count
  end

  test "the account limit keeps the latest opens across workspaces" do
    post "#{@path}/recent", headers: @headers
    member = @user.memberships.find_by!(workspace: @personal)
    RecentDocument::LIMIT.times do |index|
      file = @personal.server_files.create!(name: "Entry #{index}", content: @local.content)
      RecentDocument.record!(member, file)
    end
    assert_equal RecentDocument::LIMIT, RecentDocument.count
    assert_equal "Entry 49", recent.first["name"]
    assert_not_includes recent.pluck("name"), "Poster"
  end

  private
    def key(scope)
      { "X-Magenta-Workspace" => scope.sync_key }
    end

    def recent(space = @personal)
      get "/server_files/recent", headers: key(space)
      assert_response :ok
      response.parsed_body
    end
end
