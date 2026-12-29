// Run with Docker Engine and Compose. Pass --alpha1 through --alpha10, default alpha.2.
import assert from "node:assert/strict"
import {execFileSync} from "node:child_process"
import {createHash,randomBytes} from "node:crypto"
import {copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {setTimeout as sleep} from "node:timers/promises"

const [flag="--alpha2", ...extra] = process.argv.slice(2)
assert.ok(/^--alpha(?:[1-9]|10)$/.test(flag) && !extra.length, "Expected one baseline from --alpha1 to --alpha10")
const baselineNumber = Number(flag.slice(7))
const legacy = baselineNumber === 1
const fromSeven = baselineNumber >= 7
const fromFour = baselineNumber >= 4
const compact = baselineNumber >= 3
const source = "alpha."+baselineNumber
const tag = "v0.1.0-"+source
const schema = fromFour ? "20261224000015" : legacy ? "20261223000007" : compact ? "20261223000013" : "20261223000009"
const root = process.cwd()
const project = "magenta-upgrade-"+randomBytes(6).toString("hex")
const rollback = project+"-rollback"
const recovery = project+"-recovery"
execFileSync("docker",["compose","version"],{stdio:"ignore"})
const cwd = mkdtempSync(join(tmpdir(),project))
const old = join(cwd,source)
const previous = project+"-app:"+source
const candidate = project+"-app:alpha11"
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
    return html
  }
  return response.json()
}

const seed = `
  InstanceSetting.current.update!(mode: "team", registration: "invite", guest_access: true,
    guest_storage: true, team_creation: "admins", trash_days: 60)
  VersionRetention.current.update!(all_hours: 48) if defined?(VersionRetention)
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
  AdminEvent.create!(actor: owner, operation: "Initial setup") if defined?(AdminEvent)
  bloom = File.read("examples/bloom.magenta")
  image = JSON.parse(bloom)
  image.fetch("assets") << { id: "original", data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=" }
  image.fetch("objects") << { type: "image", assetId: "original", id: "photo",
    center: { x: 0, y: 0 }, width: 100, height: 100, rotation: 0 }
  bloom = image.to_json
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
  puts [team.id, drawing.id, hidden.id, Digest::SHA256.hexdigest(bloom)].to_json
`

