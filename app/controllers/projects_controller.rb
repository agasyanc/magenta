class ProjectsController < WorkspaceController
  after_action only: %i[destroy] do
    DocumentChannel.recheck(@workspace.id) if response.successful?
  end

  rescue_from ActiveRecord::RecordNotUnique, with: -> { head :conflict }

  def create
    require_project_editor!
    project = @workspace.projects.create!(name: params.expect(:name))
    render json: project, only: %i[id name], status: :created
  end

  def update
    project = projects.find(params[:id])
    require_project_editor!(project.id)
    project.update!(name: params.expect(:name))
    render json: project, only: %i[id name]
  end

  def destroy
    # The nullifying foreign key keeps files, including those in trash.
    project = projects.find(params[:id])
    require_project_editor!(project.id)
    # Removing a parent changes inherited permissions on all its children.
    if @access && project.server_files.exists? && !@access.standard_project?(project.id)
      require_owner!
    end
    project.destroy!
    head :no_content
  end
end
