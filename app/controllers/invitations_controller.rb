class InvitationsController < ApplicationController
  before_action :authorize_invitations
  rate_limit to: 30, within: 10.minutes, only: :create
  rescue_from ActiveRecord::RecordNotFound, with: -> { head :not_found }
  rescue_from ActiveRecord::RecordInvalid, with: -> { head :unprocessable_content }

  def index
    render json: Invitation.instance_links.available.order(id: :desc), only: %i[id email expires_at]
  end

  def create
    return head :forbidden if @settings.registration_policy == "closed"

    email = params[:email].to_s.strip.downcase
    token = Invitation.issue!(@account, email)
    if params[:send_mail] == true && AccountMailer.enabled? && email.present?
      AccountMailer.link(email, "invite", token).deliver_later
    end
    render json: { token: token }, status: :created
  end

  def destroy
    Invitation.instance_links.available.find(params[:id]).update!(revoked_at: Time.current)
    head :no_content
  end

  private
    def authorize_invitations
      head :forbidden unless @account&.administrator? && @settings.mode == "team"
    end
end
