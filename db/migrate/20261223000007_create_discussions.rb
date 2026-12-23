class CreateDiscussions < ActiveRecord::Migration[8.1]
  def change
    create_table :discussions do |t|
      t.references :server_file, null: false, foreign_key: { on_delete: :cascade }
      t.json :anchor, null: false
      t.datetime :resolved_at
      t.timestamps
    end

    create_table :comments do |t|
      t.references :discussion, null: false, foreign_key: { on_delete: :cascade }
      t.references :user, null: false, foreign_key: true
      t.text :body, null: false
      t.timestamps
    end
  end
end
