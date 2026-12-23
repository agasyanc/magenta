# Run from the repository root with ruby script/storage_benchmark.rb [git-ref].
require "base64"
require "digest"
require "fileutils"
require "json"
require "securerandom"
require "tmpdir"
require "zlib"

module StorageBenchmark
  REVISIONS = 100
  SIZE = 10 * 1024 * 1024
  module_function

  def chunk(type, bytes)
    [ bytes.bytesize ].pack("N") + type + bytes + [ Zlib.crc32(type + bytes) ].pack("N")
  end

  def image
    rng = Random.new(42)
    rows = Array.new(1706) { "\0".b + rng.bytes(2048 * 3) }.join
    png = "\x89PNG\r\n\x1a\n".b + chunk("IHDR", [ 2048, 1706, 8, 2, 0, 0, 0 ].pack("NNCCCCC"))
    png << chunk("IDAT", Zlib.deflate(rows, 0))
    png << chunk("tEXt", "Note\0".ljust(SIZE - png.bytesize - 24, "x")) << chunk("IEND", "".b)
  end

  def measure
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    yield
    ((Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000).round(2)
  end

  def write_series(workspace: nil, output: "series.json")
    abort unless Rails.root.realpath.to_s == ENV.fetch("BENCH_ROOT") && Rails.env.production?
    workspace ||= Workspace.create!(kind: "personal", name: "Benchmark")
    doc = JSON.parse(File.read("examples/bloom.magenta"))
    if ENV.fetch("BENCH_CASE") == "image"
      doc.fetch("assets") << { id: "original", data: Base64.strict_encode64(image) }
      doc.fetch("objects") << { type: "image", assetId: "original", id: "photo",
        center: { x: 0, y: 0 }, width: 2048, height: 1706, rotation: 0 }
    end
    point = doc.fetch("objects").find { |obj| obj["type"] == "vector" }.dig("paths", 0, "nodes", 0, "p")
    db = ActiveRecord::Base.connection
    sizes = {}
    checkpoint = lambda do |n|
      raise "Busy database" unless db.select_value("PRAGMA wal_checkpoint(TRUNCATE)").zero?

      sizes[n] = File.size("storage/production.sqlite3")
    end
    checkpoint.call(0)
    file = workspace.server_files.build(name: doc.fetch("name"))
    hashes = []
    times = REVISIONS.times.map do |i|
      point["x"] = 400 + i
      content = JSON.generate(doc)
      hashes << Digest::SHA256.hexdigest(content)
      elapsed = measure { file.update!(content: content) }
      checkpoint.call(i + 1) if [ 1, 10, 50, REVISIONS ].include?(i + 1)
      elapsed
    end
    raise unless file.versions.count == REVISIONS && file.lock_version == REVISIONS - 1

    File.write(output, JSON.generate({ sizes: sizes, times: times, hashes: hashes }))
  end

  def verify_series(file: nil, input: "series.json")
    abort unless Rails.root.realpath.to_s == ENV.fetch("BENCH_ROOT") && Rails.env.production?
    hashes = JSON.parse(File.read(input)).fetch("hashes")
    file ||= ServerFile.sole
    raise "Incomplete restore" unless file.versions.count == REVISIONS

    reader = file.snapshots if file.respond_to?(:snapshots)
    file.versions.find_each(batch_size: 1) do |version|
      content = reader ? reader.read_version(version) : version.content
      raise "Revision mismatch" unless Digest::SHA256.hexdigest(content) == hashes.fetch(version.number)
    end
    raise "Head mismatch" unless Digest::SHA256.hexdigest(reader ? reader.read : file.content) == hashes.last
  end

  def overlay(root)
    paths = IO.popen(%w[git ls-files -co --exclude-standard -z -- app config db lib script], &:read)
    abort "Cannot enumerate working files" unless $?.success?
    paths.split("\0").each do |path|
      next unless File.file?(path)

      dest = File.join(root, path)
      FileUtils.mkdir_p(File.dirname(dest))
      FileUtils.cp(path, dest)
    end
  end

  def environment(root, scenario)
    env = ENV.keys.grep(/\A(MAGENTA_|RAILS_|SMTP_|BUNDLE_GEMFILE|SCHEMA|.*DATABASE_URL)/).to_h { |key| [ key, nil ] }
    secret = SecureRandom.hex(64)
    env.merge!("SECRET_KEY_BASE" => secret, "RAILS_ENV" => "production", "RAILS_LOG_LEVEL" => "warn",
      "BENCH_ROOT" => File.realpath(root), "BENCH_CASE" => scenario)
  end

  def run_case(root, scenario, revision)
    env = environment(root, scenario)
    secret = env.fetch("SECRET_KEY_BASE")
    system(env, "bin/rails", "db:prepare", chdir: root, out: File::NULL, exception: true)
    code = "require #{File.expand_path(__FILE__).inspect}; StorageBenchmark.write_series"
    system(env, "bin/rails", "runner", code, chdir: root, out: File::NULL, exception: true)
    yield env if block_given?
    series = JSON.parse(File.read(File.join(root, "series.json")))
    times = series.fetch("times")
    updates = times.drop(1).sort
    storage = File.join(root, "storage")
    restored = File.join(root, "restored")
    Dir.mkdir(restored)
    archive = File.join(root, "snapshot")
    backup = measure do
      File.open(archive, "wb") { |io| InstallationBackup.new(storage, secret).run("backup", output: io) }
    end
    restore = measure do
      File.open(archive, "rb") { |io| InstallationBackup.new(restored, secret).run("restore", input: io) }
    end
    hashes = series.fetch("hashes")
    File.rename(storage, File.join(root, "before_restore"))
    File.rename(restored, storage)
    code = "require #{File.expand_path(__FILE__).inspect}; StorageBenchmark.verify_series"
    system(env, "bin/rails", "runner", code, chdir: root, out: File::NULL, exception: true)
    uploads = Dir.glob("#{storage}/**/*").select { |p| File.file?(p) && !p.match?(/\.sqlite3(-wal|-shm)?\z/) }.sum { |p| File.size(p) }
    puts JSON.generate({ revision: revision, scenario: scenario, primary_bytes: series.fetch("sizes"),
      upload_bytes: uploads, archive_bytes: File.size(archive), create_ms: times.first,
      update_median_ms: updates[49], update_p95_ms: updates[94], backup_ms: backup, restore_ms: restore,
      verified_versions: hashes.size })
  end
end

if $PROGRAM_NAME == __FILE__
  require "bundler/setup"
  require "sqlite3"
  require_relative "installation_backup"
  $stdout.sync = true
  working = ARGV.delete("--working-tree")
  revision = IO.popen([ "git", "rev-parse", "--verify", "--end-of-options", "#{ARGV.fetch(0, 'HEAD')}^{commit}" ], &:read).strip
  abort "Invalid revision" unless $?.success?
  %w[vector image].each do |scenario|
    Dir.mktmpdir("magenta-benchmark-") do |root|
      tar = File.join(root, "source.tar")
      system("git", "archive", "-o", tar, revision, exception: true)
      system("tar", "-xf", tar, "-C", root, exception: true)
      StorageBenchmark.overlay(root) if working
      StorageBenchmark.run_case(root, scenario, working ? "#{revision}+working" : revision)
    end
  end
end
