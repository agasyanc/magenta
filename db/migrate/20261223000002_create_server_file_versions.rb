class CreateServerFileVersions < ActiveRecord::Migration[8.1]
  def change
    create_table :server_file_versions do |t|
      t.references :server_file, null: false, foreign_key: true, index: false
      t.integer :number, null: false
      t.string :label
      t.string :name, null: false
      t.text :content, null: false
      t.datetime :created_at, null: false
      t.index [ :server_file_id, :number ], unique: true
    end

    reversible do |dir|
      dir.up do
        execute <<~SQL
          INSERT INTO server_file_versions (server_file_id, number, name, content, created_at)
          SELECT id, lock_version, name, content, updated_at FROM server_files
        SQL
      end
    end
  end
end
