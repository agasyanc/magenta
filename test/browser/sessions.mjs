import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, rectangle, snapshot, until } from "./team.mjs"

const url = "http://127.0.0.1:"+Number(process.env.CHECK_PORT)
test("Palka sessions disconnect one live profile and then all others", async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  const first=await join(browser,"alex",errors)
  const second=await join(browser,"alex",errors)
  const {page}=first
  const dialog=page.locator("#account-dialog")
  const click=name=>dialog.getByRole("button",{name,exact:true}).click()
  async function sessions(){
    await page.bringToFront()
    await page.click("#account")
    await click("Devices and sessions")
    await dialog.getByText("This session").waitFor()
  }
  await rectangle(second.page,220,460)
  await until(async()=>(await first.server()).objects.length===1,"saved drawing")
  const peer=page.locator("#peer-cursors > div").first()
  await peer.waitFor({state:"attached"})
  await sessions()
  assert.equal(await dialog.locator(".login-device").count(),2)
  await dialog.screenshot({path:"tmp/sessions-panel.png"})
  await click("End session")
  await dialog.getByText(/Live editing will stop/).waitFor()
  await click("End session")
  await dialog.getByText("No other active sessions.").waitFor()
  await second.page.locator('#account[aria-label="Reconnect"]').waitFor({timeout:8000})
  await peer.waitFor({state:"detached",timeout:8000})
  assert.equal((await second.page.request.get(url+"/account/sessions")).status(),401)
  assert.equal((await snapshot(second.page)).objects.length,1)
  await page.keyboard.press("Escape")
  const third=await join(browser,"alex",errors)
  const fourth=await join(browser,"alex",errors)
  await fourth.page.context().setOffline(true)
  await sessions()
  assert.equal(await dialog.locator(".login-device").count(),3)
  await click("End all other sessions")
  await dialog.getByText(/Only this browser/).waitFor()
  await click("End all other sessions")
  await dialog.getByText("No other active sessions.").waitFor()
  await fourth.page.context().setOffline(false)
  for(const client of [third,fourth]){
    await client.page.locator('#account[aria-label="Reconnect"]').waitFor({timeout:9000})
    assert.equal((await client.page.request.get(url+"/account/sessions")).status(),401)
  }
  await page.keyboard.press("Escape")
  await rectangle(page,480,450)
  await until(async()=>(await first.server()).objects.length===2,"remaining session still edits")
})

// Emulated offline mode alone may leave an established WebSocket alive.
async function trackCable(page){
  await page.addInitScript(()=>{
    const sockets=new Set()
    window.WebSocket=class extends WebSocket {
      constructor(...args){
        super(...args)
        sockets.add(this)
        this.addEventListener("close",()=>sockets.delete(this))
      }
    }
    window.dropCable=()=>{
      if (!sockets.size) throw new Error("Missing live connection")
      for (const socket of sockets) socket.close()
    }
  })
}

test("revoked offline session keeps its own edits across an account switch",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  const owner=await join(browser,"alex",errors)
  const control=await join(browser,"mira",errors)
  const offline=await join(browser,"mira",errors,trackCable)
  const p=offline.page
  const before=await owner.server()
  await p.context().setOffline(true)
  await p.evaluate(()=>window.dropCable())
  await rectangle(p,350,350)
  await p.keyboard.press("Control+s")
  await p.locator("#sync-state").filter({hasText:"Offline · 1"}).waitFor()
  await rectangle(p,580,420)
  await p.waitForSelector('#file-state:has-text("Draft saved")')
  const expected=await snapshot(p)
  assert.equal(expected.objects.length,before.objects.length+2)

  await control.page.click("#account")
  const click=name=>control.page.locator("#account-dialog").getByRole("button",{name,exact:true}).click()
  await click("Devices and sessions")
  await click("End session")
  await click("End session")
  await control.page.getByText("No other active sessions.").waitFor()
  await p.context().setOffline(false)
  await p.locator('#account[aria-label="Reconnect"]').waitFor({timeout:10000})
  await p.waitForSelector('#file-state:has-text("Draft saved")')
  assert.deepEqual((await snapshot(p)).objects,expected.objects)
  assert.deepEqual(await owner.server(),before)
  await p.reload()
  await p.waitForSelector("#account:not(.avatar)")
  async function checkEmpty(){
    await p.click("#file-state.palka-button",{timeout:4000})
    await p.locator("#recovery").getByText("No other drafts in this browser.").waitFor({timeout:3000})
    await p.keyboard.press("Escape")
    assert.equal((await snapshot(p)).objects.length,0)
    assert.equal(await p.locator("#sync-state").isVisible(),false)
  }
  async function login(name){
    await p.click("#account")
    await p.fill("#account-dialog input[name=email]",name+"@example.test")
    await p.fill("#account-dialog input[name=password]",process.env.CHECK_PASSWORD)
    await p.locator("#account-dialog").getByRole("button",{name:"Sign in",exact:true}).click()
    await p.waitForSelector("#account.avatar")
  }
  await checkEmpty()
  await login("alex")
  await p.click("#workspace-switch")
  await p.locator("#team-dialog").getByRole("button",{name:/Studio ·/}).click()
  await checkEmpty()
  await rectangle(p,260,330)
  await p.waitForSelector('#file-state:has-text("Draft saved")')
  await p.click("#account")
  // The old page also drops .avatar when it switches to Reconnect.
  // Wait for the new guest document before opening its recovery dialog.
  const guest=p.waitForEvent("framenavigated",frame=>frame===p.mainFrame())
  await p.getByRole("button",{name:"Sign out",exact:true}).click()
  await guest
  await p.waitForSelector("#account:not(.avatar)")
  await checkEmpty()
  await login("mira")
  await p.click("#file-state")
  await p.locator("#recovery").getByRole("button",{name:"Restore",exact:true}).click()
  assert.deepEqual((await snapshot(p)).objects,expected.objects)
  assert.deepEqual(await owner.server(),before)
})

test("removing an offline member blocks the queued save and keeps a local copy",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  const owner=await join(browser,"alex",errors)
  const {page:p}=await join(browser,"mira",errors,trackCable)
  const before=await owner.server()
  await owner.page.waitForSelector("#participants span:nth-child(2)")
  await p.context().setOffline(true)
  await p.evaluate(()=>window.dropCable())
  await rectangle(p,350,350)
  await p.keyboard.press("Control+s")
  await p.locator("#sync-state").filter({hasText:"Offline · 1"}).waitFor()
  await owner.page.locator("#participants span:nth-child(2)").waitFor({state:"detached"})
  await owner.page.click("#workspace-switch")
  const action=name=>owner.page.locator("#team-dialog").getByRole("button",{name,exact:typeof name==="string"}).click()
  await action("Manage Studio")
  await action(/Mira ·/)
  await action("Remove member…")
  await action("Remove member")
  await owner.page.locator("#participants span:nth-child(2)").waitFor({state:"detached"})
  await p.context().setOffline(false)
  await p.locator("#sync-state").filter({hasText:"Sync needs attention"}).waitFor()
  await p.waitForSelector('#file-state:has-text("Draft saved")',{timeout:9000})
  const local=await snapshot(p)
  assert.equal(local.objects.length,before.objects.length+1)
  await p.waitForSelector("#account.avatar")
  await p.reload()
  await p.locator("#recovery").getByRole("button",{name:"Restore",exact:true}).click()
  assert.deepEqual((await snapshot(p)).objects,local.objects)
  assert.deepEqual(await owner.server(),before)
})
