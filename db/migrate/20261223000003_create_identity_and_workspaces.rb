class CreateIdentityAndWorkspaces < ActiveRecord::Migration[8.1]
  def up
    create_table :instance_settings do |t|
      t.string :mode
      t.string :registration
      t.boolean :guest_access
      t.boolean :guest_storage
      t.timestamps
      t.check_constraint "id = 1", name: "singleton_instance"
    end

    create_table :users do |t|
      t.string :email, collation: "NOCASE"
      t.string :encrypted_password, null: false, default: ""
      t.string :name, null: false
      t.string :role, null: false, default: "user"
      t.boolean :local_profile, null: false, default: false
      t.timestamps
      t.index :email, unique: true
      t.index :role, unique: true, where: "role = 'owner'"
      t.check_constraint "(local_profile AND role = 'owner' AND email IS NULL AND encrypted_password = '') OR
        (NOT local_profile AND email IS NOT NULL AND encrypted_password <> '')", name: "user_credentials"
    end

    create_table :workspaces do |t|
      t.string :kind, null: false
      t.string :name, null: false
      t.string :sync_key, null: false
      t.timestamps
      t.index :sync_key, unique: true
    end

    create_table :memberships do |t|
      t.references :user, null: false, foreign_key: true
      t.references :workspace, null: false, foreign_key: true
      t.string :role, null: false
      t.timestamps
      t.index [ :workspace_id, :user_id ], unique: true
      t.index :workspace_id, unique: true, where: "role = 'owner'", name: "one_workspace_owner"
    end

    add_reference :server_files, :workspace, foreign_key: true
    select_values("SELECT DISTINCT owner_key FROM server_files").each do |key|
      # Named binds keep both keys out of migration output and let Rails
      # filter them in the SQL log.
      sync_key = ActiveRecord::Relation::QueryAttribute.new("sync_key", Digest::SHA256.hexdigest(key), ActiveRecord::Type::String.new)
      owner_key = ActiveRecord::Relation::QueryAttribute.new("owner_key", key, ActiveRecord::Type::String.new)
      workspace = connection.exec_query(<<~SQL, "Create guest workspace", [ sync_key ])
        INSERT INTO workspaces (kind, name, sync_key, created_at, updated_at)
        VALUES ('guest', 'Guest', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING id
      SQL
      id = ActiveRecord::Relation::QueryAttribute.new("workspace_id", workspace.rows.first.first, ActiveRecord::Type::Integer.new)
      connection.exec_update("UPDATE server_files SET workspace_id = ? WHERE owner_key = ?", "Assign guest files", [ id, owner_key ])
    end
    change_column_null :server_files, :workspace_id, false
    remove_index :server_files, [ :owner_key, :creation_token ]
    remove_index :server_files, [ :owner_key, :updated_at ]
    remove_column :server_files, :owner_key
    add_index :server_files, [ :workspace_id, :creation_token ], unique: true
    add_index :server_files, [ :workspace_id, :updated_at ]
  end

  def down
    raise ActiveRecord::IrreversibleMigration, "Restore the pre-upgrade backup to recover original guest keys"
  end
end
