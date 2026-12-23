class ServerFileVersion < ApplicationRecord
  belongs_to :server_file, foreign_key: :server_file_id, primary_key: :id, inverse_of: :versions
  has_many :revision_assets
  attr_readonly :server_file_id, :number, :name, :content, :portable_digest, :created_at

  validates :label, length: { maximum: 120 }
end
