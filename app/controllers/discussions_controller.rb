class DiscussionsController < WorkspaceController
  before_action :load_file
  after_action except: :index do
    DocumentChannel.publish(@file.id, type: "comments") if response.successful?
  end

  def index
    threads = @file.discussions.order(:id).includes(comments: :user)
    render json: { writable: @writable, threads: threads.map { |thread| summary(thread) } }
  end

  def create
    anchor = params.expect(anchor: %i[kind pageId x y target u v a b originId axisId sideId]).to_h
    thread = @file.discussions.build(anchor: anchor)
    thread.comments.build(user: @account, body: message)
    thread.save!
    render json: summary(thread), status: :created
  end

  def reply
    thread = @file.discussions.find(params[:id])
    thread.with_lock do
      raise Forbidden if thread.resolved_at?

      thread.comments.create!(user: @account, body: message)
    end
    render json: summary(thread), status: :created
  end

  def update
    thread = @file.discussions.find(params[:id])
    return head :unprocessable_content unless [ true, false ].include?(params[:resolved])

    thread.update!(resolved_at: params[:resolved] ? Time.current : nil)
    render json: summary(thread)
  end

  private
    def load_file
      raise Forbidden unless @account

      @file = files.select(:id, :restricted, :project_id).find(params[:server_file_id])
      @writable = !@access || @access.file(@file) == "commenter" || @access.editable?(@access.file(@file))
      raise Forbidden unless action_name == "index" || @writable
    end

    def message
      params[:body].strip if params[:body].is_a?(String)
    end

    def summary(thread)
      {
        id: thread.id, anchor: thread.anchor, resolved: thread.resolved_at?,
        comments: thread.comments.map do |comment|
          { author: comment.user.name, body: comment.body, at: comment.created_at }
        end
      }
    end
end
