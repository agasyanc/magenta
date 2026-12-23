class LoginSession < ApplicationRecord
  belongs_to :user
  scope :active, -> { where(revoked_at: nil) }

  def self.issue!(user, request)
    token = SecureRandom.hex(32)
    request.session[:magenta_login] = token
    user.login_sessions.create!(fingerprint: Digest::SHA256.hexdigest(token),
      device: label(request.user_agent), last_active_at: Time.current)
  end

  def self.fingerprint(session)
    token = session[:magenta_login]
    return Digest::SHA256.hexdigest(token) if token

    id = session.id&.public_id
    "legacy:#{Digest::SHA256.hexdigest(id)}" if id
  end

  def self.resolve(user, request, activity: true)
    key = fingerprint(request.session)
    return unless key

    login = user.login_sessions.find_by(fingerprint: key)
    # Alpha.3 cookies predate the registry. Only those can be enrolled on
    # first use. A signed-out cookie must never create a new login.
    if !login && key.start_with?("legacy:")
      user.with_lock do
        return if user.legacy_sessions_closed?

        login = user.login_sessions.find_or_create_by!(fingerprint: key) do |row|
          row.device = label(request.user_agent)
          row.last_active_at = Time.current
        end
      end
    end
    return if !login || login.revoked_at

    if activity && login.last_active_at < 1.minute.ago
      now = Time.current
      active.where(id: login.id, last_active_at: ...1.minute.ago).update_all(last_active_at: now)
      login.last_active_at = now
    end
    login
  end

  def self.revoke!(user, current, target)
    user.with_lock do
      scope = user.login_sessions.active
      raise ActiveRecord::RecordNotFound unless scope.exists?(current.id)

      if target == "others"
        user.update_columns(legacy_sessions_closed: true)
        entries = scope.where.not(id: current.id).to_a
        user.login_sessions.where.not(id: current.id).delete_all
      else
        entry = scope.find(target)
        entries = [ entry ]
        if entry.fingerprint.start_with?("legacy:") && !user.legacy_sessions_closed?
          entry.update!(revoked_at: Time.current)
        else
          entry.destroy!
        end
      end
      disconnect_after_commit(user, entries.map(&:fingerprint))
    end
  end

  def self.disconnect_after_commit(user, keys)
    ActiveRecord.after_all_transactions_commit do
      keys.each do |key|
        ActionCable.server.remote_connections.where(current_user: user, browser_session: key).disconnect(reconnect: false)
      rescue StandardError => error
        # The registry is authoritative even when the cable adapter is unavailable.
        Rails.error.report(error, handled: true)
      end
    end
  end

  def self.label(agent)
    browser = case agent
    when /Edg(?:e|A|iOS)?\// then "Edge"
    when /OPR\// then "Opera"
    when /Firefox|FxiOS/ then "Firefox"
    when /Chrome|CriOS/ then "Chrome"
    when /Safari/ then "Safari"
    else "Browser"
    end
    system = case agent
    when /iPhone/ then "iPhone"
    when /iPad/ then "iPad"
    when /Android/ then "Android"
    when /Windows/ then "Windows"
    when /Macintosh/ then "macOS"
    when /CrOS/ then "ChromeOS"
    when /Linux/ then "Linux"
    end
    [ browser, system ].compact.join(" · ")
  end
end