// Compare the values of every pre-existing column, including IDs, salts and timestamps.
// Keep the private data in the container. Return only counts and digests.
function snapshot(includeNew=false) {
  return JSON.parse(runner(`
    db = ActiveRecord::Base.connection
    raise unless File.binread("storage/upload-test") == "example"
    tables = %w[users instance_settings invitations workspaces memberships access_rules
      projects server_files server_file_versions recovery_codes discussions comments team_favorites]
    tables << "admin_events" unless ${legacy}
    tables.concat(%w[active_storage_blobs workspace_resources revision_assets version_retentions]) if ${compact}
    tables.concat(%w[recent_documents login_sessions]) if ${includeNew}
    tables.concat(%w[style_libraries style_library_versions]) if ${includeNew && fromSeven}
    result = tables.to_h do |table|
      rows = db.select_all("SELECT * FROM #{table} ORDER BY id").to_a
      raise "Empty #{table}" if rows.empty?
      ignored = {"users" => %w[session_version suspended_at activation_pending],
        "instance_settings" => %w[setup_digest setup_expires_at]}.fetch(table, [])
      ignored = [] unless ${legacy}
      ignored << "legacy_sessions_closed" if table == "users" && !${fromFour}
      ignored << "last_active_at" if table == "login_sessions"
      rows.each do |row|
        next unless row["portable_digest"]
        if table == "server_files"
          row["content"] = ServerFile.find(row.fetch("id")).snapshots.read
        elsif table == "server_file_versions"
          revision = ServerFileVersion.find(row.fetch("id"))
          row["content"] = revision.server_file.snapshots.read_version(revision)
        end
      end
      [table, [rows.size, Digest::SHA256.hexdigest(rows.map { |row| row.except(*ignored, "portable_digest").sort }.to_json)]]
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
  selectImage(previous)
  // Use one toolchain for both revisions. Only application code and its dependencies vary.
  docker("build","-f",join(root,"Dockerfile"),"-t",previous,old)
  up()
  const address=compose("port","web","3000")
  env.MAGENTA_PORT=address.split(":").at(-1)
  base="http://"+address
  const [team,file,hidden,digest]=JSON.parse(runner(seed))
  const files="/teams/"+team+"/server_files/"
  for (const who of ["owner","user","guest"]) {
    await request(who,"/")
    if (who!=="guest") await request(who,"/account/login","POST",{email:who+"@example.test",password:"example-password"})
  }
  await request("other","/")
  await request("other","/account/login","POST",{email:"user@example.test",password:"example-password"})
  const key=(await request("user","/account")).teams[0].key
  const bloom=(await request("user",files+file+"/versions/0","GET",undefined,200,key)).content
  assert.equal(createHash("sha256").update(bloom).digest("hex"),digest)
  const guest=await request("guest","/server_files","POST",{name:"Guest",content:bloom},201)
  async function check(upgraded) {
    assert.equal(compose("port","web","3000"),address)
    assert.equal(sql("SELECT max(version) FROM schema_migrations"),upgraded?"20261229000016":schema)
    assert.equal(sql("SELECT count(*) FROM sqlite_master WHERE name='admin_events'"),upgraded || !legacy?"1":"0")
    assert.equal(sql("SELECT count(*) FROM sqlite_master WHERE name IN ('recent_documents','login_sessions')"),upgraded || fromFour ? "2":"0")
    assert.equal(sql("PRAGMA integrity_check; PRAGMA foreign_key_check"),"ok")
    const html=await request("owner","/")
    // A separate anonymous page load would create another guest workspace.
    if (upgraded) {
      for (const worker of ["export","package","svg"]) {
        const path=html.match(new RegExp('data-'+worker+'-worker="([^"]+)"'))?.[1]
        assert.ok(path?.startsWith("/assets/"+worker+"_worker-"))
        const script=await fetch(base+path,{redirect:"error"})
        assert.equal(script.status,200)
        assert.match(script.headers.get("content-type") ?? "",/javascript/)
        assert.ok((await script.arrayBuffer()).byteLength>0)
      }
    }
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
    if (upgraded || !legacy) {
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
  console.log(source+" baseline",Object.fromEntries(Object.entries(baseline).map(([k,v])=>[k,v[0]])))
  compose("stop","worker")
  const job=runner("puts PurgeTrashJob.perform_later.job_id")
  assert.match(job,/^[a-f0-9-]{36}$/)
  const jobDone=()=>sql("SELECT count(*) FROM solid_queue_jobs WHERE finished_at IS NOT NULL AND active_job_id='"+job+"'","production_queue")==="1"
  assert.ok(!jobDone())
  compose("down")
  if (!compact) {
    selectImage(candidate)
    compose("build","web")
  }
  // The maintenance process reads the old volume without booting Rails.
  run("bin/backup",backup)
  run("bin/restore","--verify",backup)
  console.log("Verified pre-migration archive")
  selectImage(candidate)
  assert.ok(run("bin/install").includes("already has an owner"))
  const drawing=await check(true)
  assert.deepEqual(snapshot(),baseline)
  for (let i=0;i<30 && !jobDone();i++) await sleep(1000)
  assert.ok(jobDone())
  console.log("alpha.11 preserved all original rows, sessions, guest storage, grants, versions, upload and job")
  const resources = action=>exec("bin/rails","magenta:resources:"+action)
  if (!compact) {
    assert.match(resources("check"),/pending=6\b/)
    assert.match(resources("migrate"),/Converted=6\b/)
  } else {
    assert.match(resources("check"),/verified=6 originals=3 failures=0/)
  }
  assert.match(resources("migrate"),/Converted=0\b/)
  assert.match(resources("check"),/verified=6 originals=3 failures=0/)
  assert.deepEqual(snapshot(),baseline)
  await check(true)
  assert.equal(runner("puts VersionRetention.current.enabled?"),"false")
  console.log("Verified all portable history after migration, including trash and three isolated originals")
  await request("user","/")
  const book=JSON.parse(bloom)
  book.version=35
  book.pages=[{id:"original",name:"Original",timeline:book.timeline},{id:"new",name:"New"}]
  delete book.timeline
  for (const item of book.objects) item.pageId="original"
  book.objects.push({type:"vector",id:"stroke",pageId:"new",fill:false,width:2,
    paths:[{id:"path",closed:false,nodes:[{id:"a",p:{x:0,y:0}},{id:"b",p:{x:100,y:0}}],
      widths:[{id:"middle",at:.5,left:7,right:3}]}]})
  const content=fromSeven ? execFileSync(process.execPath,["test/upgrade_package.mjs"],{encoding:"utf8"}) : JSON.stringify(book)
  if(fromSeven) assert.equal(JSON.parse(content).assets[0].data,book.assets[0].data)
  await request("user",files+file,"PATCH",{name:"Only in alpha.11",lock_version:drawing.lock_version,content},200,key)
  assert.equal((await request("user",files+file+"/versions","GET",undefined,200,key)).length,3)
  await request("owner","/admin/users","POST",{name:"New",email:"new@example.test"},201)
  assert.equal(sql("SELECT count(*) FROM users"),"3")
  const personalKey=(await request("user","/account")).workspace
  const recent=()=>request("user","/server_files/recent","GET",undefined,200,personalKey)
  assert.deepEqual(await recent(),[])
  await request("user",files+file+"/recent","POST",{},204,key)
  assert.deepEqual((await recent()).map(r=>r.id),[file])
  const otherId=(await request("other","/account/sessions/current")).id
  const originalCookies=new Map(cookies.get("other"))
  assert.equal((await request("user","/account/sessions")).length,2)
  await request("user","/account/sessions/"+otherId,"DELETE",undefined,204)
  await request("other","/account/sessions/current","GET",undefined,401)
  if(fromSeven){
    assert.equal((await request("user",files+file,"GET",undefined,200,key)).content,content)
    assert.equal(sql("SELECT COUNT(DISTINCT workspace_resource_id) FROM revision_assets WHERE asset_id IN ('first','second')"),"1")
    assert.equal(sql("SELECT COUNT(*) FROM revision_assets WHERE asset_id IN ('first','second')"),"2")
    console.log("Imported package with two image IDs shares the existing team original")
  }
  const publications=[]
  if(fromSeven){
    const saved=await request("user",files+file,"GET",undefined,200,key)
    for(const n of [0,1]){
      const version=await request("user",files+file+"/style_library","POST",{
        name:"Palette "+n,lock_version:saved.lock_version,base_version:n,style_ids:["ink"]
      },201,key)
      assert.equal(version.number,n+1)
      assert.equal(version.entries[0].dark,"#eeccaa")
      publications.push(version)
    }
    assert.equal(publications[0].id,publications[1].id)
    assert.equal(publications[0].entries[0].id,publications[1].entries[0].id)
  }
  const upgradedRows=snapshot(true)
  console.log("Recent document and revocation of a pre-upgrade session verified")
  const after="after-upgrade.magenta-backup"
  run("bin/backup",after)
  run("bin/restore","--verify",after)
  assert.deepEqual(snapshot(true),upgradedRows)
  compose("down")
  env.COMPOSE_PROJECT_NAME=recovery
  run("bin/restore",after)
  up()
  assert.deepEqual(snapshot(true),upgradedRows)
  assert.equal(sql("PRAGMA integrity_check; PRAGMA foreign_key_check"),"ok")
  assert.match(resources("check"),/verified=7 originals=3 failures=0/)
  assert.deepEqual((await recent()).map(r=>r.id),[file])
  cookies.set("other",new Map(originalCookies))
  await request("other","/account/sessions/current","GET",undefined,401)
  assert.equal((await request("user","/account/sessions")).length,1)
  const recovered=await request("user",files+file,"GET",undefined,200,key)
  assert.equal(recovered.content,content)
  for(const version of publications){
    const path="/teams/"+team+"/style_libraries/"+version.id+"/versions/"+version.number
    assert.deepEqual(await request("user",path,"GET",undefined,200,key),version)
    await request("user","/style_libraries/"+version.id,"GET",undefined,404,personalKey)
  }
  assert.equal(recovered.name,"Only in alpha.11")
  await request("user",files+hidden,"GET",undefined,404,key)
  await request("user","/")
  await request("user",files+file,"PATCH",{name:"After recovery",lock_version:recovered.lock_version,content:bloom},200,key)
  assert.equal((await request("user",files+file+"/versions","GET",undefined,200,key)).length,4)
  console.log("Fresh alpha.11 restore preserved new changes, original bytes, access and writes")
  compose("down")

  // Preserve the upgraded storage while the old service runs on a different volume.
  env.COMPOSE_PROJECT_NAME=rollback
  selectImage(previous)
  if (!legacy) {
    assert.throws(()=>execFileSync("bin/restore",["--verify",after],{cwd,env,stdio:"pipe"}),
      /Database requires a newer Magenta release/)
    console.log(source+" refused the newer archive before restore")
  }
  if (legacy) selectImage(candidate)
  run("bin/restore",backup)
  selectImage(previous)
  up()
  const restored=await check(false)
  assert.equal(sql("SELECT count(*) FROM sqlite_master WHERE name IN ('style_libraries','style_library_versions')"),"0")
  assert.deepEqual(snapshot(),baseline)
  if(fromSeven){
    assert.match(resources("check"),/verified=6 originals=3 failures=0/)
    assert.equal(sql("SELECT count(*) FROM recent_documents"),"0")
    for(let i=0;i<30 && !jobDone();i++) await sleep(1000)
    assert.ok(jobDone())
  }
  assert.equal(sql("SELECT count(*) FROM users"),"2")
  await request("user","/")
  await request("user",files+file,"PATCH",{name:"After rollback",lock_version:restored.lock_version,content:bloom},200,key)
  assert.equal((await request("user",files+file,"GET",undefined,200,key)).name,"After rollback")
  if (compact) {
    // The old snapshot has no record of revocations made after its backup.
    cookies.set("other",new Map(originalCookies))
    assert.equal((await request("other","/account")).user.email,"user@example.test")
    runner('puts User.where(local_profile: false).update_all("session_version = session_version + 1")')
    for (const who of ["other","user","owner"]) assert.equal((await request(who,"/account")).user,null)
    await request("user","/")
    await request("user","/account/login","POST",{email:"user@example.test",password:"example-password"})
    assert.equal((await request("user",files+file,"GET",undefined,200,key)).name,"After rollback")
    console.log("Rollback session reset rejected old cookies and allowed a fresh password login")
  }
  console.log("Rollback passed: original schema and rows restored, later changes absent, "+source+" writes work")
} finally {
  for (const name of [rollback,recovery,project]) {
    env.COMPOSE_PROJECT_NAME=name
    compose("down","--volumes")
  }
  for (const image of [previous,candidate]) {
    if (docker("images","-q",image)) docker("image","rm",image)
  }
  rmSync(cwd,{recursive:true})
}
