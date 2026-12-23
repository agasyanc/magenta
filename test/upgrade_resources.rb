# ruby test/upgrade_resources.rb from a checkout with the alpha.2 tag.
require_relative "../script/storage_benchmark"
require_relative "../script/installation_backup"

Dir.mktmpdir("magenta-resource-upgrade-") do |root|
  tar = File.join(root, "alpha2.tar")
  system("git", "archive", "-o", tar, "v0.1.0-alpha.2", exception: true)
  system("tar", "-xf", tar, "-C", root, exception: true)

  StorageBenchmark.run_case(root, "image", "alpha.2 saves, working tree migration and restore") do |env|
    StorageBenchmark.overlay(root)
    rails = ->(*args) { system(env, "bin/rails", *args, chdir: root, exception: true) }
    rails.call("db:prepare")
    rails.call("runner", <<~'CODE')
      migration = ResourceMigration.new
      raise unless migration.batch(0) && migration.counts[:converted] == ResourceMigration::BATCH_SIZE
    CODE
    rails.call("magenta:resources:migrate")
    rails.call("magenta:resources:migrate")
    rails.call("runner", <<~'CODE')
      raise unless WorkspaceResource.sole.revision_assets.count == 100
      raise unless ServerFile.sole.lock_version == 99 && ServerFileVersion.count == 100
    CODE
    rails.call("magenta:resources:compact")
    rails.call("magenta:resources:check")
  end
end
