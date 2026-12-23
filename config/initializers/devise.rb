Devise.setup do |config|
  require "devise/orm/active_record"
  config.case_insensitive_keys = [ :email ]
  config.strip_whitespace_keys = [ :email ]
  config.password_length = 12..72
  config.stretches = Rails.env.test? ? 1 : 12
  config.paranoid = true
end

# Issue one registry entry on authentication, never on a cookie fetch.
Warden::Manager.after_set_user except: :fetch, scope: :user do |user, warden, options|
  warden.env["magenta.login"] = LoginSession.issue!(user, warden.request) if options[:store] != false
end
