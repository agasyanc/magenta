require "tmpdir"
require "securerandom"

def check_browser(suite, mode:, local: true, migrate: false)
  Dir.chdir(File.expand_path("../..", __dir__))
  system("npm", "run", "build", exception: true)
  Dir.mktmpdir("magenta-#{suite}-") do |dir|
    database = File.join(dir, "check.sqlite3")
    ENV.update("RAILS_ENV" => "development", "MAGENTA_MODE" => mode,
      "DATABASE_URL" => "sqlite3:#{database}", "SECRET_KEY_BASE" => SecureRandom.hex(64))
    require_relative "../../config/environment"
    require "puma"
    abort "Unexpected database" unless ActiveRecord::Base.connection_db_config.database == database
    ActiveRecord::Migration.suppress_messages do
      if migrate
        ActiveRecord::Base.connection_pool.migration_context.migrate
      else
        load Rails.root.join("db/schema.rb")
      end
    end

    ActiveStorage::Blob.service.root = File.join(dir, "originals")
    port = nil
    server = Puma::Server.new(lambda do |env|
      env["magenta.local_port"] = port if local
      Rails.application.call(env)
    end)
    server.add_tcp_listener("127.0.0.1", 0)
    port = server.connected_ports.fetch(0)
    options = block_given? ? yield(port) : {}
    server.run
    begin
      options.update("CHECK_PORT" => port.to_s, "CHECK_PROFILE" => File.join(dir, "chrome"))
      system(options, "node", "--test", "test/browser/#{suite}.mjs", exception: true)
    ensure
      server.stop(true)
    end
  end
end
