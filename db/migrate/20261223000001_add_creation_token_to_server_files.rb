class AddCreationTokenToServerFiles < ActiveRecord::Migration[8.1]
  def change
    add_column :server_files, :creation_token, :string
    add_index :server_files, [ :owner_key, :creation_token ], unique: true
  end
end
