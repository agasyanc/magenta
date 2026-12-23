namespace :magenta do
  desc "Issue a one-time code to create the first owner at /setup"
  task setup: :environment do
    token = InstanceSetup.issue!
    puts "Open /setup on this Magenta server. Enter this private code within 30 minutes."
    puts token
  rescue InstanceSetup::Closed
    abort "Magenta already has an owner. Sign in or use account recovery."
  end

  desc "Open the setup wizard only on an installation without an owner"
  task install: :environment do
    if User.exists?(role: "owner")
      puts "Magenta already has an owner. Open / to sign in."
    else
      Rake::Task["magenta:setup"].invoke
    end
  end
end
