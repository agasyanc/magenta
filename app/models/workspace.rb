class Workspace < ApplicationRecord
  has_many :memberships, dependent: :restrict_with_exception
  has_many :users, through: :memberships
  has_many :invitations
  has_many :projects, dependent: :restrict_with_exception
  has_many :workspace_resources, dependent: :destroy
  has_many :server_files, foreign_key: :workspace_id, dependent: :restrict_with_exception
  attribute :sync_key, :string, default: -> { SecureRandom.hex(32) }

  validates :name, length: { maximum: 80 }
  validates :kind, inclusion: { in: %w[personal guest team] }
  validates :name, :sync_key, presence: true
end
