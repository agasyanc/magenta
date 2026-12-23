class AccountsController < ApplicationController
  before_action :require_admin, only: %i[admin_reset pending approve]
  before_action :require_account, only: %i[logout codes claim send_verification]
  rate_limit to: 12, within: 3.minutes, only: %i[login register recover reset codes send_verification admin_reset enable_team]
  rescue_from ActiveRecord::RecordInvalid, with: ->(error) { reject(error.record.errors.full_messages.first) }
  rescue_from ActiveRecord::RecordNotFound, ActiveSupport::MessageVerifier::InvalidSignature, with: -> { reject("Invalid or expired link or code.") }
  rescue_from ActiveRecord::RecordNotUnique, with: -> { reject("This entry already exists.", :conflict) }
  rescue_from ActionController::ParameterMissing, with: -> { reject("Check the required fields.") }

  def show
    respond
  end

  def login
    return head :forbidden if @account

    user = User.find_by(email: email)
    password = params.expect(:password).to_s
    # Do comparable password work for an unknown address.
    Devise::Encryptor.digest(User, password) unless user
    valid = user&.valid_password?(password)
    return reject("Invalid email or password.", :unauthorized) unless user && valid && password.bytesize <= 72
    return reject("Waiting for administrator approval.", :forbidden) if user.pending_approval?
    if AccountMailer.enabled? && !user.verified_at
      deliver_verification(user)
      return reject("Verify your email first. A new link has been requested.", :forbidden)
    end
    return head :forbidden unless user.active_for_authentication?

    start_session(user)
    respond
  end

  def register
    policy = @settings.registration_policy
    return head :forbidden if @account || policy == "closed"

    invitation = params[:invitation].to_s.strip
    return reject("An invitation is required.") if policy == "invite" && invitation.empty?

    user = User.new(credentials.merge(pending_approval: policy == "approval"))
    codes = User.transaction do
      link = Invitation.consume!(invitation, email) if invitation.present?
      if link&.workspace_id && policy == "invite" && !link.issuer.administrator?
        user.errors.add(:base, "This link is for existing accounts. Request registration from the server administrator.")
        raise ActiveRecord::RecordInvalid, user
      end
      user.save!
      link.join!(user) if link&.workspace_id
      RecoveryCode.rotate!(user)
    end
    deliver_verification(user)
    start_session(user) unless user.pending_approval? || AccountMailer.enabled?
    respond(codes: codes, pending: user.pending_approval?)
  end

  def enable_team
    return head :forbidden unless @account&.local_profile? && !ENV.key?("MAGENTA_MODE")
    return reject("Choose a password with at least 12 characters.") if params[:password].to_s.length < 12

    codes = @account.with_lock do
      raise ActiveRecord::RecordNotFound unless @account.local_profile?

      @account.update!(**credentials, local_profile: false)
      @settings.update!(mode: "team")
      RecoveryCode.rotate!(@account)
    end
    deliver_verification(@account)
    if AccountMailer.enabled?
      @account = nil
      @workspace = guest_workspace
    else
      start_session(@account)
    end
    respond(codes: codes)
  end

  def logout
    return head :forbidden if @account.local_profile?

    browser_session = ApplicationCable::Connection.session_key(session)
    sign_out(:user)
    reset_session
    if browser_session
      ActionCable.server.remote_connections.where(current_user: @account, browser_session: browser_session).disconnect(reconnect: false)
    end
    @account = nil
    @workspace = guest_workspace
    respond
  end

  def claim
    guest = guest_workspace
    return head :forbidden unless guest && guest.sync_key == params[:guest_key] && @workspace.sync_key == params[:workspace]

    count = guest.with_lock do
      files = guest.server_files
      raise ActiveRecord::RecordNotFound unless files.count == params[:count]

      guest.projects.each do |project|
        name = project.name
        suffix = 1
        while @workspace.projects.exists?(name: name)
          suffix += 1
          name = "#{project.name.first(65)} (#{suffix})"
        end
        project.update!(workspace: @workspace, name: name)
      end

      # Transfer ownership without incrementing optimistic locks or creating revisions.
      WorkspaceResource.transfer_all!(guest, @workspace)
      files.update_all([ "workspace_id = ?", @workspace.id ])
    end
    respond(moved: count)
  end

  def codes
    return head :forbidden if @account.local_profile? || !@account.valid_password?(params.expect(:password).to_s)

    respond(codes: RecoveryCode.rotate!(@account))
  end

  def recover
    return head :forbidden unless AccountMailer.enabled?

    user = User.find_by(email: email)
    if user&.verified_at
      AccountMailer.link(user.email, "reset", user.generate_token_for(:password_reset)).deliver_later
    end
    head :accepted
  end

  def reset
    token = params[:token].to_s
    user = token.present? ? User.find_by_token_for!(:password_reset, token) : User.find_by!(email: email)
    user.with_lock do
      if token.present?
        User.find_by_token_for!(:password_reset, token)
      else
        RecoveryCode.consume!(user, params.expect(:code).to_s.strip.downcase)
      end
      user.update!(password: params.expect(:password).to_s, activation_pending: false)
      user.recovery_codes.delete_all if token.present?
    end
    head :no_content
  end

  def verify
    user = User.find_by_token_for!(:verify_email, params.expect(:token).to_s)
    user.update!(verified_at: Time.current)
    head :no_content
  end

  def send_verification
    return head :forbidden unless AccountMailer.enabled? && @account.email && !@account.verified_at

    deliver_verification(@account)
    head :accepted
  end

  def admin_reset
    return head :forbidden unless @account.valid_password?(params.expect(:password).to_s)

    user = User.find_by!(email: email, role: "user")
    AdminEvent.create!(actor: @account, operation: "Issued reset link", subject: user.email)
    render json: { token: user.generate_token_for(:password_reset) }
  end

  def pending
    render json: User.where(pending_approval: true, suspended_at: nil).order(:id), only: %i[id email name]
  end

  def approve
    User.transaction do
      user = User.find_by!(id: params.expect(:id), pending_approval: true, role: "user", suspended_at: nil)
      user.update!(pending_approval: false)
      AdminEvent.create!(actor: @account, operation: "Approved user", subject: user.email)
    end
    head :no_content
  end

  private
    def require_account
      head :unauthorized unless @account
    end

    def require_admin
      head :forbidden unless @account&.administrator? && @settings.mode == "team"
    end

    def email
      params.expect(:email).to_s.strip.downcase
    end

    def credentials
      { email: email, name: params.expect(:name).to_s.strip, password: params.expect(:password).to_s }
    end

    def start_session(user)
      reset_session
      sign_in(:user, user)
      @account = user
      @workspace = user.personal_workspace
    end

    def deliver_verification(user)
      AccountMailer.link(user.email, "verify", user.generate_token_for(:verify_email)).deliver_later if AccountMailer.enabled?
    end

    def respond(**data)
      render json: account_state.merge(csrf: form_authenticity_token, **data)
    end

    def reject(message, status = :unprocessable_content)
      render json: { error: message }, status: status
    end
end
