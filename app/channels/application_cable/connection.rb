module ApplicationCable
  class Connection < ActionCable::Connection::Base
    identified_by :current_user, :browser_session

    def connect
      self.browser_session = LoginSession.fingerprint(request.session)
      if request.env["magenta.local_port"]
        reject_unauthorized_connection unless LocalRequest.direct?(request)
        if InstanceSetting.current.mode == "personal"
          owner = User.find_by(local_profile: true, role: "owner")
          return self.current_user = owner if owner
        end
      end

      user = request.env["warden"]&.user(:user)
      reject_unauthorized_connection unless user&.active_for_authentication?
      reject_unauthorized_connection unless user.login_sessions.active.exists?(fingerprint: browser_session)
      self.current_user = user
    end
  end
end
