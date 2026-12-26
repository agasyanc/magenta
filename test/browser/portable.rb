# Each version runs in its own checkout and process with a private database.
abort unless File.realpath(".") == ENV.fetch("BENCH_ROOT")
require File.expand_path("config/environment")
require "puma"

if ENV.fetch("CHECK_STAGE") != "current"
  ActiveRecord::Migration.suppress_messages { load Rails.root.join("db/schema.rb") }
else
  file = User.local_owner.personal_workspace.server_files.find_by!(name: "Magenta • Bloom")
  abort unless file.lock_version == 99
end

port = nil
server = Puma::Server.new(lambda do |env|
  env["magenta.local_port"] = port
  Rails.application.call(env)
end)
server.add_tcp_listener("127.0.0.1", 0)
port = server.connected_ports.fetch(0)
server.run
begin
  system({ "CHECK_PORT" => port.to_s }, "node", "--test", File.expand_path("portable.mjs", __dir__), out: $stderr, exception: true)
ensure
  server.stop(true)
end

if file
  # Read the durable head directly. The large response can exceed Chrome's inspector cache.
  expected = JSON.parse(File.read("personal.json")).fetch("hashes").fetch(56)
  raise unless file.reload.lock_version == 100 && Digest::SHA256.hexdigest(file.snapshots.read) == expected
  raise unless ActiveStorage::Blob.count == 2
end
