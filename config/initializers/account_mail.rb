if ENV["SMTP_ADDRESS"].present? && !Rails.env.test?
  Rails.application.config.action_mailer.delivery_method = :smtp
  Rails.application.config.action_mailer.smtp_settings = {
    address: ENV.fetch("SMTP_ADDRESS"), port: Integer(ENV.fetch("SMTP_PORT", "587")),
    user_name: ENV["SMTP_USERNAME"], password: ENV["SMTP_PASSWORD"], enable_starttls: true
  }.compact
end
