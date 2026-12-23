# The parent closes stdin to stop this instance, leaving the proxy running.
abort unless Dir.pwd == ENV.fetch("CHECK_ROOT")
require File.expand_path("config/environment")
require "puma"

server = Puma::Server.new(Rails.application)
server.add_tcp_listener("127.0.0.1", 0)
server.run
begin
  IO.open(3, "w") { |pipe| pipe.puts(server.connected_ports.fetch(0)) }
  STDIN.read
ensure
  server.stop(true)
  ActionCable.server.restart
end
