class Comment < ApplicationRecord
  belongs_to :discussion
  belongs_to :user
  validates :body, presence: true, length: { maximum: 4000 }
end
