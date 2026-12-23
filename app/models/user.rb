class User < ApplicationRecord
  devise :database_authenticatable, :validatable

  generates_token_for(:password_reset, expires_in: 30.minutes) { authenticatable_salt }
  generates_token_for(:verify_email, expires_in: 24.hours) { [ email, verified_at ] }
  has_many :login_sessions, dependent: :delete_all
  has_many :recovery_codes, dependent: :delete_all
  has_many :memberships, dependent: :restrict_with_exception
  has_many :workspaces, through: :memberships
  validates :role, inclusion: { in: %w[owner admin user] }
  validates :name, presence: true, length: { maximum: 80 }
  validates :email, length: { maximum: 254 }
  validate :credential_size

  after_create :create_personal_workspace
  after_update :invalidate_logins, if: -> { saved_change_to_encrypted_password? || saved_change_to_session_version? }

  def administrator?
    %w[owner admin].include?(role)
  end

  def self.local_owner
    find_or_create_by!(role: "owner") do |owner|
      owner.assign_attributes(local_profile: true, name: "Designer")
    end
  end

  def personal_workspace
    workspaces.find_by!(kind: "personal", memberships: { role: "owner" })
  end

  # Keep pre-migration sessions valid until the first suspension or role change.
  def authenticatable_salt
    session_version.zero? ? super : "#{super}:#{session_version}"
  end

  def active_for_authentication?
    !local_profile? && !pending_approval? && !activation_pending? && !suspended_at && super
  end

  private
    def credential_size
      errors.add(:password, "must be at most 72 bytes") if password && password.bytesize > 72
    end

    def invalidate_logins
      LoginSession.disconnect_after_commit(self, login_sessions.active.pluck(:fingerprint))
      login_sessions.delete_all
    end

    def email_required?
      !local_profile?
    end

    def password_required?
      !local_profile? && super
    end

    def create_personal_workspace
      memberships.create!(role: "owner", workspace: Workspace.create!(name: "Personal", kind: "personal"))
    end
end
