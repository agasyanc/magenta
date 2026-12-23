class LocalRequest
  def self.direct?(request)
    port = request.env.fetch("magenta.local_port")
    host = request.get_header("HTTP_HOST")
    return false unless request.get_header("REMOTE_ADDR") == "127.0.0.1"
    return false unless [ "127.0.0.1:#{port}", "localhost:#{port}" ].include?(host)
    return false if request.env.keys.any? { |key| key.start_with?("HTTP_X_FORWARDED_", "HTTP_FORWARDED", "HTTP_X_REAL_IP") }

    request.origin.blank? || request.origin == "http://#{host}"
  end
end
