class SetupController < ApplicationController
  skip_before_action :resolve_identity
  before_action :require_unconfigured
  rate_limit to: 15, within: 3.minutes, only: %i[unlock create]

  rescue_from InstanceSetup::Closed, ActiveRecord::RecordNotUnique, with: -> { head :conflict }
  rescue_from InstanceSetup::InvalidToken, with: -> { head :forbidden }
  rescue_from InstanceSetup::InvalidPolicy, ActionController::ParameterMissing, with: -> { head :bad_request }
  rescue_from ActiveRecord::RecordInvalid, with: ->(error) {
    render json: { error: error.record.errors.full_messages.first }, status: :unprocessable_content
  }

  def show
  end

  def unlock
    render json: @setup.options(params[:token])
  end

  def create
    fields = %i[name email password].index_with do |key|
      value = params.expect(key)
      raise ActionController::ParameterMissing, key unless value.is_a?(String)

      value
    end
    owner, codes = @setup.complete!(params[:token], fields, params.permit(*InstanceSetup::FIELDS))
    reset_session
    if AccountMailer.enabled?
      deliver_verification(owner)
    else
      sign_in(:user, owner)
    end
    render json: { codes: codes, verify: AccountMailer.enabled? }
  end

  private
    def require_unconfigured
      return head :not_found if User.exists?(role: "owner")

      @setup = InstanceSetup.new(@settings)
    end

    def deliver_verification(owner)
      AccountMailer.link(owner.email, "verify", owner.generate_token_for(:verify_email)).deliver_later
    rescue StandardError => error
      # Preserve the only display of recovery codes. Sign-in retries delivery.
      Rails.error.report(error, handled: true)
    end
end
