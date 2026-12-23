class AdminController < ApplicationController
  class Invalid < StandardError; end

  FIELDS = %i[registration team_creation guest_access guest_storage trash_days].freeze
  USER_FIELDS = %i[id name email role pending_approval activation_pending verified_at suspended_at].freeze
  before_action :authorize_panel
  before_action :require_owner, only: %i[settings backup download remove_backup]
  before_action :confirm_password, only: %i[backup download remove_backup]
  rate_limit to: 30, within: 3.minutes, except: %i[show state]
  rescue_from ActiveRecord::RecordNotFound, with: -> { head :not_found }
  rescue_from ActiveRecord::RecordNotUnique, with: -> { head :conflict }
  rescue_from ActiveRecord::RecordInvalid, with: ->(error) {
    render json: { error: error.record.errors.full_messages.first }, status: :unprocessable_content
  }
  rescue_from Invalid, ActionController::ParameterMissing, with: ->(error) {
    render json: { error: error.message }, status: :unprocessable_content
  }

  def show
  end

  def state
    users = @settings.mode == "team" ? User.all : User.where(id: @account.id)
    data = { me: @account.id, owner: owner?, local: @account.local_profile?, mode: @settings.mode,
      users: users.order(:id).as_json(only: USER_FIELDS), mail: AccountMailer.enabled?,
      public_url: ENV["MAGENTA_PUBLIC_URL"]&.delete_suffix("/") }
    if owner?
      data.merge!(values: FIELDS.index_with { |key| @settings.public_send(key) },
        managed: FIELDS.select { |key| managed?(key) }, version: @settings.updated_at.iso8601(6),
        backups: ServerBackup.list, full: Rails.env.production?,
        events: AdminEvent.includes(:actor).order(id: :desc).limit(100).map do |event|
          { actor: event.actor.name, operation: event.operation, subject: event.subject, at: event.created_at }
        end)
    end
    render json: data
  end

  def create_user
    return head :forbidden unless @settings.mode == "team"

    user = User.transaction do
      account = User.create!(name: params.expect(:name).to_s.strip, email: params.expect(:email).to_s.strip.downcase,
        password: SecureRandom.hex(32), activation_pending: true)
      audit("Created user", account.email)
      account
    end
    render json: { token: user.generate_token_for(:password_reset) }, status: :created
  end

  def update_user
    return head :forbidden unless @settings.mode == "team"

    operation = params.expect(:operation)
    user = User.find(params[:id])
    user.with_lock do
      return head :forbidden if user.role == "owner" || user.id == @account.id || (user.administrator? && !owner?)

      case operation
      when "suspend", "resume"
        suspend = operation == "suspend"
        return head :conflict if suspend == user.suspended_at.present?

        user.update!(suspended_at: suspend ? Time.current : nil, session_version: user.session_version + 1)
        Invitation.available.where(issuer: user).update_all(revoked_at: Time.current) if suspend
        audit(suspend ? "Suspended user" : "Restored access", user.email)
      when "promote", "demote"
        return head :forbidden unless owner? && confirm_password
        return head :conflict if user.suspended_at || user.pending_approval? || user.activation_pending?
        return head :conflict unless user.role == (operation == "promote" ? "user" : "admin")

        user.update!(role: operation == "promote" ? "admin" : "user", session_version: user.session_version + 1)
        audit("Changed role to #{user.role}", user.email)
      else
        raise Invalid, "Unknown account action."
      end
    end
    user.memberships.pluck(:workspace_id).each { |id| DocumentChannel.recheck(id) }
    head :no_content
  end

  def settings
    changes = params.expect(changes: {}).to_h.symbolize_keys
    @settings.with_lock do
      return head :conflict unless params[:version] == @settings.updated_at.iso8601(6)

      changes.each do |key, value|
        return head :forbidden unless FIELDS.include?(key) && !managed?(key)
        return head :forbidden if @settings.mode == "personal" && %i[registration team_creation].include?(key)

        valid = key == :trash_days ? value.is_a?(Integer) && (1..36500).cover?(value) : InstanceSetting::OPTIONS.fetch(key).include?(value)
        raise Invalid, "Invalid value for #{key}." unless valid
      end
      @settings.update!(changes)
      audit("Updated settings", changes.map { |key, value| "#{key}=#{value}" }.join(", "))
    end
    head :no_content
  end

  def backup
    id = ServerBackup.enqueue
    return head :conflict unless id

    audit("Requested backup", id)
    head :accepted
  end

  def download
    ServerBackup.with_ready_file(params[:id]) do |file|
      audit("Downloaded backup", params[:id])
      send_file file, disposition: "attachment", type: "application/octet-stream"
    end
  end

  def remove_backup
    ServerBackup.remove(params[:id])
    audit("Deleted backup", params[:id])
    head :no_content
  end

  private
    def authorize_panel
      head :forbidden unless owner? || (@account&.role == "admin" && @settings.mode == "team")
    end

    def owner?
      @account&.role == "owner"
    end

    def require_owner
      head :forbidden unless owner?
    end

    def confirm_password
      password = params[:password].to_s
      return true if @account.local_profile? || (password.bytesize <= 72 && @account.valid_password?(password))

      raise Invalid, "Check your current password."
    end

    def managed?(key)
      ENV.key?("MAGENTA_#{key.upcase}")
    end

    def audit(operation, subject)
      AdminEvent.create!(actor: @account, operation: operation, subject: subject)
    end
end
