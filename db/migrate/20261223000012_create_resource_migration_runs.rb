class CreateResourceMigrationRuns < ActiveRecord::Migration[8.1]
  def change
    create_table :resource_migration_runs do |t|
      t.string :operation, null: false
      t.string :status, null: false
      t.string :token, null: false
      t.integer :cursor, default: 0, null: false
      t.integer :through_id, null: false
      t.integer :total, null: false
      t.integer :processed, default: 0, null: false
      t.json :counts, null: false, default: {}
      t.json :issues, null: false, default: []
      t.timestamps
    end
    add_index :resource_migration_runs, "(1)", unique: true,
      where: "status IN ('queued', 'running', 'paused')", name: "one_active_resource_migration"
  end
end
