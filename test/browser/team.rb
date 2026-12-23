require_relative "server"

def studio_fixture
  password = SecureRandom.hex(16)
  team = Workspace.create!(name: "Studio", kind: "team")
  %w[Alex Mira].each_with_index do |name, index|
    user = User.create!(name: name, email: "#{name.downcase}@example.test", password: password, verified_at: Time.current)
    team.memberships.create!(user: user, role: index.zero? ? "owner" : "editor")
  end
  content = { format: "magenta", version: 12, id: "shared", name: "Review", objects: [], assets: [] }
  file = team.server_files.create!(name: "Review", content: content.to_json)
  { "CHECK_PASSWORD" => password, "CHECK_PATH" => "/teams/#{team.id}/server_files/#{file.id}" }
end
