class AccountMailer < ApplicationMailer
  def self.enabled?
    ENV["SMTP_ADDRESS"].present? && ENV["MAGENTA_PUBLIC_URL"].present? && ENV["MAGENTA_MAIL_FROM"].present?
  end

  def link(email, kind, token)
    title = { "reset" => "Reset your password", "verify" => "Verify your email", "invite" => "Join Magenta", "team" => "Join a Magenta workspace" }.fetch(kind)
    url = ENV.fetch("MAGENTA_PUBLIC_URL").delete_suffix("/") + "/##{kind}=#{ERB::Util.url_encode(token)}"
    mail(to: email, from: ENV.fetch("MAGENTA_MAIL_FROM"), subject: "Magenta · #{title}",
      body: "#{title}\n\n#{url}\n\nIf you did not expect this message, you can ignore it.")
  end
end
