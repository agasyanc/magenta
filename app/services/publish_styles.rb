class PublishStyles
  class Invalid < StandardError; end

  TYPE_FIELDS = %w[family bold size leading tracking weight fontWidth opticalSize italic kerning ligatures].freeze
  EFFECT_FIELDS = %w[type x y blur visible color].freeze

  def initialize(file)
    @file = file
  end

  def call(lock_version:, base_version:, style_ids:, name:, description:)
    raise Invalid unless style_ids.is_a?(Array) && style_ids.any? && style_ids.all?(String) && style_ids.uniq == style_ids
    raise Invalid unless name.is_a?(String) && description.is_a?(String)
    raise Invalid unless lock_version.is_a?(Integer) && base_version.is_a?(Integer) && base_version >= 0

    @file.with_lock do
      raise ActiveRecord::StaleObjectError unless @file.lock_version == lock_version && !@file.trashed_at

      library = StyleLibrary.find_or_initialize_by(workspace_id: @file.workspace_id, server_file_id: @file.id)
      raise ActiveRecord::StaleObjectError unless library.latest_number == base_version

      styles = @file.snapshots.styles.index_by { |entry| entry.fetch("id") }
      entries = style_ids.map { |id| project(styles.fetch(id) { raise Invalid }, library.public_id) }
      library.update!(latest_number: base_version + 1)
      library.versions.create!(number: library.latest_number, source_version: lock_version,
        name: name.strip, description: description.strip, entries: entries)
    end
  end

  private
    def project(style, library_id)
      raise Invalid if style.key?("source")

      # Scope identity to this publication lineage. A rename keeps links,
      # while a replacement of another type cannot inherit them.
      key = Digest::SHA256.hexdigest([ library_id, style.fetch("kind"), style.fetch("id") ].join("/"))
      entry = style.slice("name", "kind").merge("id" => key, "style_id" => style.fetch("id"))
      %w[light dark].each do |theme|
        value = style.fetch(theme)
        entry[theme] = case style["kind"]
        when "color" then color(value)
        when "number" then value
        when "typography" then value.slice(*TYPE_FIELDS)
        when "effects"
          value.map { |effect| effect.slice(*EFFECT_FIELDS).merge("color" => color(effect["color"])) }
        else raise Invalid
        end
      end
      entry
    end

    # Match the editor's hex and RGB channels. Never publish arbitrary
    # strings as CSS. Saved legacy documents only required a nonempty string.
    def color(value)
      raise Invalid unless value.is_a?(String) && value.bytesize <= 128

      text = value.strip
      return text if text.match?(/\A#(?:\h{3,4}|\h{6}|\h{8})\z/)

      match = /\Argba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*(?:[,\/]\s*([\d.]+)(%?)\s*)?\)\z/i.match(text)
      raise Invalid unless match && match.captures.first(3).all? { |s| s.match?(/\A\d+(?:\.0*)?\z/) && s.to_i <= 255 }
      if match[4]
        alpha = Float(match[4], exception: false)
        raise Invalid unless alpha && alpha.between?(0, match[5] == "%" ? 100 : 1)
      end
      text
    end
end
