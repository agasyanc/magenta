class WorkspaceController < ApplicationController
  class Forbidden < StandardError; end

  before_action :require_workspace
  rescue_from DocumentSnapshots::TooLarge, with: -> { head 413 }
  rescue_from SnapshotAssets::Corrupt, ActiveStorage::FileNotFoundError, with: ->(error) {
    Rails.error.report(error, handled: true)
    head :service_unavailable
  }
  rescue_from Forbidden, with: -> { head :forbidden }
  rescue_from ActiveRecord::StaleObjectError, with: -> { head :conflict }
  rescue_from ActiveRecord::RecordInvalid, with: -> { head :unprocessable_content }
  rescue_from ActiveRecord::RecordNotFound, with: -> { head :not_found }

  private
    def require_workspace
      expected = request.headers["X-Magenta-Workspace"]
      if (id = request.path_parameters[:team_id])
        raise Forbidden unless @account && @settings.mode == "team"

        membership = @account.memberships.teams.find_by!(workspace_id: id)
        raise Forbidden unless expected == membership.sync_key

        @workspace = membership.workspace
        @access = TeamAccess.new(membership)
      elsif !@workspace || (expected && expected != @workspace.sync_key)
        head :forbidden
      end
    end

    def projects
      @access ? @workspace.projects.where(id: @access.visible_projects) : @workspace.projects
    end

    def all_files
      @access ? @access.visible_files(@workspace.server_files) : @workspace.server_files
    end

    def files
      all_files.active
    end

    def require_editor!(record)
      raise Forbidden if @access && !@access.editable?(@access.file(record))
    end

    def require_project_editor!(id = nil)
      raise Forbidden if @access && !@access.editable?(@access.project(id))
    end

    def require_owner!
      raise Forbidden if @access && @access.base != "owner"
    end
end
