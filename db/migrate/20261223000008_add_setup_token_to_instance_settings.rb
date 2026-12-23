class AddSetupTokenToInstanceSettings < ActiveRecord::Migration[8.1]
  def change
    add_column :instance_settings, :setup_digest, :string
    add_column :instance_settings, :setup_expires_at, :datetime
  end
end
