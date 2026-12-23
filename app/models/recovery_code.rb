class RecoveryCode < ApplicationRecord
  belongs_to :user

  def self.rotate!(user)
    transaction do
      user.recovery_codes.delete_all
      Array.new(5) do
        code = SecureRandom.hex(16).scan(/.{8}/).join("-")
        create!(user: user, digest: Digest::SHA256.hexdigest(code))
        code
      end
    end
  end

  def self.consume!(user, code)
    raise ActiveRecord::RecordNotFound unless user.recovery_codes.where(digest: Digest::SHA256.hexdigest(code)).delete_all == 1
  end
end
