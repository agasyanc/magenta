class Discussion < ApplicationRecord
  belongs_to :server_file, foreign_key: :server_file_id, primary_key: :id
  has_many :comments, -> { order(:id) }
  validate :valid_anchor

  private
    def valid_anchor
      valid = anchor.values.all? { |v| v.is_a?(Numeric) || (v.is_a?(String) && v.size <= 256) }
      valid &&= %w[canvas object frame].include?(anchor["kind"])
      keys = %w[x y]
      unless anchor["kind"] == "canvas"
        keys += %w[u v]
        valid &&= %w[a b].all? { |key| anchor[key].is_a?(Integer) && anchor[key].between?(0, 10_000_000) }
        id = anchor["target"]
        valid &&= id.is_a?(String) && id.present? && id.size <= 256
      end
      valid &&= keys.all? { |key| anchor[key].is_a?(Numeric) && anchor[key].abs <= 1e12 }
      errors.add(:anchor, :invalid) unless valid
    end
end
