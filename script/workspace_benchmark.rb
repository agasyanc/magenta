require_relative "storage_benchmark"

module WorkspaceBenchmark
  module_function

  def write
    owner = User.local_owner
    team = Workspace.create!(name: "Studio", kind: "team")
    team.memberships.create!(user: owner, role: "owner")
    [ owner.personal_workspace, team ].each do |space|
      StorageBenchmark.write_series(workspace: space, output: "#{space.kind}.json")
      check(space)
    end
  end

  def check(space)
    resource = space.workspace_resources.sole
    raise unless resource.revision_assets.count == StorageBenchmark::REVISIONS
    raise unless resource.download == StorageBenchmark.image
  end

  def browser(root, env)
    # The working tree may add build entry points before the release commit.
    FileUtils.cp(%w[package.json package-lock.json], root)
    checkouts = { "current" => root }
    %w[alpha.10 alpha.9 alpha.8 alpha.7 alpha.5 alpha.4 alpha.2].each do |tag|
      dir = File.join(root, tag)
      Dir.mkdir(dir)
      tar = File.join(root, "#{tag}.tar")
      system("git", "archive", "-o", tar, "v0.1.0-#{tag}", exception: true)
      system("tar", "-xf", tar, "-C", dir, exception: true)
      checkouts[tag] = dir
    end
    checkouts.each do |stage, dir|
      File.symlink(File.expand_path("node_modules"), File.join(dir, "node_modules"))
      system("npm", "run", "build", chdir: dir, out: $stderr, exception: true)
      database = stage == "current" ? "production.sqlite3" : "legacy.sqlite3"
      settings = {
        **env, "RAILS_ENV" => "development", "MAGENTA_MODE" => "personal",
        "DATABASE_URL" => "sqlite3:#{File.realpath(dir)}/storage/#{database}", "BENCH_ROOT" => File.realpath(dir),
        "CHECK_STAGE" => stage, "CHECK_EXPORT" => File.join(root, "restored.magenta"),
        "CHECK_PNG" => Digest::SHA256.hexdigest(StorageBenchmark.image)
      }
      system(settings, RbConfig.ruby, File.expand_path("../test/browser/portable.rb", __dir__),
        chdir: dir, out: $stderr, exception: true)
    end
  end

  def verify
    raise unless WorkspaceResource.count == 2 && WorkspaceResource.distinct.count(:digest) == 1
    raise unless WorkspaceResource.distinct.count(:blob_id) == 2 && ActiveStorage::Blob.count == 2

    Workspace.find_each do |space|
      check(space)
      file = space.server_files.sole
      StorageBenchmark.verify_series(file: file, input: "#{space.kind}.json")
      # A separate document in the same workspace must reuse the blob too.
      space.server_files.create!(name: "Copy", content: file.snapshots.read)
      raise unless space.workspace_resources.sole.revision_assets.count == StorageBenchmark::REVISIONS + 1
    end
    raise unless ActiveStorage::Blob.count == 2
  end

  def run(root)
    env = StorageBenchmark.environment(root, "image")
    rails = ->(*args) { system(env, "bin/rails", *args, chdir: root, out: File::NULL, exception: true) }
    runner = ->(action) { rails.call("runner", "require #{File.expand_path(__FILE__).inspect}; WorkspaceBenchmark.#{action}") }
    rails.call("db:prepare")
    runner.call("write")
    storage = File.join(root, "storage")
    bytes = Dir.glob("#{storage}/originals/**/*").select { |path| File.file?(path) }.map { |path| File.size(path) }
    raise unless bytes == [ StorageBenchmark::SIZE ] * 2

    secret = env.fetch("SECRET_KEY_BASE")
    archive = File.join(root, "snapshot")
    backup = StorageBenchmark.measure do
      File.open(archive, "wb") { |io| InstallationBackup.new(storage, secret).run("backup", output: io) }
    end
    File.rename(storage, File.join(root, "original"))
    Dir.mkdir(storage)
    restore = StorageBenchmark.measure do
      File.open(archive, "rb") { |io| InstallationBackup.new(storage, secret).run("restore", input: io) }
    end
    runner.call("verify")
    series = %w[personal team].to_h do |kind|
      result = JSON.parse(File.read(File.join(root, "#{kind}.json")))
      times = result.fetch("times")
      updates = times.drop(1).sort
      [ kind, { primary_bytes: result.fetch("sizes"), create_ms: times.first,
        update_median_ms: updates[49], update_p95_ms: updates[94], verified_versions: result.fetch("hashes").size } ]
    end
    puts JSON.generate({ revision: IO.popen(%w[git rev-parse HEAD], &:read).strip + "+working",
      series: series, upload_bytes: bytes.sum, blobs: bytes.size, archive_bytes: File.size(archive),
      backup_ms: backup, restore_ms: restore })
    yield env if block_given?
  end
end

if $PROGRAM_NAME == __FILE__
  require "bundler/setup"
  require "sqlite3"
  require_relative "installation_backup"
  $stdout.sync = true
  Dir.mktmpdir("magenta-workspaces-") do |root|
    tar = File.join(root, "source.tar")
    system("git", "archive", "-o", tar, "HEAD", exception: true)
    system("tar", "-xf", tar, "-C", root, exception: true)
    StorageBenchmark.overlay(root)
    WorkspaceBenchmark.run(root) do |env|
      WorkspaceBenchmark.browser(root, env) if ARGV.include?("--browser")
    end
  end
end
