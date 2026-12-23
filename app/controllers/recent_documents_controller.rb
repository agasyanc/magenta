class RecentDocumentsController < WorkspaceController
  before_action do
    raise Forbidden unless @account && request.headers["X-Magenta-Workspace"] == (@access&.membership || @workspace).sync_key
  end

  def index
    render json: RecentDocument.for_account(@account, @workspace, teams: @settings.mode == "team")
  end

  def create
    file = files.select(:id).find(params[:id])
    RecentDocument.record!(member, file)
    head :no_content
  end

  def destroy
    RecentDocument.where(membership_id: member.id, server_file_id: params[:id]).delete_all
    head :no_content
  end

  private
    def member
      @access&.membership || @account.memberships.find_by!(workspace_id: @workspace.id)
    end
end
