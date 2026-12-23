class CreateRecentDocuments < ActiveRecord::Migration[8.1]
  def change
    create_table :recent_documents do |t|
      t.references :membership, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.references :server_file, null: false, foreign_key: { on_delete: :cascade }
      t.datetime :opened_at, null: false
      t.index [ :membership_id, :server_file_id ], unique: true
      t.index [ :membership_id, :opened_at ]
    end
  end
end
