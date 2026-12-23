class AddAccountAccess < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :pending_approval, :boolean, null: false, default: false
    add_column :users, :verified_at, :datetime
    create_table :recovery_codes do |t|
      t.references :user, null: false, foreign_key: true
      t.string :digest, null: false
      t.index :digest, unique: true
    end
    create_table :invitations do |t|
      t.references :issuer, null: false, foreign_key: { to_table: :users }
      t.string :email
      t.string :digest, null: false
      t.datetime :expires_at, null: false
      t.datetime :used_at
      t.datetime :revoked_at
      t.timestamps
      t.index :digest, unique: true
    end
  end
end
