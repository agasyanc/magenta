class CreateStyleLibraries < ActiveRecord::Migration[8.1]
  def change
    create_table :style_libraries do |t|
      t.references :workspace, null: false, foreign_key: { on_delete: :cascade }
      t.references :server_file, null: false, index: { unique: true }, foreign_key: { on_delete: :cascade }
      t.string :public_id, null: false, index: { unique: true }
      t.integer :latest_number, null: false, default: 0
      t.timestamps
    end

    create_table :style_library_versions do |t|
      t.references :style_library, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.integer :number, null: false
      t.integer :source_version, null: false
      t.string :name, null: false
      t.text :description, null: false
      t.json :entries, null: false
      t.datetime :created_at, null: false
      t.index [ :style_library_id, :number ], unique: true
      t.check_constraint "number > 0 AND source_version >= 0"
    end
  end
end
