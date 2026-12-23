class AddInstanceAdministration < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :suspended_at, :datetime
    add_column :users, :session_version, :integer, null: false, default: 0
    add_column :users, :activation_pending, :boolean, null: false, default: false

    create_table :admin_events do |t|
      t.references :actor, null: false, foreign_key: { to_table: :users }
      t.string :operation, null: false
      t.string :subject
      t.datetime :created_at, null: false
    end
  end
end
