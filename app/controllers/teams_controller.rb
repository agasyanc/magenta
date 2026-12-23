class TeamsController < ApplicationController
  after_action only: %i[permissions member_role remove_member transfer] do
    DocumentChannel.recheck(@team.id) if response.successful?
  end

  class Forbidden < StandardError; end

  before_action :require_account
  before_action :load_team, except: %i[index create accept]
  before_action :require_manager, only: %i[update invite revoke member_role permissions access]
  rate_limit to: 30, within: 10.minutes, only: %i[invite accept create]
  rescue_from Forbidden, with: -> { head :forbidden }
  rescue_from ActiveRecord::RecordInvalid, with: ->(error) { render json: { error: error.record.errors.full_messages.first }, status: :unprocessable_content }
  rescue_from ActiveRecord::RecordNotFound, with: -> { head :not_found }
  rescue_from ActiveRecord::RecordNotUnique, with: -> { head :conflict }

  def index
    render json: @account.memberships.teams.includes(:workspace).map(&:summary)
  end

  def create
    raise Forbidden unless @settings.can_create_team?(@account)

    owner = Workspace.transaction do
      workspace = Workspace.create!(name: params.expect(:name).to_s.strip, kind: "team")
      workspace.memberships.create!(user: @account, role: "owner")
    end
    render json: owner.summary, status: :created
  end

  def show
    data = @member.summary
    if @member.manager?
      data[:members] = members
      data[:invitations] = @team.invitations.available.order(id: :desc).as_json(only: %i[id email role expires_at project_id server_file_id])
    end
    render json: data
  end

  def update
    @team.update!(name: params.expect(:name).to_s.strip)
    render json: @member.summary
  end

  def invite
    role = params.expect(:role)
    target = resource if params[:kind].present?
    raise Forbidden unless %w[editor viewer commenter].include?(role) || (!target && owner? && role == "admin")

    email = params[:email].to_s.strip.downcase
    token = Invitation.issue!(@account, email, workspace: @team, role: role,
      project_id: target.is_a?(Project) ? target.id : nil, server_file_id: target.is_a?(ServerFile) ? target.id : nil)
    if params[:send_mail] == true && AccountMailer.enabled? && email.present?
      AccountMailer.link(email, "team", token).deliver_later
    end
    render json: { token: token }, status: :created
  end

  def revoke
    @team.invitations.available.find(params.expect(:invitation_id)).update!(revoked_at: Time.current)
    head :no_content
  end

  def accept
    member = Invitation.transaction do
      Invitation.consume!(params.expect(:token).to_s, @account.email).join!(@account)
    end
    render json: member.summary
  end

  def member_role
    target = manageable_member
    role = params.expect(:role)
    raise Forbidden unless %w[viewer commenter editor].include?(role) || (owner? && role == "admin")

    Membership.transaction do
      revoke_issued(target) if target.manager? && role != "admin"
      target.update!(role: role, limited: false)
    end
    head :no_content
  end

  def remove_member
    target = params[:leave] == true ? @member : manageable_member
    raise Forbidden if target.role == "owner"

    Membership.transaction do
      revoke_issued(target)
      target.destroy!
    end
    head :no_content
  end

  def transfer
    require_owner_password!
    target = @team.memberships.find(params.expect(:membership_id))
    raise Forbidden if target == @member || target.limited?

    Membership.transaction do
      @member.update!(role: "admin")
      target.update!(role: "owner")
    end
    head :no_content
  end

  def destroy
    require_owner_password!
    @team.with_lock do
      raise Forbidden if @team.server_files.exists? || @team.projects.exists?

      Membership.where(workspace: @team).delete_all
      @team.destroy!
    end
    head :no_content
  end

  def access
    target = resource
    rules = rules_for(target).pluck(:membership_id, :role).to_h
    render json: { restricted: target.restricted?, members: members.map { |m| m.merge(rule: rules[m[:id]]) } }
  end

  def permissions
    target = resource
    if params.key?(:restricted)
      raise Forbidden unless owner? && [ true, false ].include?(params[:restricted])

      raise ActiveRecord::RecordNotFound unless target.update_columns(restricted: params[:restricted])
    else
      member = manageable_member
      rule = rules_for(target).find_or_initialize_by(membership: member)
      role = params.expect(:role)
      if role == "inherit"
        rule.destroy! if rule.persisted?
      else
        rule.update!(role: role)
      end
    end
    head :no_content
  end

  private
    def require_account
      raise Forbidden unless @account && @settings.mode == "team"
    end

    def load_team
      @member = @account.memberships.teams.find_by!(workspace_id: params[:id])
      @team = @member.workspace
    end

    def owner?
      @member.role == "owner"
    end

    def require_owner_password!
      raise Forbidden unless owner? && @account.valid_password?(params.expect(:password).to_s)
    end

    def require_manager
      raise Forbidden unless @member.manager?
    end

    def manageable_member
      require_manager
      member = @team.memberships.find(params.expect(:membership_id))
      raise Forbidden if member == @member || member.role == "owner" || (!owner? && member.manager?)

      member
    end

    def members
      @team.memberships.includes(:user).order(:id).map do |member|
        { id: member.id, name: member.user.name, email: member.user.email, self: member == @member,
          role: member.limited? ? "limited" : member.role }
      end
    end

    def revoke_issued(member)
      @team.invitations.available.where(issuer_id: member.user_id).update_all(revoked_at: Time.current)
    end

    def resource
      access = TeamAccess.new(@member)
      case params.expect(:kind)
      when "project"
        target = @team.projects.find(params.expect(:resource_id))
        role = access.project(target.id)
      when "file"
        target = @team.server_files.active.find(params.expect(:resource_id))
        role = access.file(target)
      else
        raise ActiveRecord::RecordNotFound
      end
      raise Forbidden unless access.manage?(role)

      target
    end

    def rules_for(target)
      target.is_a?(Project) ? AccessRule.where(project_id: target.id) : AccessRule.where(server_file_id: target.id)
    end
end
