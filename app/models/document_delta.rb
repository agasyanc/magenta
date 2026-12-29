# The client and server share an ordered collection format. Replacing an
# existing ID preserves its position. New IDs append unless order is supplied.
class DocumentDelta
  class Invalid < StandardError; end
  class Unsupported < StandardError; end

  MAX_VERSION = 35
  SYNC_VERSIONS = (12..MAX_VERSION).to_a.freeze
  ENVELOPE_PRESETS = %w[Arc Bulge Wave Flag Fish Perspective].freeze
  COLLECTIONS = %w[objects assets pages].freeze

  def self.between(previous, current)
    base = new(previous)
    target = new(current)
    return unless base.document["id"] == target.document["id"]

    delta = {}
    delta["version"] = target.document["version"] if base.document["version"] != target.document["version"]
    COLLECTIONS.each do |key|
      before = base.index(key)
      after = target.index(key)
      change = {}
      old_ids = before.keys
      new_ids = after.keys
      unless old_ids == new_ids
        removed = old_ids - new_ids
        change["remove"] = removed if removed.any?
        natural = (old_ids - removed) + (new_ids - old_ids)
        change["order"] = new_ids unless natural == new_ids
      end
      changed = after.filter_map { |id, item| item unless before[id] == item }
      change["put"] = changed if changed.any?
      delta[key] = change if change.any?
    end
    delta["library"] = target.document["library"] if base.document["library"] != target.document["library"]
    delta["timeline"] = target.document["timeline"] if base.document["timeline"] != target.document["timeline"]
    delta
  rescue Unsupported, Invalid
    nil
  end

  attr_reader :document

  def initialize(content)
    @document = content.is_a?(Hash) ? content : JSON.parse(content)
    raise Unsupported unless SYNC_VERSIONS.include?(document["version"])
  end

  def index(key)
    return {} if key == "pages" && document["version"] == 12

    by_id(document[key])
  end

  def apply(delta)
    raise Invalid unless delta.is_a?(Hash) && (delta.keys - COLLECTIONS - %w[timeline version library]).empty?

    COLLECTIONS.each do |key|
      next unless delta.key?(key)

      change = delta[key]
      raise Invalid unless change.is_a?(Hash) && (change.keys - %w[put remove order]).empty?

      items = index(key)
      removed = ids(change.fetch("remove", []))
      replacements = by_id(change.fetch("put", []))
      raise Invalid if removed.intersect?(replacements.keys)
      removed.each { |id| items.delete(id) { raise Invalid } }
      items.merge!(replacements)
      if change.key?("order")
        order = ids(change["order"])
        raise Invalid unless order.size == items.size
        document[key] = order.map { |id| items.fetch(id) { raise Invalid } }
      else
        document[key] = items.values
      end
    end
    if delta.key?("version")
      raise Invalid unless SYNC_VERSIONS.include?(delta["version"])
      raise Invalid if !delta.key?("pages") && [ document["version"], delta["version"] ].include?(12)

      document["version"] = delta["version"]
      document.delete("pages") if document["version"] == 12 && document["pages"].empty?
    end
    if delta.key?("library")
      delta["library"].nil? ? document.delete("library") : document["library"] = delta["library"]
    end
    if delta.key?("timeline")
      timeline = delta["timeline"]
      raise Invalid unless timeline.nil? || timeline.is_a?(Hash)
      timeline ? document["timeline"] = timeline : document.delete("timeline")
    end
    validate_references
    JSON.generate(document)
  end

  def validate_references
    objects = index("objects")
    pages = page_index
    assets = index("assets")
    raise Invalid if assets.keys.intersect?(objects.keys) || assets.key?(document["id"]) || objects.key?(document["id"])
    assets.each_value do |asset|
      raise Invalid unless asset["data"].is_a?(String) && asset["data"].present?
    end
    containers = {}
    components = {}
    styles = style_index
    variant_sets = {}
    operations = {}
    effects = {}
    objects.each_value do |item|
      raise Invalid unless %w[frame group vector text image].include?(item["type"])
      raise Invalid if item["type"] == "image" && !assets.key?(item["assetId"])
      raise Invalid unless pages ? pages.key?(item["pageId"]) : !item.key?("pageId")

      if item.key?("operation")
        raise Invalid unless document["version"] >= 25 && item["type"] == "group" && %w[Union Subtract Intersect Exclude].include?(item["operation"])
        raise Invalid if item.key?("maskId") || item.key?("instanceOf") || item.key?("component")
        operations[item["id"]] = 0
      end
      if item.key?("vectorEffect")
        validate_vector_effect(item)
        effects[item["id"]] = []
      end
      effects[item["parentId"]]&.push(item)
      if operations.key?(item["parentId"])
        paths = item["paths"]
        vector = item["type"] == "vector" && paths.is_a?(Array) && paths.any? && paths.all? { |path| path.is_a?(Hash) && path["closed"] == true }
        raise Invalid unless vector || item.key?("operation") || path_effect?(item)
        operations[item["parentId"]] += 1
      end
      validate_primitive(item) if item.key?("primitive")
      validate_corners(item) if item["type"] == "vector" && item.key?("paths")
      if item.key?("maskId") || item.key?("maskInverted")
        raise Invalid unless document["version"] >= 22 && item["type"] == "group" && !item.key?("instanceOf")
        raise Invalid unless item["maskId"].is_a?(String) && objects.dig(item["maskId"], "parentId") == item["id"]
        raise Invalid if item.key?("maskInverted") && item["maskInverted"] != true
      end
      validate_widths(item) if item["type"] == "vector" && item["paths"].is_a?(Array)
      validate_layer(item, pages) if item.key?("hidden") || item.key?("locked") || item.key?("layerName")
      parent = item["parentId"]
      depth = parent ? containers.fetch(parent) { raise Invalid } + 1 : 0
      raise Invalid if depth > 128 || (parent && objects[parent]["pageId"] != item["pageId"])
      if item["type"] == "group"
        name = item["name"]
        raise Invalid unless pages && name.is_a?(String) && name.present? && name.length <= 120
        raise Invalid unless item["rotation"].is_a?(Numeric) && item["rotation"].finite?
      end
      validate_component(item, objects, components) if item.key?("component") || item.key?("instanceOf")
      validate_links(item, styles) if item.key?("links")
      validate_grids(item) if item.key?("grids")
      validate_layout(item) if item.key?("layout") || item.key?("sizing")
      if item.key?("constraints")
        constraints = item["constraints"]
        raise Invalid unless document["version"] >= 18 && constraints.is_a?(Hash) && constraints.keys.sort == %w[x y]
        raise Invalid unless constraints.values.all? { |mode| %w[start end center stretch scale].include?(mode) }
      end
      validate_variant(item, variant_sets) if item.key?("variant")
      components[item["id"]] = components[parent] if components.key?(parent)
      containers[item["id"]] = depth if %w[frame group].include?(item["type"]) && !item.key?("instanceOf")
    end
    objects.each_value do |item|
      validate_overrides(item, objects, components, assets) if item.key?("overrides")
    end
    effects.each do |id, members|
      raise Invalid if members.empty?
      validate_blend_sources(members) if objects[id]["vectorEffect"]["kind"] == "blend"
      next unless path_effect?(objects[id])
      child = members.first
      raise Invalid unless members.one?
      next if child.key?("operation") || path_effect?(child)
      raise Invalid unless child["type"] == "vector"
      next if objects[id]["vectorEffect"]["kind"] != "offset"
      paths = child["paths"]
      raise Invalid unless paths.is_a?(Array) && paths.any? && paths.all? { |path| path.is_a?(Hash) && path["closed"] == true }
    end
    raise Invalid if operations.values.any? { |count| count < 2 }
    validate_component_graph(objects, components) if document["version"] >= 16
  end

  private
    # Count the largest possible branch at each nested instance. Repeated
    # references to one source share validation work, but each costs a draw.
    def validate_component_graph(objects, owners)
      slots = Hash.new { |hash, key| hash[key] = {} }
      sizes = Hash.new(0)
      objects.each_value do |item|
        owner = owners[item["id"]]
        sizes[owner] += 1 if owner && owner != item["id"]
        next unless item["instanceOf"]
        slots[owner][item["id"]] = Set[item["instanceOf"]] if owner
      end
      validate_swaps(objects, slots)
      active = Set.new
      memo = {}
      visit = lambda do |id|
        raise Invalid if active.include?(id) || active.size >= 32
        return memo[id] if memo.key?(id)

        active.add(id)
        depth = 1
        size = sizes[id]
        slots.fetch(id, {}).each_value do |choices|
          largest = 0
          choices.each do |child|
            levels, count = visit.call(child)
            depth = [ depth, levels + 1 ].max
            largest = [ largest, count ].max
          end
          size += largest
          raise Invalid if depth > 32 || size > 100_000
        end
        active.delete(id)
        memo[id] = [ depth, size ]
      end
      slots.each_key { |id| visit.call(id) }
    end

    # Resolve each address against the chosen branch, including swaps
    # inherited from intermediate instances. The outermost choice wins.
    def validate_swaps(objects, slots)
      swaps = {}
      objects.each_value do |item|
        next unless item["overrides"]
        changes = {}
        item["overrides"].each do |change|
          next unless change["path"].first == "instanceOf"
          changes[[ change["target"], *change["path"].drop(1) ]] = change["value"]
        end
        swaps[item["id"]] = changes if changes.any?
      end
      swaps.each do |id, changes|
        changes.each do |path, value|
          parent = objects[id]["instanceOf"]
          inherited = [ changes ]
          path.each_with_index do |child, index|
            choices = slots.fetch(parent, {})[child]
            raise Invalid unless choices
            if index == path.size - 1
              choices.add(value)
              break
            end
            source = objects[child]["instanceOf"]
            parent = source
            inherited.each_with_index do |overrides, level|
              replacement = overrides && overrides[path[level..index]]
              next unless replacement
              parent = replacement
              break
            end
            inherited << (parent == source ? swaps[child] : nil)
          end
        end
      end
    end

    def validate_variant(item, sets)
      variant = item["variant"]
      raise Invalid unless document["version"] >= 17 && item["component"] && variant.is_a?(Hash)
      id, name, properties = variant.values_at("setId", "name", "properties")
      raise Invalid unless variant_id?(id) && variant_label?(name) && properties.is_a?(Array) && properties.any?
      properties.each do |property|
        raise Invalid unless property.is_a?(Hash) && variant_id?(property["id"])
        raise Invalid unless variant_label?(property["name"]) && variant_label?(property["value"])
      end
      %w[id name].each do |key|
        raise Invalid unless properties.pluck(key).uniq.length == properties.length
      end
      schema = [ name, properties.map { |p| p.values_at("id", "name") } ]
      set = sets[id] ||= { schema: schema, values: Set.new }
      raise Invalid unless schema == set[:schema] && set[:values].add?(properties.pluck("value"))
    end

    def variant_id?(value)
      value.is_a?(String) && value.match?(/\A[a-zA-Z0-9_-]{1,128}\z/)
    end

    def variant_label?(value)
      value.is_a?(String) && value.present? && value.strip == value && value.length <= 120
    end

    def validate_component(item, objects, components)
      raise Invalid unless document["version"] >= 14 && item["type"] == "group"
      raise Invalid if components.key?(item["parentId"]) && (item["component"] || document["version"] < 16)
      if item.key?("component")
        raise Invalid unless item["component"] == true && !item.key?("instanceOf")
        components[item["id"]] = item["id"]
      else
        raise Invalid unless objects.dig(item["instanceOf"], "component") == true
        center = item["center"]
        raise Invalid unless center.is_a?(Hash) && %w[x y].all? { |key| center[key].is_a?(Numeric) && center[key].finite? }
        raise Invalid unless %w[width height].all? { |key| item[key].is_a?(Numeric) && item[key].finite? && item[key].positive? }
      end
    end

    def validate_overrides(instance, objects, components, assets)
      changes = instance["overrides"]
      raise Invalid unless document["version"] >= 15 && instance["instanceOf"] && changes.is_a?(Array) && changes.any?

      seen = Set.new
      changes.each do |change|
        raise Invalid unless change.is_a?(Hash) && change.keys.sort == %w[path target value]
        target, path, value = change.values_at("target", "path", "value")
        raise Invalid unless components[target] == instance["instanceOf"] && target != instance["instanceOf"]
        raise Invalid unless path.is_a?(Array) && path.all?(String) && seen.add?([ target, path ])

        if path.first == "instanceOf"
          raise Invalid if path.length > 32
          raise Invalid unless document["version"] >= 16 && objects[target]["instanceOf"] && objects.dig(value, "component") == true
        else
          validate_override_value(objects.fetch(target), path, value, assets)
        end
      end
    end

    def validate_override_value(item, path, value, assets)
      boolean = [ true, false ].include?(value)
      number = value.is_a?(Numeric) && value.finite?
      return if path == [ "hidden" ] && boolean

      case item["type"]
      when "text"
        return if path == [ "text" ] && value.is_a?(String)
        return if path == [ "color" ] && value.is_a?(String) && value.present?
        return if path == [ "family" ] && %w[Inter NotoSerif].include?(value)
        return if path == [ "align" ] && %w[Left Center Right].include?(value)
        return if path == [ "weight" ] && number && value.between?(100, 900)
        return if path == [ "italic" ] && boolean
        return if path == [ "tracking" ] && number
        return if path.size == 1 && %w[size leading].include?(path.first) && number && value >= 0.01
      when "frame"
        return if path == [ "color" ] && value.is_a?(String) && value.present?
        return if path == [ "clip" ] && boolean
      when "image"
        return if path == [ "assetId" ] && assets.key?(value)
      when "vector"
        raise Invalid unless path.first == "layer" && path[1].present?
        stack = item["appearance"] || [ item["fill"] ? { "id" => "fill" } : { "id" => "stroke", "kind" => "stroke" } ]
        raise Invalid unless stack.is_a?(Array)
        layer = stack.find { |entry| entry.is_a?(Hash) && entry["id"] == path[1] }
        raise Invalid unless layer

        property = path.drop(2)
        return if property == [ "visible" ] && boolean
        if layer["kind"] == "effect"
          return if property == [ "blur" ] && number && value >= 0
          raise Invalid if layer["type"] == "blur"
          return if property == [ "color" ] && value.is_a?(String) && value.present?
          return if property.size == 1 && %w[x y].include?(property.first) && number
          raise Invalid
        end
        return if property == [ "opacity" ] && number && value.between?(0, 1)
        return if property == [ "width" ] && layer["kind"] == "stroke" && number && value >= 0.01
        return if property == %w[texture asset] && layer["texture"] && assets.key?(value)
        return if property == [ "color" ] && !layer["gradient"] && !layer["texture"] && value.is_a?(String) && value.present?
        if property.size == 4 && property.first(2) == %w[gradient stop] && property.last == "color" && value.is_a?(String) && value.present?
          stops = layer["gradient"]["stops"] if layer["gradient"].is_a?(Hash)
          return if stops.is_a?(Array) && stops.any? { |s| s.is_a?(Hash) && s["id"] == property[2] }
        end
      end
      raise Invalid
    end

    def ids(values)
      raise Invalid unless values.is_a?(Array) && values.all? { |id| id.is_a?(String) && id.present? }
      raise Invalid unless values.uniq.size == values.size
      values
    end

    def by_id(items)
      raise Invalid unless items.is_a?(Array)
      result = {}
      items.each do |item|
        raise Invalid unless item.is_a?(Hash)
        id = item["id"]
        raise Invalid unless id.is_a?(String) && id.present? && !result.key?(id)
        result[id] = item
      end
      result
    end

    def style_index
      if document["version"] < 20
        raise Invalid if document.key?("library")
        return {}
      end
      return {} if document["version"] >= 21 && !document.key?("library")

      library = document["library"]
      raise Invalid unless library.is_a?(Hash) && %w[light dark].include?(library["theme"])
      names = Set.new
      by_id(library["entries"]).each_value do |style|
        raise Invalid unless variant_id?(style["id"]) && variant_label?(style["name"]) && names.add?([ style["kind"], style["name"] ])
        %w[light dark].each { |mode| validate_style_value(style["kind"], style[mode]) }
      end
    end

    def validate_style_value(kind, value)
      case kind
      when "color"
        raise Invalid unless value.is_a?(String) && value.present?
      when "number"
        raise Invalid unless value.is_a?(Numeric) && value.finite?
      when "typography"
        raise Invalid unless value.is_a?(Hash) && %w[Inter NotoSerif].include?(value["family"]) && [ true, false ].include?(value["bold"])
        raise Invalid unless value.values_at("size", "leading", "tracking").all? { |n| n.is_a?(Numeric) && n.finite? }
        raise Invalid unless value["size"].positive? && value["leading"].positive?
        { "weight" => 100..900, "fontWidth" => 62.5..100, "opticalSize" => 14..32 }.each do |key, range|
          raise Invalid if value.key?(key) && !range.cover?(value[key])
        end
        %w[italic kerning ligatures].each { |key| raise Invalid if value.key?(key) && ![ true, false ].include?(value[key]) }
      when "effects"
        raise Invalid unless value.is_a?(Array)
        value.each do |effect|
          raise Invalid unless effect.is_a?(Hash) && %w[shadow inner blur].include?(effect["type"])
          raise Invalid unless effect.values_at("x", "y", "blur").all? { |n| n.is_a?(Numeric) && n.finite? }
          raise Invalid unless effect["blur"] >= 0 && [ true, false ].include?(effect["visible"])
          validate_style_value("color", effect["color"])
        end
      else
        raise Invalid
      end
    end

    def validate_links(item, styles)
      links = item["links"]
      raise Invalid unless links.is_a?(Array) && links.any?
      paths = Set.new if links.size > 1
      links.each do |link|
        raise Invalid unless link.is_a?(Hash) && (style = styles[link["styleId"]])
        path = link["path"]
        raise Invalid unless path.is_a?(Array) && path.any? && path.all?(String) && (!paths || paths.add?(path))
        case style["kind"]
        when "typography"
          raise Invalid unless item["type"] == "text" && path == [ "typography" ]
        when "effects"
          raise Invalid unless item["type"] == "vector" && path == [ "effects" ]
        when "number", "color"
          if path.first == "layout"
            raise Invalid unless item["layout"] && path.size == 2 && %w[left right top bottom gap].include?(path.last)
            raise Invalid unless style["kind"] == "number" && style.values_at("light", "dark").all? { |n| n.between?(0, 1_000_000) }
          else
            raise Invalid unless (style["kind"] == "color") == (path.last == "color")
            # Both color values passed style_index. Only the target path
            # needs checking here. Numeric ranges depend on the target.
            validate_override_value(item, path, style["light"], {})
            validate_override_value(item, path, style["dark"], {}) unless style["kind"] == "color"
          end
        end
      end
    end

    def validate_layout(item)
      raise Invalid unless document["version"] >= 19
      if item.key?("layout")
        layout = item["layout"]
        raise Invalid unless item["type"] == "frame" && layout.is_a?(Hash) && layout.size == 8
        raise Invalid unless %w[horizontal vertical].include?(layout["direction"])
        raise Invalid unless layout.values_at("alignX", "alignY").all? { |n| [ 0, 0.5, 1 ].include?(n) }
        raise Invalid unless layout.values_at("gap", "left", "right", "top", "bottom").all? { |n| n.is_a?(Numeric) && n.between?(0, 1_000_000) }
      end
      if item.key?("sizing")
        sizing = item["sizing"]
        modes = %w[fixed fill]
        modes << "hug" if item["layout"] || item["type"] == "text"
        raise Invalid unless sizing.is_a?(Hash) && sizing.keys.sort == %w[x y] && (sizing.values - modes).empty?
      end
    end

    def validate_layer(item, pages)
      raise Invalid unless pages
      %w[hidden locked].each do |flag|
        raise Invalid if item.key?(flag) && ![ true, false ].include?(item[flag])
      end
      return unless item.key?("layerName")

      name = item["layerName"]
      raise Invalid if %w[frame group].include?(item["type"])
      raise Invalid unless name.is_a?(String) && name.present? && name.length <= 120
    end

    def path_effect?(item)
      %w[offset outline envelope].include?(item.dig("vectorEffect", "kind"))
    end

    def mesh_fields(item, effect)
      rows = columns = 3
      size = []
      if effect.key?("columns") || effect.key?("rows")
        raise Invalid unless document["version"] >= 29
        size = %w[rows columns]
        rows, columns = effect.values_at(*size)
        raise Invalid unless [ rows, columns ].all? { |n| n.is_a?(Integer) && n.between?(2, 9) }
      end
      points = []
      handles = []
      (rows * columns).times do |index|
        points.push("x#{index}", "y#{index}")
        next if document["version"] < 29

        directions = []
        directions << "L" if index % columns != 0
        directions << "R" if index % columns < columns - 1
        directions << "U" if index >= columns
        directions << "D" if index < (rows - 1) * columns
        directions.each { |side| handles.push("x#{side}#{index}", "y#{side}#{index}") }
      end
      allowed = points + handles
      if document["version"] >= 30
        allowed += %w[preset intensity]
        size += %w[preset intensity] if effect.key?("preset") || effect.key?("intensity")
      end
      Array(item["tracks"]).each do |track|
        path = track["path"] if track.is_a?(Hash)
        next unless path.is_a?(Array) && path.first == "vectorEffect"
        raise Invalid unless path.size == 2 && allowed.include?(path.last)
        if %w[preset intensity].include?(path.last)
          raise Invalid unless track["keys"].is_a?(Array) && track["keys"].any?
          track["keys"].each do |key|
            raise Invalid unless key.is_a?(Hash)
            validate_preset_field(path.last, key["value"], animated: true)
          end
        end
      end
      points + size + (effect.keys & handles)
    end

    def validate_preset_field(key, value, animated: false)
      if key == "preset"
        raise Invalid unless ENVELOPE_PRESETS.include?(value) || (animated && value == "None")
      else
        raise Invalid unless value.is_a?(Numeric) && value.finite? && value.abs <= 100
      end
    end

    def validate_blend_sources(members)
      raise Invalid unless [ 2, 3 ].include?(members.size)
      contours = members.map do |child|
        paths = child["paths"]
        raise Invalid unless child["type"] == "vector" && paths.is_a?(Array) && paths.any?
        paths.map do |path|
          raise Invalid unless path.is_a?(Hash) && path["nodes"].is_a?(Array) && path["nodes"].size >= 2
          raise Invalid unless [ true, false ].include?(path["closed"])
          path["closed"]
        end
      end
      if contours.size == 3
        guides, contours = contours.partition { |paths| paths == [ false ] }
        raise Invalid unless guides.one? && contours.all?(&:all?)
      end
      raise Invalid unless contours.first == contours.last
    end

    BLEND_OPTIONS = %w[reverseSpine rotationOffset alignToPath byDistance spacing easeX1 easeY1 easeX2 easeY2].freeze

    def validate_blend_option(name, value)
      raise Invalid unless document["version"] >= (name == "alignToPath" ? 32 : 33)
      raise Invalid if %w[reverseSpine rotationOffset].include?(name) && document["version"] < 34
      if %w[alignToPath byDistance reverseSpine].include?(name)
        raise Invalid unless [ true, false ].include?(value)
      else
        range = { "spacing" => (0.01..1_000_000), "rotationOffset" => (-360..360) }.fetch(name, 0..1)
        raise Invalid unless value.is_a?(Numeric) && range.cover?(value)
      end
    end

    def validate_blend_options(item, effect)
      effect.slice(*BLEND_OPTIONS).each { |name, value| validate_blend_option(name, value) }
      Array(item["tracks"]).each do |track|
        next unless track.is_a?(Hash) && track["path"].is_a?(Array)
        path = track["path"]
        next unless path.first == "vectorEffect" && BLEND_OPTIONS.include?(path[1])
        keys = track["keys"]
        raise Invalid unless path.size == 2 && keys.is_a?(Array) && keys.any?
        keys.each do |key|
          raise Invalid unless key.is_a?(Hash)
          validate_blend_option(path.last, key["value"])
        end
      end
    end

    def validate_vector_effect(item)
      raise Invalid unless document["version"] >= 26 && item["type"] == "group"
      raise Invalid if %w[operation component instanceOf maskId].any? { |key| item.key?(key) }
      effect = item["vectorEffect"]
      raise Invalid unless effect.is_a?(Hash)
      fields = { "offset" => %w[distance], "outline" => %w[width], "mirror" => %w[axis angle],
        "repeat" => %w[count x y], "radial" => %w[count x y sweep] }[effect["kind"]]
      if effect["kind"] == "blend"
        raise Invalid unless document["version"] >= 31 && effect["steps"].is_a?(Integer) && effect["steps"].between?(1, 128)
        validate_blend_options(item, effect)
        effect = effect.except(*BLEND_OPTIONS)
        fields = %w[steps x1 y1 x2 y2]
      end
      if %w[envelope surfaceEnvelope].include?(effect["kind"])
        raise Invalid unless document["version"] >= (effect["kind"] == "envelope" ? 27 : 28)
        fields = mesh_fields(item, effect)
      end
      raise Invalid unless fields && effect.size == fields.size + 1
      fields.each do |key|
        value = effect[key]
        next validate_preset_field(key, value) if %w[preset intensity].include?(key)
        raise Invalid unless value.is_a?(Numeric) && value.finite? && value.abs <= 1_000_000
        raise Invalid if key == "count" && !(value.is_a?(Integer) && value.between?(2, 128))
        raise Invalid if key == "width" && value.negative?
        raise Invalid if %w[angle sweep].include?(key) && value.abs > 360
      end
    end

    def validate_widths(item)
      ids = nil
      item["paths"].each do |path|
        next unless path.is_a?(Hash) && path.key?("widths")
        ids ||= Set.new
        samples = path["widths"]
        raise Invalid unless document["version"] >= 35 && samples.is_a?(Array) && samples.length.between?(1, 1024)
        previous = -1
        samples.each do |sample|
          raise Invalid unless sample.is_a?(Hash) && sample["id"].is_a?(String) && sample["id"].present? && ids.add?(sample["id"])
          at = sample["at"]
          raise Invalid unless at.is_a?(Numeric) && at.between?(0, 1) && at > previous
          raise Invalid unless sample.values_at("left", "right").all? { |n| n.is_a?(Numeric) && n.between?(0, 1000) }
          previous = at
        end
      end
      return unless item["tracks"]

      channels = Set.new
      Array(item["tracks"]).each do |track|
        next unless track.is_a?(Hash) && track["path"].is_a?(Array) && track["path"].first == "widthPoint"
        address = track["path"]
        raise Invalid unless address.size == 3 && ids&.include?(address[1]) && %w[at left right].include?(address[2]) && channels.add?(address)
        limit = address[2] == "at" ? 1 : 1000
        keys = track["keys"]
        raise Invalid unless keys.is_a?(Array) && keys.any?
        keys.each do |key|
          raise Invalid unless key.is_a?(Hash) && key["time"].is_a?(Numeric) && key["time"].finite? && key["time"] >= 0
          raise Invalid unless key["value"].is_a?(Numeric) && key["value"].between?(0, limit)
        end
      end
    end

    def validate_primitive(item)
      spec = item["primitive"]
      raise Invalid unless document["version"] >= 24 && item["type"] == "vector" && spec.is_a?(Hash)
      fields = { "ellipse" => %w[start sweep inner], "star" => %w[sides inner], "polygon" => %w[sides],
        "line" => [], "arrow" => %w[head shaft], "path" => [] }[spec["kind"]]
      raise Invalid unless fields && spec.keys.sort == (fields + [ "kind" ]).sort
      ranges = { "start" => -360..360, "sweep" => 1..360, "inner" => 0..99, "sides" => 3..100, "head" => 1..95, "shaft" => 1..99 }
      fields.each do |field|
        value = spec[field]
        raise Invalid unless value.is_a?(Numeric) && ranges[field].cover?(value)
        raise Invalid if field == "sides" && value != value.to_i
      end
    end

    def validate_corners(item)
      raise Invalid unless item["paths"].is_a?(Array)
      item["paths"].each do |path|
        raise Invalid unless path.is_a?(Hash) && path["nodes"].is_a?(Array)
        path["nodes"].each do |node|
          raise Invalid unless node.is_a?(Hash)
          next unless node.key?("radius") || node.key?("smoothing")

          raise Invalid unless document["version"] >= 23
          radius = node.fetch("radius", 0)
          smoothing = node.fetch("smoothing", 0)
          raise Invalid unless radius.is_a?(Numeric) && radius.between?(0, 1_000_000)
          raise Invalid unless smoothing.is_a?(Numeric) && smoothing.between?(0, 1)
        end
      end
    end

    def validate_grids(item)
      raise Invalid unless document["version"] >= 21 && item["type"] == "frame"
      grids = by_id(item["grids"])
      raise Invalid if grids.empty?
      grids.each do |id, grid|
        raise Invalid unless variant_id?(id) && %w[columns rows square].include?(grid["kind"])
        raise Invalid unless grid["count"].is_a?(Integer) && grid["count"].between?(1, 256)
        raise Invalid unless grid.values_at("margin", "gutter", "size").all? { |n| n.is_a?(Numeric) && n.between?(0, 1_000_000) }
        raise Invalid unless grid["size"] >= 1 && [ true, false ].include?(grid["visible"])
        validate_style_value("color", grid["color"])
      end
    end

    def validate_guides(page)
      guides = by_id(page["guides"])
      raise Invalid unless document["version"] >= 21 && guides.any?
      guides.each do |id, guide|
        raise Invalid unless variant_id?(id) && %w[x y].include?(guide["axis"])
        raise Invalid unless guide["position"].is_a?(Numeric) && guide["position"].finite?
      end
    end

    def page_index
      return if document["version"] == 12 && !document.key?("pages")

      raise Invalid unless document["version"] >= 13 && !document.key?("timeline")
      pages = by_id(document["pages"])
      raise Invalid if pages.empty?
      pages.each do |id, page|
        raise Invalid unless id.match?(/\A[a-zA-Z0-9_-]{1,128}\z/)
        name = page["name"]
        raise Invalid unless name.is_a?(String) && name.present? && name.length <= 120
        validate_guides(page) if page.key?("guides")
        next unless page.key?("timeline")

        clock = page["timeline"]
        raise Invalid unless clock.is_a?(Hash) && clock["duration"].is_a?(Numeric) && clock["duration"].between?(0.1, 86_400)
        raise Invalid unless clock["fps"].is_a?(Integer) && clock["fps"].between?(1, 240) && [ true, false ].include?(clock["loop"])
      end
      pages
    end
end
