class DocumentChannel < ActionCable::Channel::Base
  periodically :verify_access, every: 15.seconds

  def self.publish(id, data)
    ActionCable.server.broadcast("document:#{id}", data)
  end

  def self.recheck(workspace_id)
    ActionCable.server.broadcast("permissions:#{workspace_id}", { type: "permissions" })
  end

  def subscribed
    @file_id = params[:file]
    return reject unless @file_id.is_a?(Integer) && (params[:team].nil? || params[:team].is_a?(Integer))
    return reject unless allowed?

    @peer = SecureRandom.uuid
    stream_from "permissions:#{@workspace_id}" do
      verify_access(notify: true)
    end
    stream_from "document:#{@file_id}", coder: ActiveSupport::JSON do |data|
      transmit(data) if @peer && data["peer"] != @peer
    end
    transmit({ type: "self", user: current_user.id, name: current_user.name })
  end

  def presence(data)
    return unless @peer && params[:team]
    now = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    # Socket frames can arrive in a burst after a stall. Keep the final point.
    @window, @count = now, 0 if !@window || now - @window >= 1
    return if (@count += 1) > 40
    sequence = data["sequence"]
    return unless sequence.is_a?(Integer) && sequence > (@sequence || 0)

    cursor = data["cursor"]
    return unless cursor.nil? || (cursor.is_a?(Array) && cursor.size == 2 && cursor.all? { |n| n.is_a?(Numeric) && n.abs <= 1e12 })

    page = data.fetch("pageId", "page-1")
    return unless page.is_a?(String) && page.match?(/\A[a-zA-Z0-9_-]{1,128}\z/)

    selection = data["selection"]
    return unless selection.is_a?(Array) && selection.size <= 100
    return unless selection.all? { |ids| ids.is_a?(Array) && ids.size.between?(1, 101) }
    return unless selection.sum(&:size) <= 200 && selection.flatten(1).all? { |id| id.is_a?(String) && id.bytesize.between?(1, 256) }

    paths = data.fetch("paths", [])
    return unless paths.is_a?(Array) && paths.size <= 32
    return unless paths.all? { |path| path.is_a?(String) && path.match?(/\A[MLCZ0-9eE+., -]+\z/) } && paths.sum(&:bytesize) <= 12_000

    @sequence = sequence
    hello = data["hello"] == true && !@joined
    @joined = true
    self.class.publish(@file_id, type: "presence", peer: @peer, sequence: sequence, user: current_user.id, name: current_user.name,
      pageId: page, cursor: cursor, selection: selection, paths: @writable ? paths : [], hello: hello)
  end

  def unsubscribed
    leave
  end

  private
    def allowed?
      user = User.find_by(id: current_user.id)
      return false unless user && user.authenticatable_salt == current_user.authenticatable_salt
      return false if user.local_profile? != current_user.local_profile?
      return false if user.local_profile? && InstanceSetting.current.mode != "personal"
      return false unless user.local_profile? || user.active_for_authentication?

      return false unless user.local_profile? || user.login_sessions.active.exists?(fingerprint: browser_session)

      if params[:team]
        return false unless InstanceSetting.current.mode == "team"

        membership = user.memberships.teams.find_by(workspace_id: params[:team])
        return false unless membership

        @workspace_id = membership.workspace_id
        access = TeamAccess.new(membership)
        file = membership.workspace.server_files.active.select(:id, :project_id, :restricted).find_by(id: @file_id)
        return false unless file

        role = access.file(file)
        @writable = access.editable?(role)
        role != "none"
      else
        workspace = user.personal_workspace
        @workspace_id = workspace.id
        workspace.server_files.active.exists?(@file_id)
      end
    end

    def verify_access(notify: false)
      return unless @peer

      if allowed?
        transmit({ type: "permissions" }) if notify
      else
        leave
        stop_all_streams
        transmit({ type: "revoked" })
      end
    end

    def leave
      peer, @peer = @peer, nil
      self.class.publish(@file_id, type: "leave", peer: peer) if peer && @joined
    end
end
