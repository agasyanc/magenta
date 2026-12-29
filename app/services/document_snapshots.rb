# The caller scopes the file and authorizes the operation. Only portable
# document bytes cross this boundary, regardless of the storage encoding.
class DocumentSnapshots
  class TooLarge < StandardError; end
  class InvalidRestore < StandardError; end

  def initialize(file)
    @file = file
  end

  def read
    return @file.content unless @file.portable_digest

    read_version(@file.versions.find_by!(number: @file.lock_version))
  end

  # Asset extraction only removes image bytes. The saved library is
  # identical in both storage formats and needs no blob downloads.
  def styles
    JSON.parse(@file.content).dig("library", "entries") || []
  end

  def read_version(version)
    expand_version(version, {})
  end

  private def expand_version(version, originals)
    raise ActiveRecord::RecordNotFound unless @file.persisted? && version.server_file_id == @file.id

    return version.content unless version.portable_digest

    entries = version.revision_assets.includes(workspace_resource: :blob).order(:insertion_offset).map do |binding|
      resource = binding.workspace_resource
      raise SnapshotAssets::Corrupt unless resource.workspace_id == @file.workspace_id

      bytes = originals[resource.id] ||= resource.download
      SnapshotAssets::Entry.new(binding.asset_id, binding.insertion_offset, bytes)
    end
    SnapshotAssets.expand(version.content, version.portable_digest, entries)
  end

  def matches?(name:, content:)
    @file.name == name && read == content
  end

  def changes_since(number)
    return unless number < @file.lock_version

    previous = @file.versions.find_by(number: number)
    return unless previous

    # Compare both revisions with a request-local resource cache. Each
    # expansion still checks workspace ownership and its portable digest.
    originals = {}
    base = expand_version(previous, originals)
    current = if @file.portable_digest
      expand_version(@file.versions.find_by!(number: @file.lock_version), originals)
    else
      @file.content
    end
    DocumentDelta.between(base, current)
  end

  def write!(name:, content:, force_revision: false)
    raise TooLarge if content.bytesize > ServerFile::MAX_BYTES

    @file.content_will_change! if force_revision
    @file.update!(name: name, content: content)
  end

  def rename!(name)
    write!(name: name, content: JSON.parse(read).merge("name" => name).to_json)
  end

  def apply_delta!(delta)
    write!(name: @file.name, content: DocumentDelta.new(read).apply(delta))
  end

  def restore!(version)
    content = read_version(version)
    raise InvalidRestore unless version.number < @file.lock_version

    # An explicit restore creates a revision even for byte-identical content.
    write!(name: version.name, content: content, force_revision: true)
  end

  # Wrap direct Active Record saves as well as requests. Validation sees
  # portable bytes, and the head, revision and references commit together.
  def persist!(validated_assets: nil)
    previous = @file.lock_version
    changed = @file.will_save_change_to_content?
    if changed
      assets = validated_assets ? SnapshotAssets.extract(@file.content, validated_assets) : SnapshotAssets.extract(@file.content)
      @file.content = assets.scene if assets
      # A concurrent backfill can change the encoding without advancing
      # the editor lock. Explicitly clear any digest on a new inline write.
      @file.portable_digest_will_change! if @file.persisted? && !assets
      @file.portable_digest = assets&.digest
    end
    result = yield
    return result unless result && (@file.saved_change_to_id? || @file.saved_change_to_lock_version?)

    # A name-only save must copy the persisted representation, even if
    # this instance was loaded before the previous revision was migrated.
    source = changed ? @file : @file.versions.find_by!(number: previous)
    version = @file.versions.create!(number: @file.lock_version, name: @file.name,
      content: source.content, portable_digest: source.portable_digest, created_at: @file.updated_at)
    if assets
      assets.bind!(version, @file.workspace_id)
    elsif source.portable_digest
      source.revision_assets.each do |binding|
        version.revision_assets.create!(binding.attributes.slice("asset_id", "insertion_offset", "workspace_resource_id"))
      end
    end
    result
  end
end
