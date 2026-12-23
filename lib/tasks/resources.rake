namespace :magenta do
  namespace :resources do
    desc "Inspect inline revisions and verify all stored originals and current documents"
    task check: :environment do
      run_resource_migration(dry_run: true)
    end

    desc "Move inline originals from all workspaces and revisions into Active Storage"
    task migrate: :environment do
      run_resource_migration(dry_run: false)
    end

    desc "Queue the resource migration in small batches on the production worker"
    task enqueue: :environment do
      abort "Use magenta:resources:migrate without a persistent queue" unless Rails.env.production?
      ResourceMigrationRun.start!("migrate").enqueue!

      puts "Queued resource migration. Follow worker logs and run magenta:resources:check afterwards."
    end

    desc "Reclaim free pages in the primary SQLite file during offline maintenance"
    task compact: :environment do
      ServerFile.connection_pool.with_connection do |db|
        abort "Expected SQLite" unless db.adapter_name == "SQLite"
        verify = lambda do
          abort "SQLite integrity check failed" unless db.select_value("PRAGMA integrity_check") == "ok" &&
            db.select_rows("PRAGMA foreign_key_check").empty?
        end
        verify.call
        before = db.select_value("PRAGMA page_count") * db.select_value("PRAGMA page_size")
        db.execute("VACUUM")
        abort "SQLite is busy. Stop other processes and retry the checkpoint." unless db.select_value("PRAGMA wal_checkpoint(TRUNCATE)").zero?

        verify.call
        puts "Primary database bytes: #{before} -> #{File.size(db.pool.db_config.database)}"
      end
    end

    def run_resource_migration(dry_run:)
      puts "Files=#{ServerFile.count} trash=#{ServerFile.trashed.count} revisions=#{ServerFileVersion.count}"
      counts = ResourceMigration.new(dry_run: dry_run, output: Logger.new($stdout)).run
      puts "Converted=#{counts[:converted]} pending=#{counts[:pending]} without_assets=#{counts[:without_assets]} " \
        "external=#{ServerFileVersion.where.not(portable_digest: nil).count} verified=#{counts[:verified]} originals=#{WorkspaceResource.count} failures=#{counts[:failed]}"
      ServerFile.connection_pool.with_connection do |db|
        puts "Reusable SQLite bytes=#{db.select_value("PRAGMA freelist_count") * db.select_value("PRAGMA page_size")}"
      end
      abort "Some snapshots could not be migrated. Review the IDs above." if counts[:failed].positive?
    end
  end
end
