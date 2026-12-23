class MigrateResourcesJob < ApplicationJob
  def perform(run_id = nil, token = nil)
    run = run_id ? ResourceMigrationRun.find_by(id: run_id, token: token) : ResourceMigrationRun.start!("migrate")
    run&.perform_batch!
  end
end
