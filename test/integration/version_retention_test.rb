require "test_helper"

class VersionRetentionTest < ActionDispatch::IntegrationTest
  include Devise::Test::IntegrationHelpers
  include ActiveSupport::Testing::TimeHelpers

  setup do
    travel_to Time.utc(2027, 3, 10, 12, 30)
    InstanceSetting.current.update!(mode: "team")
    @password = "owner-password"
    @owner = User.create!(name: "Owner", email: "owner@example.test", password: @password, role: "owner")
    @space = @owner.personal_workspace
    @path = "/admin/storage/retention"
    @policy = VersionRetention.current
    @fields = @policy.slice(*VersionRetention::FIELDS).symbolize_keys
    sign_in @owner
  end

  test "disabled by default, pruning keeps named, recent, hourly, daily and weekly versions, heads and trash" do
    hours = [ 60.days, 60.days - 1.hour, 40.days, 20.days, 20.days - 1.hour, 10.days,
      3.days, 3.days - 5.minutes, 2.days, 2.days - 1.minute, 5.hours, 5.hours - 1.minute, 1.hour ]
    file = series(hours)
    file.versions.find_by!(number: 6).update!(label: "Milestone")
    trash = series(hours)
    trash.update_columns(trashed_at: Time.current)
    old = series([ 80.days, 80.days - 1.hour ])
    before = file.attributes
    PruneVersionsJob.perform_now
    assert_nil @policy.reload.last_run
    plan = preview
    assert_equal 4, plan["versions"]
    assert_equal 2, plan["documents"]
    assert_equal file.versions.where(number: [ 0, 3, 8 ]).sum("octet_length(content)") + old.versions.first.content.bytesize, plan["scene_bytes"]
    assert_equal hours.size, file.versions.count
    commit("clean", plan)
    assert_response :ok
    assert_equal [ 1, 2, 4, 5, 6, 7, 9, 10, 11, 12 ], file.versions.order(:number).pluck(:number)
    assert_equal before, file.reload.attributes
    assert_equal hours.size, trash.versions.count
    assert_equal 1, old.versions.sole.number
    assert_equal 4, @policy.reload.last_run["versions"]
    assert_equal "Cleaned version history", AdminEvent.last.operation
  end

  test "stale or expired previews never delete versions" do
    file = series([ 3.days, 3.days - 1.minute, 1.hour ])
    plan = preview
    assert_equal 1, plan["versions"]
    file.versions.first.update!(label: "Protected")
    commit("clean", plan)
    assert_response :conflict
    file.versions.first.update!(label: nil)
    travel 16.minutes
    commit("clean", plan)
    assert_response :conflict
    assert_equal 3, file.versions.count
  end

  test "owner password, valid windows, current settings and preview are required" do
    post "#{@path}/preview", params: { policy: @fields.merge(hourly_days: 1), lock_version: 0 }, as: :json
    assert_response :unprocessable_content
    @fields[:enabled] = true
    plan = preview
    commit("save", plan, "bad")
    assert_response :unprocessable_content
    commit("save", plan.merge("token" => "invalid"))
    assert_response :conflict
    sign_in User.create!(name: "Admin", email: "admin@example.test", password: @password, role: "admin")
    commit("save", plan)
    assert_response :forbidden
    post "#{@path}/preview", params: {}, as: :json
    assert_response :forbidden
    assert_not @policy.reload.enabled
  end

  test "automatic cleanup runs at most daily and skips active migrations" do
    file = series([ 3.days, 3.days - 1.minute, 1.hour ])
    @fields[:enabled] = true
    commit("save", preview)
    assert_response :ok
    assert @policy.reload.enabled
    run = ResourceMigrationRun.start!("check")
    PruneVersionsJob.perform_now
    assert_equal 3, file.versions.count
    run.update!(status: "completed")
    PruneVersionsJob.perform_now
    assert_equal 2, file.versions.count
    assert_equal "automatic", @policy.reload.last_run["source"]
    other = series([ 3.days, 3.days - 1.minute, 1.hour ])
    PruneVersionsJob.perform_now
    assert_equal 3, other.versions.count
    travel 25.hours
    PruneVersionsJob.perform_now
    assert_equal 2, other.versions.count
  end

  test "only originals losing every binding are counted once and released after the grace period" do
    series([ 3.days, 3.days - 1.minute, 1.hour ], images: { 0 => %w[AQID AQID BAUG BwgJ CgsM] })
    series([ 1.hour ], images: { 0 => %w[BAUG] })
    trash = series([ 1.hour ], images: { 0 => %w[BwgJ] })
    trash.update_columns(trashed_at: Time.current)
    named = series([ 3.days, 3.days - 1.minute, 1.hour ], images: { 0 => %w[CgsM] })
    named.versions.first.update!(label: "Keep")
    plan = preview
    assert_equal 1, plan["originals"]
    assert_equal 3, plan["original_bytes"]
    commit("clean", plan)
    assert_response :ok
    resource = @space.workspace_resources.where.not(unreferenced_at: nil).sole
    assert_equal Base64.strict_decode64("AQID"), resource.download
    travel 23.hours
    PruneVersionsJob.perform_now
    assert_equal 4, @space.workspace_resources.count
    travel 2.hours
    PruneVersionsJob.perform_now
    assert_not WorkspaceResource.exists?(resource.id)
    assert_equal 3, @space.workspace_resources.count
    trash.update_columns(trashed_at: nil)
    assert_equal "BwgJ", JSON.parse(trash.reload.snapshots.read).dig("assets", 0, "data")
    assert_equal "CgsM", JSON.parse(named.snapshots.read_version(named.versions.first)).dig("assets", 0, "data")
  end

  test "a new reference invalidates a preview and reuse during the grace period cancels release" do
    series([ 3.days, 3.days - 1.minute, 1.hour ], images: { 0 => %w[AQID BAUG] })
    plan = preview
    series([ 1.hour ], images: { 0 => %w[AQID] })
    commit("clean", plan)
    assert_response :conflict
    commit("clean", preview)
    assert_response :ok
    resource = @space.workspace_resources.where.not(unreferenced_at: nil).sole
    series([ 1.hour ], images: { 0 => %w[BAUG] })
    assert_nil resource.reload.unreferenced_at
    travel 25.hours
    PruneVersionsJob.perform_now
    assert_equal Base64.strict_decode64("BAUG"), resource.reload.download
  end

  private
    def series(ages, images: {})
      file = @space.server_files.build
      ages.each_with_index do |age, index|
        assets = images.fetch(index, []).each_with_index.map { |value, i| { id: "asset-#{i}", data: value } }
        content = { format: "magenta", version: 12, id: "art", name: "Плакат #{index}", objects: [], assets: assets }.to_json
        file.update!(name: "Poster", content: content)
        ServerFileVersion.where(server_file_id: file.id, number: index).update_all(created_at: Time.current - age)
      end
      file
    end

    def preview
      post "#{@path}/preview", params: { policy: @fields, lock_version: @policy.lock_version }, as: :json
      assert_response :ok
      response.parsed_body
    end

    def commit(operation, plan, password = @password)
      post @path, params: { operation: operation, policy: @fields, token: plan["token"], password: password,
        lock_version: @policy.lock_version }, as: :json
    end
end
