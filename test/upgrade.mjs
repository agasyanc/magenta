// Run from the checkout root with a local Docker Engine and the alpha.1 tag.
import assert from "node:assert/strict"
import {execFileSync} from "node:child_process"
import {randomBytes} from "node:crypto"
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {setTimeout as sleep} from "node:timers/promises"

const tag = "v0.1.0-alpha.1"
const root = process.cwd()
const project = "magenta-upgrade-"+randomBytes(6).toString("hex")
const rollback = project+"-rollback"
const cwd = mkdtempSync(join(tmpdir(),project))
const old = join(cwd,"alpha1")
const previous = project+"-app:alpha1"
const candidate = project+"-app:alpha2"
const env = {...process.env}
for (const key of Object.keys(env)) if (/^(MAGENTA_|SMTP_|COMPOSE_|SECRET_KEY_BASE)/.test(key)) delete env[key]
Object.assign(env,{COMPOSE_PROJECT_NAME:project,MAGENTA_PORT:"0"})
const run = (cmd,...args)=>execFileSync(cmd,args,{cwd,env,encoding:"utf8",stdio:["ignore","pipe","inherit"],maxBuffer:8*1024*1024}).trim()
const docker = (...args)=>run("docker",...args)
const compose = (...args)=>docker("compose",...args)
const exec = (...args)=>docker("exec",env.COMPOSE_PROJECT_NAME+"-web-1",...args)
const runner = source=>exec("bin/rails","runner",source).split("\n").at(-1)
const sql = (query,db="production")=>exec("sqlite3","-readonly","storage/"+db+".sqlite3",query)
const selectImage = image=>writeFileSync(join(cwd,"compose.override.yaml"),JSON.stringify({
  services:{web:{image,build:{context:root}},worker:{image}}
}))
const up = ()=>compose("up","-d","--wait","--no-build","--wait-timeout","180")
const backup = "before-upgrade.magenta-backup"
const cookies = new Map()
const tokens = new Map()
let base

async function request(who,path,method="GET",data,expected=200,key) {
  if (!cookies.has(who)) cookies.set(who,new Map())
  const jar=cookies.get(who)
  const headers={Connection:"close","Content-Type":"application/json","X-CSRF-Token":tokens.get(who) || "",
    Cookie:[...jar].map(([k,v])=>k+"="+v).join("; ")}
  if (key) headers["X-Magenta-Workspace"]=key
  const response=await fetch(base+path,{method,headers,redirect:"manual",body:JSON.stringify(data)})
  assert.equal(response.status,expected,who+" "+method+" "+path+" returned "+response.status)
  for (const value of response.headers.getSetCookie()) {
    const pair=value.split(";")[0]
    jar.set(pair.slice(0,pair.indexOf("=")),pair.slice(pair.indexOf("=")+1))
  }
  if (expected!==200 && expected!==201) return
  if (path==="/") {
    const html=await response.text()
    const csrf=html.match(/name="csrf-token" content="([^"]+)"/)?.[1]
    assert.ok(csrf && html.includes("<canvas"))
    tokens.set(who,csrf)
    return
  }
  return response.json()
}

const seed = `
  InstanceSetting.current.update!(mode: "team", registration: "invite", guest_access: true,
    guest_storage: true, team_creation: "admins", trash_days: 60)
  owner, member = %w[owner user].map do |role|
    user = User.create!(name: role.capitalize, email: "#{role}@example.test", role: role, password: "example-password")
    RecoveryCode.rotate!(user)
    user
  end
  Invitation.issue!(owner, "invited@example.test")
  team = Workspace.create!(name: "Studio", kind: "team")
  team.memberships.create!(user: owner, role: "owner")
  grant = team.memberships.create!(user: member, role: "viewer")
  project = team.projects.create!(name: "Private", restricted: true)
  grant.access_rules.create!(project: project, role: "editor")
  bloom = File.read("examples/bloom.magenta")
  personal = owner.personal_workspace
  personal.server_files.create!(name: "Personal", content: bloom, favorite: true)
  personal.server_files.create!(name: "Trash", content: bloom, trashed_at: Time.current)
  drawing = team.server_files.create!(name: "Study", project: project, content: bloom)
  drawing.versions.sole.update!(label: "First draft")
  drawing.update!(content: JSON.parse(bloom).merge("name" => "Second draft").to_json)
  grant.team_favorites.create!(server_file: drawing)
  drawing.discussions.create!(anchor: {kind: "canvas", x: 1, y: 2}).comments.create!(user: member, body: "Review")
  hidden = team.server_files.create!(name: "Hidden", project: project, content: bloom)
  grant.access_rules.create!(server_file: hidden, role: "none")
  File.binwrite("storage/upload-test", "example")
  puts [team.id, drawing.id, hidden.id].to_json
`

// Compare the values of every pre-existing column, including IDs, salts and timestamps.
// Keep the private data in the container. Return only counts and digests.
function snapshot() {
  return JSON.parse(runner(`
    db = ActiveRecord::Base.connection
    raise unless File.binread("storage/upload-test") == "example"
    result = %w[users instance_settings invitations workspaces memberships access_rules
      projects server_files server_file_versions recovery_codes discussions comments team_favorites].to_h do |table|
      rows = db.select_all("SELECT * FROM #{table} ORDER BY id").to_a
      raise "Empty #{table}" if rows.empty?
      ignored = {"users" => %w[session_version suspended_at activation_pending],
        "instance_settings" => %w[setup_digest setup_expires_at]}.fetch(table, [])
      [table, [rows.size, Digest::SHA256.hexdigest(rows.map { |row| row.except(*ignored).sort }.to_json)]]
    end
    puts result.to_json
  `))
}

