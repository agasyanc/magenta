class AdminEvent < ApplicationRecord
  belongs_to :actor, class_name: "User"
end
