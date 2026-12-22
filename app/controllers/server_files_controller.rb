class ServerFilesController < ApplicationController
  before_action :require_workspace
  rescue_from ActiveRecord::StaleObjectError, with: -> { head :conflict }
  rescue_from ActiveRecord::RecordInvalid, with: -> { head :unprocessable_content }
  rescue_from ActiveRecord::RecordNotFound, with: -> { head :not_found }

  def index
    render json: files.select(:id, :name, :lock_version, :updated_at).order(updated_at: :desc)
  end

  def show
    render json: files.find(params[:id]), except: :owner_key
  end

  def create
    write files.new, :created
  end

  def update
    file = files.find(params[:id])
    return head :conflict unless params[:lock_version] == file.lock_version

    write file, :ok
  end

  private
    def require_workspace
      response.headers["Cache-Control"] = "private, no-store"
      head :forbidden unless cookies.encrypted[:magenta_workspace].present?
    end

    def files
      ServerFile.where(owner_key: cookies.encrypted[:magenta_workspace])
    end

    def write(file, status)
      content = params[:content]
      return head :bad_request unless content.is_a?(String) && params[:name].is_a?(String)
      return head 413 if content.bytesize > ServerFile::MAX_BYTES

      file.update!(name: params[:name].strip, content: content)
      render json: file, only: [ :id, :name, :lock_version, :updated_at ], status: status
    end
end