try {
  mkdirSync(old)
  mkdirSync(join(cwd,"bin"))
  for (const path of ["compose.yaml","bin/backup","bin/restore","bin/install"]) copyFileSync(path,join(cwd,path))
  writeFileSync(join(cwd,".env"),"SECRET_KEY_BASE="+randomBytes(64).toString("hex")+"\n",{mode:0o600})
  run("git","-C",root,"archive","-o",join(cwd,"release.tar"),tag)
  run("tar","-xf","release.tar","-C",old)
  const bloom=readFileSync(join(old,"examples/bloom.magenta"),"utf8")
  selectImage(previous)
  // Use one toolchain for both revisions. Only application code and its dependencies vary.
  docker("build","-f",join(root,"Dockerfile"),"-t",previous,old)
  up()
  const address=compose("port","web","3000")
  env.MAGENTA_PORT=address.split(":").at(-1)
  base="http://"+address
  const [team,file,hidden]=JSON.parse(runner(seed))
  const files="/teams/"+team+"/server_files/"
  for (const who of ["owner","user","guest"]) {
    await request(who,"/")
    if (who!=="guest") await request(who,"/account/login","POST",{email:who+"@example.test",password:"example-password"})
  }
  const guest=await request("guest","/server_files","POST",{name:"Guest",content:bloom},201)
  const key=(await request("user","/account")).teams[0].key
  async function check(alpha2) {
    assert.equal(compose("port","web","3000"),address)
    assert.equal(sql("SELECT max(version) FROM schema_migrations"),alpha2?"20261223000009":"20261223000007")
    assert.equal(sql("SELECT count(*) FROM sqlite_master WHERE name='admin_events'"),alpha2?"1":"0")
    assert.equal(sql("PRAGMA integrity_check; PRAGMA foreign_key_check"),"ok")
    await request("owner","/")
    assert.equal((await request("owner","/account")).user.role,"owner")
    assert.equal((await request("user","/account")).user.role,"user")
    assert.equal((await request("guest","/server_files/"+guest.id)).content,bloom)
    const get=(path,status=200)=>request("user",files+path,"GET",undefined,status,key)
    const drawing=await get(file)
    assert.equal(drawing.role,"editor")
    assert.equal(JSON.parse(drawing.content).name,"Second draft")
    await get(hidden,404)
    assert.equal((await get(file+"/versions")).length,2)
    assert.equal((await get(file+"/versions/0")).content,bloom)
    assert.equal((await get(file+"/versions/0")).label,"First draft")
    assert.equal((await get(file+"/discussions")).threads[0].comments[0].body,"Review")
    await request("owner","/setup","GET",undefined,404)
    if (alpha2) {
      const state=await request("owner","/admin/state")
      assert.equal(state.values.trash_days,60)
      assert.equal(state.values.team_creation,"admins")
      assert.ok(state.users.every(user=>!user.activation_pending && !user.suspended_at))
      await request("user","/admin/state","GET",undefined,403)
    }
    return drawing
  }

  await check(false)
  const baseline=snapshot()
  console.log("alpha.1 baseline",Object.fromEntries(Object.entries(baseline).map(([k,v])=>[k,v[0]])))
  compose("stop","worker")
  const job=runner("puts PurgeTrashJob.perform_later.job_id")
  assert.match(job,/^[a-f0-9-]{36}$/)
  const jobDone=()=>sql("SELECT count(*) FROM solid_queue_jobs WHERE finished_at IS NOT NULL AND active_job_id='"+job+"'","production_queue")==="1"
  assert.ok(!jobDone())
  compose("down")
  selectImage(candidate)
  compose("build","web")
  // The maintenance process reads the old volume without booting Rails.
  run("bin/backup",backup)
  run("bin/restore","--verify",backup)
  console.log("Verified pre-migration archive")
  assert.ok(run("bin/install").includes("already has an owner"))
  const drawing=await check(true)
  assert.deepEqual(snapshot(),baseline)
  for (let i=0;i<30 && !jobDone();i++) await sleep(1000)
  assert.ok(jobDone())
  console.log("alpha.2 preserved all original rows, sessions, guest storage, grants, versions, upload and job")
  await request("user","/")
  await request("user",files+file,"PATCH",{name:"Only in alpha.2",lock_version:drawing.lock_version,content:bloom},200,key)
  assert.equal((await request("user",files+file+"/versions","GET",undefined,200,key)).length,3)
  await request("owner","/admin/users","POST",{name:"New",email:"new@example.test"},201)
  assert.equal(sql("SELECT count(*) FROM users"),"3")
  compose("down")

  // Preserve the upgraded storage while the old service runs on a different volume.
  env.COMPOSE_PROJECT_NAME=rollback
  run("bin/restore",backup)
  selectImage(previous)
  up()
  const restored=await check(false)
  assert.deepEqual(snapshot(),baseline)
  assert.equal(sql("SELECT count(*) FROM users"),"2")
  await request("user","/")
  await request("user",files+file,"PATCH",{name:"After rollback",lock_version:restored.lock_version,content:bloom},200,key)
  assert.equal((await request("user",files+file,"GET",undefined,200,key)).name,"After rollback")
  console.log("Rollback passed: original schema and rows restored, later changes absent, alpha.1 writes work")
} finally {
  for (const name of [rollback,project]) {
    env.COMPOSE_PROJECT_NAME=name
    compose("down","--volumes")
  }
  for (const image of [previous,candidate]) {
    if (docker("images","-q",image)) docker("image","rm",image)
  }
  rmSync(cwd,{recursive:true})
}
