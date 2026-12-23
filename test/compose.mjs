import { execFileSync } from "node:child_process"
import { randomBytes, randomUUID } from "node:crypto"
import { setTimeout as sleep } from "node:timers/promises"
import assert from "node:assert/strict"
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

// Run from the checkout root against a local Docker Engine.
const project = "magenta-test-" + randomBytes(6).toString("hex")
const env = { ...process.env }
for (const key of Object.keys(env)) {
  if (/^(MAGENTA_|SMTP_|COMPOSE_)/.test(key)) delete env[key]
}
delete env.SECRET_KEY_BASE
Object.assign(env, { COMPOSE_PROJECT_NAME: project, MAGENTA_PORT: "0" })
// Exercise .env creation without reading or changing the checkout's secrets.
const cwd = mkdtempSync(join(tmpdir(), project))
mkdirSync(join(cwd,"bin"))
for (const path of ["compose.yaml","bin/install","bin/backup","bin/restore"]) copyFileSync(path,join(cwd,path))
writeFileSync(join(cwd,"compose.override.yaml"),JSON.stringify({services:{web:{build:{context:process.cwd()}}}}))
const run = (cmd, ...args) => execFileSync(cmd, args, {
  cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 8 * 1024 * 1024
}).trim()
const compose = (...args) => run("docker", "compose", ...args)
const exec = (...args) => compose("exec", "-T", "web", ...args)
const address = () => "http://" + compose("port", "web", "3000")
let base, cookie = "", csrf
async function request(path, data, status = 200) {
  const response = await fetch(base + path, {
    redirect: "manual", method: data ? "POST" : "GET",
    headers: { Cookie: cookie, "X-CSRF-Token": csrf ?? "", "Content-Type": "application/json" },
    body: JSON.stringify(data)
  })
  assert.equal(response.status, status, path + " returned " + response.status)
  cookie = response.headers.getSetCookie().find(c => c.startsWith("_magenta_session="))?.split(";")[0] ?? cookie
  return response
}

try {
  const output = run("bin/install")
  assert.equal(statSync(join(cwd,".env")).mode & 0o777, 0o600)
  const token = output.match(/^[\w-]{43}$/m)?.[0]
  assert.ok(token, "Installer should issue a setup code")
  base = address()
  await request("/", undefined, 302)
  const html = await (await request("/setup")).text()
  csrf = html.match(/name="csrf-token" content="([^"]+)"/)?.[1]
  assert.ok(csrf)
  const asset = html.match(/src="(\/assets\/application-[^"]+\.js)"/)?.[1]
  assert.ok(asset)
  await request(asset)
  await request("/setup/unlock", {token})
  const password = randomUUID()
  const owner = await (await request("/setup", {token, mode:"team", registration:"invite",
    guest_access:false, guest_storage:false, name:"Artist", email:"artist@example.test", password})).json()
  assert.equal(owner.codes.length,5)
  const editor = await (await request("/")).text()
  csrf = editor.match(/name="csrf-token" content="([^"]+)"/)?.[1]
  const content = JSON.stringify({format:"magenta", version:12, id:"example", name:"Example", objects:[], assets:[{id:"original",data:"AQID"}]})
  const file = await (await request("/server_files", {name:"Example",content},201)).json()
  console.log("Created owner and document")
  exec("bin/rails", "runner", `
    team = Workspace.create!(name: "Studio", kind: "team")
    team.memberships.create!(user: User.sole, role: "owner")
    member = User.create!(name: "Mira", email: "mira@example.test", password: SecureRandom.hex(16))
    grant = team.memberships.create!(user: member, role: "viewer")
    project = team.projects.create!(name: "Private", restricted: true)
    grant.access_rules.create!(project: project, role: "editor")
    copy = ServerFile.sole.snapshots.read
    drawing = team.server_files.create!(project: project, name: "Study", content: copy)
    drawing.versions.sole.update!(label: "First draft")
    drawing.update!(content: JSON.parse(copy).merge("name" => "Revision").to_json)
    denied = team.server_files.create!(project: project, name: "Hidden", content: copy)
    raise unless WorkspaceResource.count == 2 && team.workspace_resources.sole.revision_assets.count == 3
    grant.access_rules.create!(server_file: denied, role: "none")
    drawing.discussions.create!(anchor: {kind: "canvas", x: 1, y: 2}).comments.create!(user: member, body: "Review")
    File.binwrite("storage/upload-test", "example")
  `)
  const snapshot = () => exec("bin/rails","runner",`
    team = Workspace.find_by!(kind: "team")
    access = TeamAccess.new(team.memberships.find_by!(role: "viewer"))
    raise unless access.file(team.server_files.find_by!(name: "Study")) == "editor"
    raise unless access.file(team.server_files.find_by!(name: "Hidden")) == "none"
    raise unless File.binread("storage/upload-test") == "example"
    rows = [User, RecoveryCode, Workspace, Membership, AccessRule, Project, ServerFile,
      ServerFileVersion, Discussion, Comment, InstanceSetting].map { |model| model.order(:id).map(&:attributes) }
    puts Digest::SHA256.hexdigest(rows.to_json)
  `).split("\n").at(-1)
  const before = snapshot()
  assert.match(before,/^[0-9a-f]{64}$/)
  await request("/admin/backups",{password},202)
  let online
  for (let i=0; i<60; i++) {
    online = (await (await request("/admin/state")).json()).backups[0]
    if (online?.status!=="pending") break
    await sleep(1000)
  }
  assert.equal(online?.status,"ready")
  const download=await request("/admin/backups/"+online.id+"/download",{password})
  writeFileSync(join(cwd,"online.magenta-backup"), Buffer.from(await download.arrayBuffer()),{mode:0o600})
  run("bin/restore","--verify","online.magenta-backup")
  console.log("Verified a live snapshot created by the administrator through Solid Queue")
  compose("stop","worker")
  const id = exec("bin/rails","runner","puts PurgeTrashJob.perform_later.job_id").split("\n").at(-1)
  assert.match(id, /^[0-9a-f-]{36}$/)
  const jobs = query => exec("sqlite3","storage/production_queue.sqlite3",
    "SELECT count(*) FROM solid_queue_jobs WHERE active_job_id='" + id + "' AND " + query)
  assert.equal(jobs("finished_at IS NULL"),"1")
  const archive = "studio.magenta-backup"
  run("bin/backup",archive)
  assert.equal(statSync(join(cwd,archive)).mode & 0o777, 0o600)
  assert.equal(compose("ps","--services","--status","running"),"web")
  run("bin/restore","--verify",archive)
  compose("down")
  assert.throws(() => run("bin/restore", archive))
  // Only discard this randomly named test project's volume after successful verification.
  compose("down","--volumes")
  run("bin/restore",archive)
  compose("up","-d","--no-build","--wait","--wait-timeout","180")
  base = address()
  await request("/setup",undefined,404)
  assert.equal((await (await request("/account")).json()).user.role,"owner")
  assert.equal((await (await request("/server_files/"+file.id)).json()).content,content)
  for (let i=0; i<30 && jobs("finished_at IS NOT NULL")==="0"; i++) await sleep(1000)
  assert.equal(jobs("finished_at IS NULL"),"0")
  assert.ok(Number(jobs("finished_at IS NOT NULL"))>0)
  assert.ok(exec("bin/rails","magenta:install").includes("already has an owner"))
  assert.equal(snapshot(),before)
  console.log("Fresh volume restored accounts, session, teams, rules, files, history, comments, upload and job")
} finally {
  compose("down","--volumes","--rmi","all")
  rmSync(cwd,{recursive:true})
}
