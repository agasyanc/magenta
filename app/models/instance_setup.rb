class InstanceSetup
  class Closed < StandardError; end
  class InvalidToken < StandardError; end
  class InvalidPolicy < StandardError; end

  FIELDS = %i[mode registration guest_access guest_storage].freeze

  def self.issue!
    token = SecureRandom.urlsafe_base64(32)
    settings = InstanceSetting.current
    InstanceSetting.transaction do
      settings.update!(setup_digest: Digest::SHA256.hexdigest(token), setup_expires_at: 30.minutes.from_now)
      raise Closed if User.exists?(role: "owner")
    end
    token
  end

  def initialize(settings)
    @settings = settings
  end

  def pending?
    @settings.setup_expires_at&.future? && !User.exists?(role: "owner")
  end

  def options(token)
    raise InvalidToken unless matching(token).exists?

    { values: FIELDS.index_with { |key| @settings.public_send(key) },
      managed: FIELDS.select { |key| managed?(key) }, mail: AccountMailer.enabled? }
  end

  def complete!(token, credentials, choices)
    # Claim the token with the first write. A concurrent setup cannot also
    # consume it, and validation failures roll back the claim and all settings.
    InstanceSetting.transaction do
      raise InvalidToken unless matching(token).update_all(setup_digest: nil, setup_expires_at: nil) == 1
      raise Closed if User.exists?(role: "owner")

      @settings.reload
      FIELDS.each do |key|
        next if managed?(key)

        value = choices[key]
        raise InvalidPolicy unless InstanceSetting::OPTIONS.fetch(key).include?(value)
        @settings[key] = value
      end
      @settings.registration = "closed" if @settings.mode == "personal" && !managed?(:registration)
      @settings.guest_storage = false unless @settings.guest_access || managed?(:guest_storage)
      @settings.save!
      owner = User.create!(name: credentials.fetch(:name).strip, email: credentials.fetch(:email),
        password: credentials.fetch(:password), role: "owner")
      [ owner, RecoveryCode.rotate!(owner) ]
    end
  end

  private
    def managed?(key)
      ENV.key?("MAGENTA_#{key.upcase}")
    end

    def matching(token)
      raise InvalidToken unless token.is_a?(String) && token.present?

      InstanceSetting.where(id: @settings.id, setup_digest: Digest::SHA256.hexdigest(token.strip))
        .where("setup_expires_at > ?", Time.current)
    end
end
