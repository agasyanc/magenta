class RevisionAsset < ApplicationRecord
  belongs_to :server_file_version
  belongs_to :workspace_resource

  validate do
    unless workspace_resource.workspace_id == server_file_version.server_file.workspace_id
      errors.add(:workspace_resource, :invalid)
    end
  end
end
