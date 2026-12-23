class ServerFileVersionsController < WorkspaceController
  SUMMARY = %i[number label name created_at].freeze
  PAGE_SIZE = 50

  def index
    versions = file.versions.select(*SUMMARY).order(number: :desc)
    if params.key?(:before)
      return head :bad_request unless params[:before].to_s.match?(/\A\d{1,18}\z/)

      versions = versions.where(number: ...params[:before].to_i)
    end
    render json: versions.limit(PAGE_SIZE), only: SUMMARY
  end

  def show
    render json: version, only: SUMMARY + [ :content ]
  end

  def update
    require_editor!(file)
    label = params[:label]
    return head :bad_request unless label.is_a?(String)

    version.update!(label: label.strip.presence)
    render json: version, only: SUMMARY
  end

  def restore
    require_editor!(file)
    return head :conflict unless params[:lock_version] == file.lock_version
    return head :unprocessable_content unless version.number < file.lock_version

    # Even an identical older snapshot gets a distinct revision.
    file.content_will_change!
    file.update!(name: version.name, content: version.content)
    render json: file, only: %i[id name content lock_version updated_at]
  end

  private
    def file
      @file ||= (action_name == "restore" ? files : files.select(:id, :project_id, :restricted)).find(params[:server_file_id])
    end

    def version
      @version ||= file.versions.find_by!(number: params[:id])
    end
end
