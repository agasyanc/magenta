class CreateServerFiles < ActiveRecord::Migration[8.1]
  def change
    create_table :server_files do |t|
      t.string :owner_key, null: false
      t.string :name, null: false
      t.text :content, null: false
      t.integer :lock_version, null: false, default: 0
      t.timestamps
      t.index [ :owner_key, :updated_at ]
    end
  end
end
