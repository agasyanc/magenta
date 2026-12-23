class CreateLoginSessions < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :legacy_sessions_closed, :boolean, null: false, default: false
    create_table :login_sessions do |t|
      t.references :user, null: false, foreign_key: { on_delete: :cascade }
      t.string :fingerprint, null: false
      t.string :device, null: false
      t.datetime :last_active_at, null: false
      t.datetime :created_at, null: false
      t.datetime :revoked_at
      t.index [ :user_id, :fingerprint ], unique: true
    end
  end
end
