class StyleLibrariesController < WorkspaceController
  before_action :require_member
  rescue_from PublishStyles::Invalid, with: -> { head :unprocessable_content }
  rescue_from ActiveRecord::RecordNotUnique, with: -> { head :conflict }

  SUMMARY = %i[number source_version name description created_at].freeze

  def index
    scope = StyleLibraryVersion.latest.where(style_library: libraries)
    render json: scope.select(:style_library_id, *SUMMARY).includes(:style_library)
      .order(created_at: :desc, id: :desc).map { |version| summary(version) }
  end

  def show
    record = library
    version = record.versions.find_by!(number: request.path_parameters[:number] || record.latest_number)
    render json: detail(version)
  end

  def versions
    scope = library.versions.select(:style_library_id, *SUMMARY).order(number: :desc)
    if params.key?(:before)
      return head :bad_request unless params[:before].to_s.match?(/\A[1-9]\d{0,17}\z/)

      scope = scope.where(number: ...params[:before].to_i)
    end
    render json: scope.limit(50).map { |version| summary(version) }
  end

  def create
    version = StyleLibrary.transaction do
      # Check grants in the same transaction that reads the saved revision.
      @access = TeamAccess.new(@access.membership.reload) if @access
      file = files.find(request.path_parameters[:server_file_id])
      require_editor!(file)
      PublishStyles.new(file).call(lock_version: params[:lock_version], base_version: params[:base_version],
        style_ids: params[:style_ids], name: params[:name], description: params.fetch(:description, ""))
    end
    render json: detail(version), status: :created
  end

  private
    def require_member
      raise Forbidden unless @account && @workspace.kind != "guest"
      raise Forbidden unless @access || request.headers["X-Magenta-Workspace"] == @workspace.sync_key
    end

    def libraries
      StyleLibrary.visible_in(@workspace, files)
    end

    def library
      libraries.find_by!(public_id: request.path_parameters[:id])
    end

    def summary(version)
      version.as_json(only: SUMMARY).merge(id: version.style_library.public_id,
        server_file_id: version.style_library.server_file_id)
    end

    def detail(version)
      summary(version).merge(entries: version.entries)
    end
end
