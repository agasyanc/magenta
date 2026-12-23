class ServerFileVersion < ApplicationRecord
  belongs_to :server_file, foreign_key: :server_file_id, primary_key: :id, inverse_of: :versions
  attr_readonly :server_file_id, :number, :name, :content, :created_at

  validates :label, length: { maximum: 120 }
end
