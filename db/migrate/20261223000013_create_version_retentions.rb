class CreateVersionRetentions < ActiveRecord::Migration[8.1]
  def change
    create_table :version_retentions do |t|
      t.boolean :enabled, null: false, default: false
      t.integer :all_hours, null: false, default: 24
      t.integer :hourly_days, null: false, default: 7
      t.integer :daily_days, null: false, default: 30
      t.json :last_run
      t.integer :lock_version, null: false, default: 0
      t.timestamps
    end
    add_column :workspace_resources, :unreferenced_at, :datetime
    add_index :workspace_resources, :unreferenced_at, where: "unreferenced_at IS NOT NULL"
  end
end
