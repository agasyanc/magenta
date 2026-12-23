class Project < ApplicationRecord
  belongs_to :workspace
  has_many :server_files, foreign_key: :project_id
  normalizes :name, with: ->(name) { name.strip }
  validates :name, presence: true, length: { maximum: 80 }, uniqueness: { scope: :workspace_id }
end
