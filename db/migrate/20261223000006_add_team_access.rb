class AddTeamAccess < ActiveRecord::Migration[8.1]
  def change
    add_column :instance_settings, :team_creation, :string
    add_column :memberships, :limited, :boolean, null: false, default: false
    add_column :projects, :restricted, :boolean, null: false, default: false
    add_column :server_files, :restricted, :boolean, null: false, default: false
    add_reference :invitations, :workspace, foreign_key: { on_delete: :cascade }
    add_reference :invitations, :project, foreign_key: { on_delete: :cascade }
    add_reference :invitations, :server_file, foreign_key: { on_delete: :cascade }
    add_column :invitations, :role, :string

    create_table :access_rules do |t|
      t.references :membership, null: false, foreign_key: { on_delete: :cascade }
      t.references :project, foreign_key: { on_delete: :cascade }
      t.references :server_file, foreign_key: { on_delete: :cascade }
      t.string :role, null: false
      t.check_constraint "(project_id IS NULL) != (server_file_id IS NULL)", name: "one_resource"
      t.index [ :membership_id, :project_id ], unique: true
      t.index [ :membership_id, :server_file_id ], unique: true
    end

    create_table :team_favorites do |t|
      t.references :membership, null: false, foreign_key: { on_delete: :cascade }
      t.references :server_file, null: false, foreign_key: { on_delete: :cascade }
      t.index [ :membership_id, :server_file_id ], unique: true
    end
  end
end
