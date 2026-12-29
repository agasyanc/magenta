class StyleLibrary < ApplicationRecord
  belongs_to :workspace
  belongs_to :server_file, primary_key: :id
  has_many :versions, class_name: "StyleLibraryVersion", inverse_of: :style_library

  attribute :public_id, :string, default: -> { SecureRandom.uuid }
  attr_readonly :workspace_id, :server_file_id, :public_id

  def self.visible_in(workspace, files)
    where(workspace: workspace, server_file_id: files.select(:id))
  end
end
