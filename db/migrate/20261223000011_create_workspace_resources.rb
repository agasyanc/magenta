class CreateWorkspaceResources < ActiveRecord::Migration[8.1]
  def change
    create_table :workspace_resources do |t|
      t.references :workspace, null: false, foreign_key: true, index: false
      t.references :blob, null: false, foreign_key: { to_table: :active_storage_blobs }, index: { unique: true }
      t.string :digest, null: false
      t.timestamps
      t.index [ :workspace_id, :digest ], unique: true
    end

    create_table :revision_assets do |t|
      t.references :server_file_version, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.references :workspace_resource, null: false, foreign_key: true
      t.string :asset_id, null: false
      t.integer :insertion_offset, null: false
      t.index [ :server_file_version_id, :asset_id ], unique: true
      t.index [ :server_file_version_id, :insertion_offset ], unique: true
    end

    # NULL denotes the original, self-contained representation.
    add_column :server_files, :portable_digest, :string
    add_column :server_file_versions, :portable_digest, :string
  end
end
