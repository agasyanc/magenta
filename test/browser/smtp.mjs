import { test } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFile, unlink } from "node:fs/promises"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { chromium } from "playwright-core"

const url="http://127.0.0.1:"+Number(process.env.CHECK_PORT)+"/"
const admin="owner@example.test", artist="artist@example.test"
const password=randomUUID(), replacement=randomUUID()
const click=(scope,name)=>scope.getByRole("button",{name,exact:true}).click()
const dialog=p=>p.locator("#account-dialog")
const account=async p=>(await p.request.get(url+"account")).json()

async function follow(p,to,kind){
  const file=join(process.env.CHECK_INBOX,to+"."+kind)
  for(let i=0;i<150;i++){
    const link=await readFile(file,"utf8").catch(e=>{if(e.code!=="ENOENT") throw e})
    if(!link){await delay(100);continue}
    await unlink(file)
    assert.ok(link.startsWith(url+"#"+kind+"="))
    await p.goto("about:blank")
    await p.goto(link)
    await p.locator(kind==="team"?"#team-dialog":"#account-dialog").waitFor()
    assert.equal(new URL(p.url()).hash,"")
    return link
  }
  assert.fail("SMTP delivery timed out for "+to+" ("+kind+")")
}

async function submit(p,name,data){
  for(const [key,value] of Object.entries(data)) await dialog(p).locator("input[name="+key+"]").fill(value)
  await click(dialog(p),name)
}
async function login(p,email,secret=password){
  await submit(p,"Sign in",{email,password:secret})
  await p.waitForSelector("canvas")
  assert.ok((await account(p)).user.verified_at)
  await p.goto(url+"?canvas")
  await p.waitForSelector("#account.avatar")
}

test("SMTP with STARTTLS from fresh Team setup through account recovery",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  async function profile(){
    const p=await browser.newPage()
    p.setDefaultTimeout(15000)
    p.on("pageerror",e=>errors.push(e.message))
    return p
  }
  const owner=await profile(), user=await profile(), recovery=await profile()
  await owner.goto(url)
  await owner.fill("#token",process.env.CHECK_TOKEN)
  await click(owner,"Continue")
  await owner.click("#team")
  await owner.selectOption("#registration","invite")
  await owner.uncheck("#guest_access")
  await click(owner,"Continue")
  for(const [id,value] of Object.entries({name:"Owner",email:admin,password,confirm:password})) await owner.fill("#"+id,value)
  await click(owner,"Create owner")
  await owner.waitForSelector("#verify")
  await owner.getByRole("checkbox").check()
  await click(owner,"Open Magenta")
  await owner.waitForSelector("#locked")
  assert.equal((await account(owner)).user,null)
  await follow(owner,admin,"verify")
  await click(dialog(owner),"Confirm email")
  await click(dialog(owner),"Sign in")
  await login(owner,admin)
  t.diagnostic("First owner verified by email")

  await owner.click("#account")
  await click(dialog(owner),"Invitations")
  await dialog(owner).locator("input[name=email]").fill(artist)
  await click(dialog(owner),"Send invitation by email")
  await dialog(owner).locator("pre").waitFor()
  await follow(user,artist,"invite")
  await submit(user,"Create account",{name:"Artist",email:artist,password})
  await click(dialog(user),"I’ve saved my codes")
  assert.equal((await account(user)).user,null)
  await follow(user,artist,"verify")
  await recovery.goto(url)
  await submit(recovery,"Sign in",{email:artist,password})
  await dialog(recovery).getByText(/Verify your email first/).waitFor()
  assert.equal((await account(recovery)).user,null)
  await follow(user,artist,"verify")
  await click(dialog(user),"Confirm email")
  await click(dialog(user),"Sign in")
  await login(user,artist)
  t.diagnostic("Registration invitation and email confirmation delivered")

  await owner.keyboard.press("Escape")
  const team=owner.locator("#team-dialog")
  await owner.click("#workspace-switch")
  await click(team,"New workspace")
  await team.locator("input").fill("Studio")
  await click(team,"Create workspace")
  await owner.locator("#workspace-switch").filter({hasText:"Studio"}).waitFor()
  await owner.click("#workspace-switch")
  await click(team,"Manage Studio")
  await click(team,"Invite member")
  await team.locator("input[type=email]").fill(artist)
  await click(team,"Send invitation by email")
  await follow(user,artist,"team")
  await click(user.locator("#team-dialog"),"Accept invitation")
  await user.locator("#workspace-switch").filter({hasText:"Studio"}).waitFor()
  assert.equal((await account(user)).teams[0].role,"viewer")
  t.diagnostic("Workspace invitation accepted as viewer")

  await click(dialog(recovery),"Forgot password?")
  await click(dialog(recovery),"Email a reset link")
  await submit(recovery,"Send reset link",{email:artist})
  await dialog(recovery).getByText(/If the address is verified/).waitFor()
  const link=await follow(recovery,artist,"reset")
  await submit(recovery,"Reset password",{password:replacement})
  await click(dialog(recovery),"Sign in")
  // Guest access is disabled, so the instance rejects anonymous reads with 403.
  assert.equal((await user.request.get(url+"account/sessions/current")).status(),403)
  assert.equal((await account(user)).user,null)
  await submit(recovery,"Sign in",{email:artist,password})
  await dialog(recovery).getByText(/Invalid email or password/).waitFor()
  await login(recovery,artist,replacement)
  await user.goto("about:blank")
  await user.goto(link)
  await submit(user,"Reset password",{password:randomUUID()})
  await dialog(user).getByText(/Invalid or expired/).waitFor()
  t.diagnostic("New password accepted, previous password, session and reused reset link rejected")
})
