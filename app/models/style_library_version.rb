class StyleLibraryVersion < ApplicationRecord
  belongs_to :style_library, inverse_of: :versions
  validates :name, presence: true, length: { maximum: 120 }
  validates :description, length: { maximum: 2000 }
  validates :entries, presence: true

  scope :latest, -> { joins(:style_library).where("style_library_versions.number = style_libraries.latest_number") }

  # Purging the source cascades through the foreign keys. Document revision
  # retention and edits to the library never rewrite a published version.
  def readonly?
    persisted? || super
  end
end
