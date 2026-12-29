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

ActiveRecord::Schema[8.1].define(version: 2026_12_29_000016) do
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

  create_table "active_storage_attachments", force: :cascade do |t|
    t.string "name", null: false
    t.string "record_type", null: false
    t.bigint "record_id", null: false
    t.bigint "blob_id", null: false
    t.datetime "created_at", null: false
    t.index ["blob_id"], name: "index_active_storage_attachments_on_blob_id"
    t.index ["record_type", "record_id", "name", "blob_id"], name: "index_active_storage_attachments_uniqueness", unique: true
  end

  create_table "active_storage_blobs", force: :cascade do |t|
    t.string "key", null: false
    t.string "filename", null: false
    t.string "content_type"
    t.text "metadata"
    t.string "service_name", null: false
    t.bigint "byte_size", null: false
    t.string "checksum"
    t.datetime "created_at", null: false
    t.index ["key"], name: "index_active_storage_blobs_on_key", unique: true
  end

  create_table "active_storage_variant_records", force: :cascade do |t|
    t.bigint "blob_id", null: false
    t.string "variation_digest", null: false
    t.index ["blob_id", "variation_digest"], name: "index_active_storage_variant_records_uniqueness", unique: true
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

  create_table "login_sessions", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "fingerprint", null: false
    t.string "device", null: false
    t.datetime "last_active_at", null: false
    t.datetime "created_at", null: false
    t.datetime "revoked_at"
    t.index ["user_id", "fingerprint"], name: "index_login_sessions_on_user_id_and_fingerprint", unique: true
    t.index ["user_id"], name: "index_login_sessions_on_user_id"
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

  create_table "recent_documents", force: :cascade do |t|
    t.integer "membership_id", null: false
    t.integer "server_file_id", null: false
    t.datetime "opened_at", null: false
    t.index ["membership_id", "opened_at"], name: "index_recent_documents_on_membership_id_and_opened_at"
    t.index ["membership_id", "server_file_id"], name: "index_recent_documents_on_membership_id_and_server_file_id", unique: true
    t.index ["server_file_id"], name: "index_recent_documents_on_server_file_id"
  end

  create_table "recovery_codes", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "digest", null: false
    t.index ["digest"], name: "index_recovery_codes_on_digest", unique: true
    t.index ["user_id"], name: "index_recovery_codes_on_user_id"
  end

  create_table "resource_migration_runs", force: :cascade do |t|
    t.string "operation", null: false
    t.string "status", null: false
    t.string "token", null: false
    t.integer "cursor", default: 0, null: false
    t.integer "through_id", null: false
    t.integer "total", null: false
    t.integer "processed", default: 0, null: false
    t.json "counts", default: {}, null: false
    t.json "issues", default: [], null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index "(1)", name: "one_active_resource_migration", unique: true, where: "status IN ('queued', 'running', 'paused')"
  end

  create_table "revision_assets", force: :cascade do |t|
    t.integer "server_file_version_id", null: false
    t.integer "workspace_resource_id", null: false
    t.string "asset_id", null: false
    t.integer "insertion_offset", null: false
    t.index ["server_file_version_id", "asset_id"], name: "index_revision_assets_on_server_file_version_id_and_asset_id", unique: true
    t.index ["server_file_version_id", "insertion_offset"], name: "idx_on_server_file_version_id_insertion_offset_9675ab231e", unique: true
    t.index ["workspace_resource_id"], name: "index_revision_assets_on_workspace_resource_id"
  end

  create_table "server_file_versions", force: :cascade do |t|
    t.integer "server_file_id", null: false
    t.integer "number", null: false
    t.string "label"
    t.string "name", null: false
    t.text "content", null: false
    t.datetime "created_at", null: false
    t.string "portable_digest"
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
    t.string "portable_digest"
    t.index ["project_id"], name: "index_server_files_on_project_id"
    t.index ["trashed_at"], name: "index_server_files_on_trashed_at"
    t.index ["workspace_id", "creation_token"], name: "index_server_files_on_workspace_id_and_creation_token", unique: true
    t.index ["workspace_id", "updated_at"], name: "index_server_files_on_workspace_id_and_updated_at"
    t.index ["workspace_id"], name: "index_server_files_on_workspace_id"
  end

  create_table "style_libraries", force: :cascade do |t|
    t.integer "workspace_id", null: false
    t.integer "server_file_id", null: false
    t.string "public_id", null: false
    t.integer "latest_number", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["public_id"], name: "index_style_libraries_on_public_id", unique: true
    t.index ["server_file_id"], name: "index_style_libraries_on_server_file_id", unique: true
    t.index ["workspace_id"], name: "index_style_libraries_on_workspace_id"
  end

  create_table "style_library_versions", force: :cascade do |t|
    t.integer "style_library_id", null: false
    t.integer "number", null: false
    t.integer "source_version", null: false
    t.string "name", null: false
    t.text "description", null: false
    t.json "entries", null: false
    t.datetime "created_at", null: false
    t.index ["style_library_id", "number"], name: "index_style_library_versions_on_style_library_id_and_number", unique: true
    t.check_constraint "number > 0 AND source_version >= 0"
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
    t.boolean "legacy_sessions_closed", default: false, null: false
    t.index ["email"], name: "index_users_on_email", unique: true
    t.index ["role"], name: "index_users_on_role", unique: true, where: "role = 'owner'"
    t.check_constraint "(local_profile AND role = 'owner' AND email IS NULL AND encrypted_password = '') OR\n        (NOT local_profile AND email IS NOT NULL AND encrypted_password <> '')", name: "user_credentials"
  end

  create_table "version_retentions", force: :cascade do |t|
    t.boolean "enabled", default: false, null: false
    t.integer "all_hours", default: 24, null: false
    t.integer "hourly_days", default: 7, null: false
    t.integer "daily_days", default: 30, null: false
    t.json "last_run"
    t.integer "lock_version", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
  end

  create_table "workspace_resources", force: :cascade do |t|
    t.integer "workspace_id", null: false
    t.integer "blob_id", null: false
    t.string "digest", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "unreferenced_at"
    t.index ["blob_id"], name: "index_workspace_resources_on_blob_id", unique: true
    t.index ["unreferenced_at"], name: "index_workspace_resources_on_unreferenced_at", where: "unreferenced_at IS NOT NULL"
    t.index ["workspace_id", "digest"], name: "index_workspace_resources_on_workspace_id_and_digest", unique: true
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
  add_foreign_key "active_storage_attachments", "active_storage_blobs", column: "blob_id"
  add_foreign_key "active_storage_variant_records", "active_storage_blobs", column: "blob_id"
  add_foreign_key "admin_events", "users", column: "actor_id"
  add_foreign_key "comments", "discussions", on_delete: :cascade
  add_foreign_key "comments", "users"
  add_foreign_key "discussions", "server_files", on_delete: :cascade
  add_foreign_key "invitations", "projects", on_delete: :cascade
  add_foreign_key "invitations", "server_files", on_delete: :cascade
  add_foreign_key "invitations", "users", column: "issuer_id"
  add_foreign_key "invitations", "workspaces", on_delete: :cascade
  add_foreign_key "login_sessions", "users", on_delete: :cascade
  add_foreign_key "memberships", "users"
  add_foreign_key "memberships", "workspaces"
  add_foreign_key "projects", "workspaces"
  add_foreign_key "recent_documents", "memberships", on_delete: :cascade
  add_foreign_key "recent_documents", "server_files", on_delete: :cascade
  add_foreign_key "recovery_codes", "users"
  add_foreign_key "revision_assets", "server_file_versions", on_delete: :cascade
  add_foreign_key "revision_assets", "workspace_resources"
  add_foreign_key "server_file_versions", "server_files"
  add_foreign_key "server_files", "projects", on_delete: :nullify
  add_foreign_key "server_files", "workspaces"
  add_foreign_key "style_libraries", "server_files", on_delete: :cascade
  add_foreign_key "style_libraries", "workspaces", on_delete: :cascade
  add_foreign_key "style_library_versions", "style_libraries", on_delete: :cascade
  add_foreign_key "team_favorites", "memberships", on_delete: :cascade
  add_foreign_key "team_favorites", "server_files", on_delete: :cascade
  add_foreign_key "workspace_resources", "active_storage_blobs", column: "blob_id"
  add_foreign_key "workspace_resources", "workspaces"
end
