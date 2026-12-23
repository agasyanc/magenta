# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_23_000009) do
  create_table "access_rules", force: :cascade do |t|
    t.integer "membership_id", null: false
    t.integer "project_id"
    t.integer "server_file_id"
    t.string "role", null: false
    t.index ["membership_id", "project_id"], name: "index_access_rules_on_membership_id_and_project_id", unique: true
    t.index ["membership_id", "server_file_id"], name: "index_access_rules_on_membership_id_and_server_file_id", unique: true
    t.index ["membership_id"], name: "index_access_rules_on_membership_id"
    t.index ["project_id"], name: "index_access_rules_on_project_id"
    t.index ["server_file_id"], name: "index_access_rules_on_server_file_id"
    t.check_constraint "(project_id IS NULL) != (server_file_id IS NULL)", name: "one_resource"
  end

  create_table "admin_events", force: :cascade do |t|
    t.integer "actor_id", null: false
    t.string "operation", null: false
    t.string "subject"
    t.datetime "created_at", null: false
    t.index ["actor_id"], name: "index_admin_events_on_actor_id"
  end

  create_table "comments", force: :cascade do |t|
    t.integer "discussion_id", null: false
    t.integer "user_id", null: false
    t.text "body", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["discussion_id"], name: "index_comments_on_discussion_id"
    t.index ["user_id"], name: "index_comments_on_user_id"
  end

  create_table "discussions", force: :cascade do |t|
    t.integer "server_file_id", null: false
    t.json "anchor", null: false
    t.datetime "resolved_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["server_file_id"], name: "index_discussions_on_server_file_id"
  end

  create_table "instance_settings", force: :cascade do |t|
    t.string "mode"
    t.string "registration"
    t.boolean "guest_access"
    t.boolean "guest_storage"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "trash_days"
    t.string "team_creation"
    t.string "setup_digest"
    t.datetime "setup_expires_at"
    t.check_constraint "id = 1", name: "singleton_instance"
  end

  create_table "invitations", force: :cascade do |t|
    t.integer "issuer_id", null: false
    t.string "email"
    t.string "digest", null: false
    t.datetime "expires_at", null: false
    t.datetime "used_at"
    t.datetime "revoked_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "workspace_id"
    t.integer "project_id"
    t.integer "server_file_id"
    t.string "role"
    t.index ["digest"], name: "index_invitations_on_digest", unique: true
    t.index ["issuer_id"], name: "index_invitations_on_issuer_id"
    t.index ["project_id"], name: "index_invitations_on_project_id"
    t.index ["server_file_id"], name: "index_invitations_on_server_file_id"
    t.index ["workspace_id"], name: "index_invitations_on_workspace_id"
  end

  create_table "memberships", force: :cascade do |t|
    t.integer "user_id", null: false
    t.integer "workspace_id", null: false
    t.string "role", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.boolean "limited", default: false, null: false
    t.index ["user_id"], name: "index_memberships_on_user_id"
    t.index ["workspace_id", "user_id"], name: "index_memberships_on_workspace_id_and_user_id", unique: true
    t.index ["workspace_id"], name: "index_memberships_on_workspace_id"
    t.index ["workspace_id"], name: "one_workspace_owner", unique: true, where: "role = 'owner'"
  end

  create_table "projects", force: :cascade do |t|
    t.integer "workspace_id", null: false
    t.string "name", null: false, collation: "NOCASE"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.boolean "restricted", default: false, null: false
    t.index ["workspace_id", "name"], name: "index_projects_on_workspace_id_and_name", unique: true
    t.index ["workspace_id"], name: "index_projects_on_workspace_id"
  end

  create_table "recovery_codes", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "digest", null: false
    t.index ["digest"], name: "index_recovery_codes_on_digest", unique: true
    t.index ["user_id"], name: "index_recovery_codes_on_user_id"
  end

  create_table "server_file_versions", force: :cascade do |t|
    t.integer "server_file_id", null: false
    t.integer "number", null: false
    t.string "label"
    t.string "name", null: false
    t.text "content", null: false
    t.datetime "created_at", null: false
    t.index ["server_file_id", "number"], name: "index_server_file_versions_on_server_file_id_and_number", unique: true
  end

  create_table "server_files", force: :cascade do |t|
    t.string "name", null: false
    t.text "content", null: false
    t.integer "lock_version", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "creation_token"
    t.integer "workspace_id", null: false
    t.integer "project_id"
    t.boolean "favorite", default: false, null: false
    t.datetime "trashed_at"
    t.boolean "restricted", default: false, null: false
    t.index ["project_id"], name: "index_server_files_on_project_id"
    t.index ["trashed_at"], name: "index_server_files_on_trashed_at"
    t.index ["workspace_id", "creation_token"], name: "index_server_files_on_workspace_id_and_creation_token", unique: true
    t.index ["workspace_id", "updated_at"], name: "index_server_files_on_workspace_id_and_updated_at"
    t.index ["workspace_id"], name: "index_server_files_on_workspace_id"
  end

  create_table "team_favorites", force: :cascade do |t|
    t.integer "membership_id", null: false
    t.integer "server_file_id", null: false
    t.index ["membership_id", "server_file_id"], name: "index_team_favorites_on_membership_id_and_server_file_id", unique: true
    t.index ["membership_id"], name: "index_team_favorites_on_membership_id"
    t.index ["server_file_id"], name: "index_team_favorites_on_server_file_id"
  end

  create_table "users", force: :cascade do |t|
    t.string "email", collation: "NOCASE"
    t.string "encrypted_password", default: "", null: false
    t.string "name", null: false
    t.string "role", default: "user", null: false
    t.boolean "local_profile", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.boolean "pending_approval", default: false, null: false
    t.datetime "verified_at"
    t.datetime "suspended_at"
    t.integer "session_version", default: 0, null: false
    t.boolean "activation_pending", default: false, null: false
    t.index ["email"], name: "index_users_on_email", unique: true
    t.index ["role"], name: "index_users_on_role", unique: true, where: "role = 'owner'"
    t.check_constraint "(local_profile AND role = 'owner' AND email IS NULL AND encrypted_password = '') OR\n        (NOT local_profile AND email IS NOT NULL AND encrypted_password <> '')", name: "user_credentials"
  end

  create_table "workspaces", force: :cascade do |t|
    t.string "kind", null: false
    t.string "name", null: false
    t.string "sync_key", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["sync_key"], name: "index_workspaces_on_sync_key", unique: true
  end

  add_foreign_key "access_rules", "memberships", on_delete: :cascade
  add_foreign_key "access_rules", "projects", on_delete: :cascade
  add_foreign_key "access_rules", "server_files", on_delete: :cascade
  add_foreign_key "admin_events", "users", column: "actor_id"
  add_foreign_key "comments", "discussions", on_delete: :cascade
  add_foreign_key "comments", "users"
  add_foreign_key "discussions", "server_files", on_delete: :cascade
  add_foreign_key "invitations", "projects", on_delete: :cascade
  add_foreign_key "invitations", "server_files", on_delete: :cascade
  add_foreign_key "invitations", "users", column: "issuer_id"
  add_foreign_key "invitations", "workspaces", on_delete: :cascade
  add_foreign_key "memberships", "users"
  add_foreign_key "memberships", "workspaces"
  add_foreign_key "projects", "workspaces"
  add_foreign_key "recovery_codes", "users"
  add_foreign_key "server_file_versions", "server_files"
  add_foreign_key "server_files", "projects", on_delete: :nullify
  add_foreign_key "server_files", "workspaces"
  add_foreign_key "team_favorites", "memberships", on_delete: :cascade
  add_foreign_key "team_favorites", "server_files", on_delete: :cascade
end
