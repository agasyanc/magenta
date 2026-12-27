#!/usr/bin/env ruby
# Run from the checkout root without booting the host application's database.
require "fileutils"
require "open3"
require "tmpdir"

legacy = ARGV.include?("--alpha1")
from_seven = ARGV.include?("--alpha7")
from_six = from_seven || ARGV.include?("--alpha6")
from_five = from_six || ARGV.include?("--alpha5")
from_four = from_five || ARGV.include?("--alpha4")
tag = "v0.1.0-" + (from_seven ? "alpha.7" : from_six ? "alpha.6" : from_five ? "alpha.5" : from_four ? "alpha.4" : legacy ? "alpha.1" : ARGV.include?("--alpha3") ? "alpha.3" : "alpha.2")
Dir.mktmpdir("magenta-personal-") do |dir|
  old, current, rollback = %w[original candidate rollback].map { |name| File.join(dir, name) }
  archive = File.join(dir, "source.tar")
  system("git", "archive", "-o", archive, tag, exception: true)
  [ old, rollback ].each do |target|
    Dir.mkdir(target)
    system("tar", "-xf", archive, "-C", target, exception: true)
  end
  paths, status = Open3.capture2("git", "ls-files", "-co", "--exclude-standard", "-z")
  abort "Cannot enumerate candidate files" unless status.success?
  paths.split("\0").each do |path|
    next unless path.match?(%r{\A(app/|bin/|config/|db/|lib/|script/|tmp/|storage/|Gemfile|Rakefile|config\.ru)})
    next unless File.file?(path)

    destination = File.join(current, path)
    FileUtils.mkdir_p(File.dirname(destination))
    FileUtils.cp(path, destination)
  end

  if from_seven
    content, status = Open3.capture2("node", "test/upgrade_package.mjs")
    abort "Package import failed" unless status.success?
    File.write("#{current}/tmp/import.magenta", content)
  end

  def rails(root, *args)
    env = ENV.keys.grep(/\A(MAGENTA_|SMTP_|RAILS_|DATABASE_URL|SECRET_KEY_BASE|BUNDLE_GEMFILE|SCHEMA)/).to_h { |key| [ key, nil ] }
    env.update("RAILS_ENV" => "development", "DATABASE_URL" => "sqlite3:#{root}/storage/development.sqlite3")
    args[-1] = "begin\n#{args.last}\nrescue StandardError => e\nwarn e.full_message\nexit 1\nend" if args.first == "runner"
    result, status = Open3.capture2(env, "bin/rails", *args, chdir: root)
    abort "Rails command failed in #{File.basename(root)}" unless status.success?
    result.lines.last&.strip
  end

  probe = <<~'CODE'
    owner = User.sole
    raise unless owner.role == "owner" && owner.local_profile? && owner.email.nil?
    workspace = owner.personal_workspace
    file = workspace.server_files.sole
    raise unless file.versions.count == 2 && file.versions.first.label == "Initial"
    reader = file.snapshots if file.respond_to?(:snapshots)
    content = reader ? reader.read : file.content
    versions = file.versions.order(:number).map do |v|
      v.attributes.except("portable_digest").merge("content" => reader ? reader.read_version(v) : v.content)
    end
    rows = [owner.id, owner.name, workspace.sync_key, file.attributes.except("portable_digest").merge("content" => content), versions]
    session = ActionDispatch::Integration::Session.new(Rails.application)
    session.host! "127.0.0.1:3187"
    local = { "magenta.local_port" => 3187, "REMOTE_ADDR" => "127.0.0.1" }
    session.get "/account", env: local
    raise unless session.response.status == 200 && session.response.parsed_body.dig("user", "local_profile")
    session.get "/server_files/#{file.id}", env: local
    raise unless session.response.status == 200 && session.response.parsed_body["content"] == content
    session.get "/server_files/#{file.id}"
    raise unless session.response.status == 403
    puts Digest::SHA256.hexdigest(rows.to_json)
  CODE

  rails(old, "db:prepare")
  rails(old, "runner", <<~'CODE')
    workspace = User.local_owner.personal_workspace
    document = JSON.parse(File.read("examples/bloom.magenta"))
    document["assets"] << { id: "original", data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=" }
    file = workspace.server_files.create!(name: "Bloom", content: document.to_json)
    file.versions.first.update!(label: "Initial")
    file.update!(name: "Updated Bloom")
  CODE
  baseline = rails(old, "runner", "--skip-executor", probe)
  abort "No baseline" unless baseline&.match?(/\A[0-9a-f]{64}\z/)
  puts "Personal #{tag} · local owner and two revisions"
  [ current, rollback ].each do |target|
    FileUtils.cp_r("#{old}/storage/.", "#{target}/storage")
    FileUtils.cp("#{old}/tmp/local_secret.txt", "#{target}/tmp/local_secret.txt")
    rails(target, "db:prepare")
    abort "Personal data changed" unless rails(target, "runner", "--skip-executor", probe) == baseline
    if target == current
      rails(target, "runner", <<~'CODE')
        raise unless LoginSession.count.zero? && RecentDocument.count.zero?
        user = User.sole
        RecentDocument.record!(user.memberships.sole, ServerFile.sole)
        raise unless RecentDocument.sole.server_file_id == ServerFile.sole.id
      CODE
      rails(target, "magenta:resources:migrate")
      abort "Portable history changed" unless rails(target, "runner", "--skip-executor", probe) == baseline
      rails(target, "runner", <<~'CODE')
        raise unless WorkspaceResource.sole.revision_assets.count == 2
        raise unless User.sole.session_version.zero? && AdminEvent.count.zero?
        file = ServerFile.sole
        book = JSON.parse(file.snapshots.read)
        book["version"] = 35
        book["pages"] = [ { "id" => "original", "name" => "Original" }, { "id" => "new", "name" => "New" } ]
        book["pages"].first["timeline"] = book.delete("timeline") if book.key?("timeline")
        book["objects"].each { |item| item["pageId"] = "original" }
        book["objects"] << { type: "vector", id: "stroke", pageId: "new", fill: false, width: 2,
          paths: [ { id: "path", closed: false, nodes: [ { id: "a", p: { x: 0, y: 0 } }, { id: "b", p: { x: 100, y: 0 } } ],
            widths: [ { id: "middle", at: 0.5, left: 7, right: 3 } ] } ] }
        content = File.exist?("tmp/import.magenta") ? File.read("tmp/import.magenta") : book.to_json
        file.update!(name: "Only in alpha.8", content: content)
        raise unless file.snapshots.read == content && WorkspaceResource.count == 1
        if File.exist?("tmp/import.magenta")
          raise unless file.versions.order(:number).last.revision_assets.count == 2
        end
        raise unless ServerFile.sole.versions.count == 3
      CODE
      backup = rails(target, "runner", <<~'CODE')
        ActiveJob::Base.queue_adapter = :inline
        ServerBackup.with_ready_file(ServerBackup.enqueue) { |path| puts path }
      CODE
      File.rename("#{target}/storage", "#{target}/upgraded")
      Dir.mkdir("#{target}/storage")
      FileUtils.cp(backup, "#{target}/storage/development.sqlite3")
      rails(target, "runner", <<~'CODE')
        file = ServerFile.sole
        raise unless RecentDocument.sole.server_file_id == file.id
        raise unless file.name == "Only in alpha.8" && file.versions.count == 3 && WorkspaceResource.count.zero?
        book = JSON.parse(file.snapshots.read)
        raise unless book.fetch("pages").size == 2 && book.fetch("version") == 35
        raise unless book.dig("objects", -1, "paths", 0, "widths", 0, "left") == 7
        raise unless ActiveRecord::Base.connection.select_value("PRAGMA integrity_check") == "ok"
        raise unless ActiveRecord::Base.connection.select_all("PRAGMA foreign_key_check").empty?
        if File.exist?("tmp/import.magenta")
          raise unless file.snapshots.read == File.read("tmp/import.magenta")
        end
        file.versions.each do |revision|
          assets = JSON.parse(file.snapshots.read_version(revision)).fetch("assets")
          raise unless assets.map { |asset| asset.fetch("data") }.uniq == [ "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=" ]
        end
        file.snapshots.restore!(file.versions.first)
        raise unless file.reload.versions.count == 4 && WorkspaceResource.count == 1
        raise unless file.snapshots.read == file.snapshots.read_version(file.versions.first)
      CODE
      puts "Personal alpha.8 · upgraded, restored standalone backup and saved an older version"
    else
      rails(target, "runner", <<~CODE)
        raise unless ActiveRecord::Base.connection.table_exists?(:login_sessions) == #{from_four}
        raise unless ActiveRecord::Base.connection.table_exists?(:recent_documents) == #{from_four}
        raise unless WorkspaceResource.sole.revision_assets.count == 2 if defined?(WorkspaceResource)
        ServerFile.sole.update!(name: "After rollback")
        raise unless ServerFile.sole.versions.count == 3
      CODE
      puts "Personal rollback · original code and snapshot restored without later changes"
    end
  end
end
