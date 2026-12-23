class ServerBackupJob < ApplicationJob
  def perform(id)
    ServerBackup.perform(id)
  end
end
