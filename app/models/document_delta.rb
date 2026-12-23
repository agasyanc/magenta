# The client and server share an ordered collection format. Replacing an
# existing ID preserves its position. New IDs append unless order is supplied.
class DocumentDelta
  class Invalid < StandardError; end
  class Unsupported < StandardError; end

  COLLECTIONS = %w[objects assets].freeze

  def self.between(previous, current)
    base = new(previous)
    target = new(current)
    return unless base.document["id"] == target.document["id"]

    delta = {}
    COLLECTIONS.each do |key|
      before = base.index(key)
      after = target.index(key)
      change = {}
      removed = before.keys - after.keys
      changed = after.reject { |id, item| before[id] == item }
      change["remove"] = removed if removed.any?
      change["put"] = changed.values if changed.any?
      natural = (before.keys - removed) + (after.keys - before.keys)
      change["order"] = after.keys unless natural == after.keys
      delta[key] = change if change.any?
    end
    delta["timeline"] = target.document["timeline"] if base.document["timeline"] != target.document["timeline"]
    delta
  rescue Unsupported, Invalid
    nil
  end

  attr_reader :document

  def initialize(content)
    @document = JSON.parse(content)
    raise Unsupported unless document["version"] == 12
  end

  def index(key)
    by_id(document.fetch(key))
  end

  def apply(delta)
    raise Invalid unless delta.is_a?(Hash) && (delta.keys - COLLECTIONS - [ "timeline" ]).empty?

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
      order = ids(change.fetch("order", items.keys))
      raise Invalid unless order.size == items.size
      document[key] = order.map { |id| items.fetch(id) { raise Invalid } }
    end
    if delta.key?("timeline")
      timeline = delta["timeline"]
      raise Invalid unless timeline.nil? || timeline.is_a?(Hash)
      timeline ? document["timeline"] = timeline : document.delete("timeline")
    end
    validate_references
    JSON.generate(document)
  end

  private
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

    def validate_references
      assets = index("assets")
      objects = index("objects")
      raise Invalid if assets.keys.intersect?(objects.keys) || assets.key?(document["id"]) || objects.key?(document["id"])
      assets.each_value do |asset|
        raise Invalid unless asset["data"].is_a?(String) && asset["data"].present?
      end
      frames = {}
      objects.each_value do |item|
        raise Invalid unless %w[frame vector text image].include?(item["type"])
        raise Invalid if item["type"] == "image" && !assets.key?(item["assetId"])
        parent = item["parentId"]
        depth = parent ? frames.fetch(parent) { raise Invalid } + 1 : 0
        raise Invalid if depth > 128
        frames[item["id"]] = depth if item["type"] == "frame"
      end
    end
end
