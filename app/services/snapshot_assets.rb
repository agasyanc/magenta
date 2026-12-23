require "base64"

# Remove only the original bytes. Preserve whitespace, numeric spelling,
# asset order and unknown fields so offline retries can compare exact bytes.
class SnapshotAssets
  class Corrupt < StandardError; end
  Entry = Data.define(:asset_id, :offset, :bytes)

  attr_reader :scene, :entries, :digest

  def self.extract(content, assets = JSON.parse(content).fetch("assets"))
    return if assets.empty?

    result = new(content, assets)
    result if result.digest
  end

  def initialize(content, assets)
    @scene = +"".b
    @entries = []
    cursor = 0
    source = content.b
    seen = Set.new
    assets.each do |asset|
      # Preserve unusual legacy encodings inline rather than normalizing them.
      return unless asset.is_a?(Hash) && asset["id"].is_a?(String) && asset["id"].present? && seen.add?(asset["id"])

      data = asset["data"]
      return unless data.is_a?(String) && data.present? && data.ascii_only?

      match = /"data"\s*:\s*"/.match(source, cursor)
      return unless match

      start = match.end(0)
      return unless source.byteslice(start, data.bytesize) == data && source.getbyte(start + data.bytesize) == 34

      @scene << source.byteslice(cursor...start)
      @entries << Entry.new(asset["id"], @scene.bytesize, Base64.strict_decode64(data))
      cursor = start + data.bytesize
    end
    @scene << source.byteslice(cursor..)
    @scene.force_encoding(content.encoding)
    # A data field elsewhere in the drawing must never be treated as an asset.
    return unless JSON.parse(@scene)["assets"] == assets.map { |asset| asset.merge("data" => "") }

    @digest = Digest::SHA256.hexdigest(content)
  rescue ArgumentError, JSON::ParserError
    # Invalid or escaped Base64 can remain in older inline documents.
  end

  def bind!(version, workspace_id)
    entries.each do |entry|
      resource = WorkspaceResource.store!(workspace_id, entry.bytes)
      version.revision_assets.create!(asset_id: entry.asset_id, insertion_offset: entry.offset, workspace_resource: resource)
    end
  end

  def self.expand(scene, digest, entries)
    result = +"".b
    cursor = 0
    entries.each do |entry|
      raise Corrupt unless entry.offset.between?(cursor, scene.bytesize)

      result << scene.byteslice(cursor...entry.offset).b << Base64.strict_encode64(entry.bytes)
      cursor = entry.offset
    end
    result << scene.byteslice(cursor..).b
    raise Corrupt unless Digest::SHA256.hexdigest(result) == digest

    result.force_encoding(scene.encoding)
  end
end
