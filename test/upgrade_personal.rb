#!/usr/bin/env ruby
# Run from the checkout root without booting the host application's database.
require "fileutils"
require "open3"
require "tmpdir"

tag = "v0.1.0-alpha.1"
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
    rows = [owner.id, owner.name, workspace.sync_key, file.attributes, file.versions.order(:number).map(&:attributes)]
    session = ActionDispatch::Integration::Session.new(Rails.application)
    session.host! "127.0.0.1:3187"
    local = { "magenta.local_port" => 3187, "REMOTE_ADDR" => "127.0.0.1" }
    session.get "/account", env: local
    raise unless session.response.status == 200 && session.response.parsed_body.dig("user", "local_profile")
    session.get "/server_files/#{file.id}", env: local
    raise unless session.response.status == 200 && session.response.parsed_body["content"] == file.content
    session.get "/server_files/#{file.id}"
    raise unless session.response.status == 403
    puts Digest::SHA256.hexdigest(rows.to_json)
  CODE

  rails(old, "db:prepare")
  rails(old, "runner", <<~'CODE')
    workspace = User.local_owner.personal_workspace
    file = workspace.server_files.create!(name: "Bloom", content: File.read("examples/bloom.magenta"))
    file.versions.first.update!(label: "Initial")
    file.update!(name: "Updated Bloom")
  CODE
  baseline = rails(old, "runner", "--skip-executor", probe)
  abort "No baseline" unless baseline&.match?(/\A[0-9a-f]{64}\z/)
  puts "Personal alpha.1 · local owner and two revisions"
  [ current, rollback ].each do |target|
    FileUtils.cp_r("#{old}/storage/.", "#{target}/storage")
    FileUtils.cp("#{old}/tmp/local_secret.txt", "#{target}/tmp/local_secret.txt")
    rails(target, "db:prepare")
    abort "Personal data changed" unless rails(target, "runner", "--skip-executor", probe) == baseline
    if target == current
      rails(target, "runner", <<~'CODE')
        raise unless User.sole.session_version.zero? && AdminEvent.count.zero?
        ServerFile.sole.update!(name: "Only in alpha.2")
        raise unless ServerFile.sole.versions.count == 3
      CODE
      puts "Personal alpha.2 · identity, files, history and local-only access preserved, new write succeeded"
    else
      rails(target, "runner", 'raise if User.column_names.include?("session_version")')
      puts "Personal rollback · original code and snapshot restored without later changes"
    end
  end
end
