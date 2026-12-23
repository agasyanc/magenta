class InstanceSetting < ApplicationRecord
  DEFAULTS = { mode: "personal", team_creation: "everyone", registration: "invite", guest_access: true, guest_storage: false }.freeze
  OPTIONS = {
    team_creation: %w[everyone admins disabled],
    mode: %w[personal team], registration: %w[open invite approval closed],
    guest_access: [ true, false ], guest_storage: [ true, false ]
  }.freeze

  def self.current
    find_or_create_by!(id: 1)
  end

  OPTIONS.each do |key, choices|
    validates key, inclusion: { in: choices }, allow_nil: true

    define_method(key) do
      raw = ENV["MAGENTA_#{key.upcase}"]
      if raw
        choices.find(-> { raise ArgumentError, "Invalid MAGENTA_#{key.upcase}" }) { |value| value.to_s == raw }
      else
        self[key].nil? ? DEFAULTS.fetch(key) : self[key]
      end
    end
  end

  validates :trash_days, numericality: { only_integer: true, in: 1..36500 }

  def trash_days
    days = Integer(ENV.fetch("MAGENTA_TRASH_DAYS") { self[:trash_days] || 30 })
    raise ArgumentError, "Invalid MAGENTA_TRASH_DAYS" unless (1..36500).cover?(days)

    days
  end

  def guest_storage_for?(legacy:)
    guest_storage || (legacy && self[:guest_storage].nil? && !ENV.key?("MAGENTA_GUEST_STORAGE"))
  end

  def can_create_team?(user)
    mode == "team" && user.present? && (team_creation == "everyone" || (team_creation == "admins" && user.administrator?))
  end

  def registration_policy
    mode == "personal" ? "closed" : registration
  end
end
