class VersionRetention < ApplicationRecord
  FIELDS = %i[enabled all_hours hourly_days daily_days].freeze

  validates :enabled, inclusion: { in: [ true, false ] }
  validates :all_hours, numericality: { only_integer: true, in: 1..87600 }
  validates :hourly_days, :daily_days, numericality: { only_integer: true, in: 1..36500 }
  validate :ordered_windows

  def self.current
    find_or_create_by!(id: 1)
  end

  def report
    attributes.slice(*FIELDS.map(&:to_s), "lock_version", "last_run")
  end

  def self.busy?
    ResourceMigrationRun.exists?(status: %w[queued running paused]) ||
      ServerBackup.list.any? { |backup| backup[:status] == "pending" }
  end

  private
    def ordered_windows
      return if errors.any?

      errors.add(:hourly_days, "must extend beyond the full history window") if hourly_days * 24 <= all_hours
      errors.add(:daily_days, "must exceed the hourly window") if daily_days <= hourly_days
    end
end
