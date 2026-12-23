class OrganizeDocuments < ActiveRecord::Migration[8.1]
  def change
    create_table :projects do |t|
      t.references :workspace, null: false, foreign_key: true
      t.string :name, null: false, collation: "NOCASE"
      t.timestamps
      t.index [ :workspace_id, :name ], unique: true
    end

    add_reference :server_files, :project, foreign_key: { on_delete: :nullify }
    add_column :server_files, :favorite, :boolean, null: false, default: false
    add_column :server_files, :trashed_at, :datetime
    add_index :server_files, :trashed_at
    add_column :instance_settings, :trash_days, :integer
  end
end
