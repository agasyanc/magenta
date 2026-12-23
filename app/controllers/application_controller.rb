class ApplicationController < ActionController::Base
  allow_browser versions: :modern
  before_action :load_instance, :resolve_identity

  private
    def load_instance
      response.headers["Cache-Control"] = "private, no-store"
      @settings = InstanceSetting.current
      if request.env["magenta.local_port"] && !LocalRequest.direct?(request)
        head :forbidden
      end
    end

    def session_activity?
      true
    end

    def resolve_identity
      pending = InstanceSetup.new(@settings).pending?
      if pending
        return redirect_to setup_path if is_a?(EditorController) && !request.path_parameters[:guest]
        return head :forbidden if is_a?(AccountsController) && action_name == "register"
      end
      unless request.path_parameters[:guest]
        @account = current_user
        if @account
          @login_session = LoginSession.resolve(@account, request, activity: session_activity?)
          unless @login_session
            sign_out(:user)
            @account = nil
            return head :unauthorized unless is_a?(EditorController) || is_a?(AccountsController)
          end
        end
        if !pending && !@account && @settings.mode == "personal" && request.env["magenta.local_port"]
          owner = User.local_owner
          @account = owner if owner.local_profile?
        end
      end
      unless @account || @settings.guest_access || is_a?(AccountsController)
        return render("editor/locked", status: :forbidden) if is_a?(EditorController)

        return head :forbidden
      end

      @workspace = @account ? @account.personal_workspace : guest_workspace
    end

    def account_state
      guest = @account ? guest_workspace : @workspace
      {
        login_id: (@login_session || request.env["magenta.login"])&.id,
        user: @account&.as_json(only: %i[id email name role local_profile verified_at]),
        workspace: @workspace&.sync_key, registration: @settings.registration_policy,
        public_url: ENV["MAGENTA_PUBLIC_URL"]&.delete_suffix("/"),
        teams: (@account && @settings.mode == "team" ? @account.memberships.teams.includes(:workspace).map(&:summary) : []),
        can_create_team: @settings.can_create_team?(@account),
        mode: @settings.mode, mail: AccountMailer.enabled?, guest: @settings.guest_access,
        guest_key: guest&.sync_key, count: guest&.server_files&.count || 0,
        can_setup: !@account && !request.path_parameters[:guest] && !User.exists?(role: "owner"),
        can_convert: @account&.local_profile? && !ENV.key?("MAGENTA_MODE")
      }
    end
    helper_method :account_state

    def guest_workspace
      # Legacy cookies keep their original queue scope, even for an unsent first save.
      legacy = cookies.encrypted[:magenta_workspace]
      return unless @settings.guest_access && @settings.guest_storage_for?(legacy: legacy.present?)

      key = legacy || cookies.encrypted[:magenta_guest]
      if key.blank? && !@account && (controller_name == "editor" || action_name == "logout")
        key = SecureRandom.hex(32)
        cookies.permanent.encrypted[:magenta_guest] = {
          value: key, httponly: true, same_site: :lax, secure: request.ssl?
        }
      end
      return if key.blank?

      Workspace.find_or_create_by!(kind: "guest", sync_key: Digest::SHA256.hexdigest(key)) { |w| w.name = "Guest" }
    end
end
