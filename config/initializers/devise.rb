Devise.setup do |config|
  require "devise/orm/active_record"
  config.case_insensitive_keys = [ :email ]
  config.strip_whitespace_keys = [ :email ]
  config.password_length = 12..72
  config.stretches = Rails.env.test? ? 1 : 12
  config.paranoid = true
end
