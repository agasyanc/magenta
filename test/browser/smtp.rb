require "socket"

# Loopback-only SMTP sink. Require STARTTLS before accepting any envelope.
class TestInbox
  def self.open
    Dir.mktmpdir("magenta-mail-") do |dir|
      cert = File.join(dir, "server.pem")
      key = File.join(dir, "server.key")
      system("openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
        "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1",
        "-keyout", key, "-out", cert, err: File::NULL, exception: true)
      ENV["SSL_CERT_FILE"] = cert
      require "openssl"
      context = OpenSSL::SSL::SSLContext.new
      context.cert = OpenSSL::X509::Certificate.new(File.read(cert))
      context.key = OpenSSL::PKey.read(File.read(key))
      TCPServer.open("127.0.0.1", 0) do |listener|
        ENV.update("SMTP_ADDRESS" => "127.0.0.1", "SMTP_PORT" => listener.addr[1].to_s,
          "MAGENTA_MAIL_FROM" => "magenta@example.test")
        worker = Thread.new do
          Thread.current.abort_on_exception = true
          loop do
            client = listener.accept
            begin
              receive(client, context, dir)
            ensure
              client.close
            end
          end
        end
        begin
          yield dir
        ensure
          worker.kill.join
        end
      end
    end
  end

  def self.receive(socket, context, dir)
    socket.write("220 localhost ESMTP\r\n")
    tls = false
    recipient = nil
    while (line = socket.gets)
      case line
      when /\AEHLO /
        socket.write(tls ? "250 localhost\r\n" : "250-localhost\r\n250 STARTTLS\r\n")
      when /\ASTARTTLS/
        socket.write("220 Ready\r\n")
        socket = OpenSSL::SSL::SSLSocket.new(socket, context)
        socket.accept
        tls = true
      when /\AMAIL FROM:<magenta@example\.test>/
        raise "Unencrypted SMTP" unless tls
        socket.write("250 OK\r\n")
      when /\ARCPT TO:<([a-z]+@example\.test)>/
        recipient = Regexp.last_match(1)
        socket.write("250 OK\r\n")
      when /\ADATA/
        raise "Invalid SMTP envelope" unless tls && recipient
        socket.write("354 Send data\r\n")
        data = +""
        while (part = socket.gets) && part != ".\r\n"
          data << part.delete_prefix(".")
        end
        message = Mail.read_from_string(data)
        raise "Unexpected headers" unless message.to == [ recipient ] && message.from == [ "magenta@example.test" ]
        link = message.body.decoded.lines.map(&:strip).find { |text| text.start_with?("http://") }
        kind = link&.match(%r{/#(verify|invite|team|reset)=})&.captures&.first
        raise "Missing account link" unless kind
        temp = File.join(dir, "incoming")
        File.write(temp, link)
        File.rename(temp, File.join(dir, "#{recipient}.#{kind}"))
        socket.write("250 OK\r\n")
      when /\AQUIT/
        socket.write("221 Bye\r\n")
        break
      else
        socket.write("500 Unsupported\r\n")
      end
    end
  end
end
