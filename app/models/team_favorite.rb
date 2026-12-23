class TeamFavorite < ApplicationRecord
  belongs_to :membership
  belongs_to :server_file, foreign_key: :server_file_id, primary_key: :id
end
