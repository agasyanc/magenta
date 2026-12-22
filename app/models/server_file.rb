class ServerFile < ApplicationRecord
  MAX_BYTES = 32.megabytes

  validates :owner_key, presence: true
  validates :name, presence: true, length: { maximum: 120 }
  validate :magenta_document, if: :will_save_change_to_content?

  private
    def magenta_document
      data = JSON.parse(content.to_s)
      return if data.is_a?(Hash) && data["format"] == "magenta" && (1..11).include?(data["version"]) &&
        data["id"].is_a?(String) && data["id"].present? && data["name"].is_a?(String) &&
        data["objects"].is_a?(Array) && data["assets"].is_a?(Array)

      errors.add(:content, :invalid)
    rescue JSON::ParserError
      errors.add(:content, :invalid)
    end
end
