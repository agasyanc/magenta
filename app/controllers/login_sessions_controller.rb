class LoginSessionsController < ApplicationController
  before_action { head :unauthorized unless @login_session }
  rescue_from ActiveRecord::RecordNotFound, with: -> { head :not_found }

  def index
    rows = @account.login_sessions.active.order(last_active_at: :desc, id: :desc)
    render json: rows.map { |row|
      row.as_json(only: %i[id device created_at last_active_at]).merge(current: row == @login_session)
    }
  end

  def current
    render json: { id: @login_session.id }
  end

  def destroy
    return head :unprocessable_content if params[:id].to_i == @login_session.id

    LoginSession.revoke!(@account, @login_session, params[:id])
    head :no_content
  end

  private
    def session_activity?
      action_name != "current" || params[:active] == "1"
    end
end
