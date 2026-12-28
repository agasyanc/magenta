import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { chromium } from "playwright-core"

const url = "http://127.0.0.1:" + Number(process.env.CHECK_PORT)
let browser
before(async () => {
  browser = await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
})
after(async () => browser?.close())

async function profile(t) {
  const context = await browser.newContext({viewport:{width:1200,height:800}})
  context.setDefaultTimeout(18000)
  const errors = []
  context.on("weberror",e=>errors.push(e.error().message))
  t.after(async () => {
    await context.close()
    assert.deepEqual(errors,[])
  })
  return context
}

async function open(context) {
  const page = await context.newPage()
  await page.goto(url+"?canvas")
  await page.waitForSelector("#file-state.palka-button")
  return page
}

async function crash(page) {
  const session = await page.context().newCDPSession(page)
  const crashed = page.waitForEvent("crash")
  // The target disappears before the protocol command can return.
  void session.send("Page.crash").catch(()=>{})
  await crashed
  await page.close()
}

const state = (page,text)=>page.locator("#file-state").filter({hasText:text}).waitFor()
const queued = page=>page.locator("#sync-state").filter({hasText:"Offline · 1"}).waitFor()
const synced = async page=>{
  await state(page,"Server saved")
  await page.locator("#sync-state").waitFor({state:"hidden"})
}
const save = page=>page.keyboard.press("Control+s")
async function draw(page,x) {
  await page.click('[data-tool="rectangle"]')
  await page.mouse.move(x,220)
  await page.mouse.down()
  await page.mouse.move(x+90,320)
  await page.mouse.up()
  await state(page,"Draft saved")
}

async function menu(page,title) {
  await page.click("#files")
  await page.getByText(title,{exact:true}).click()
}
async function create(page,name) {
  await menu(page,"Server files…")
  await page.fill("#server-files form input",name)
  await page.click("#server-files form button")
}
async function download(page,action) {
  const event = page.waitForEvent("download")
  await action()
  return JSON.parse(await readFile(await (await event).path(),"utf8"))
}
async function files(context,name) {
  const list=await (await context.request.get(url+"/server_files")).json()
  return Promise.all(list.filter(f=>f.name===name).map(async f=>{
    const saved=await (await context.request.get(url+"/server_files/"+f.id)).json()
    return {...saved,objects:JSON.parse(saved.content).objects}
  }))
}

test("a crashed tab recovers the last draft including text still being edited",async t=>{
  const c=await profile(t)
  const p=await open(c)
  await draw(p,240)
  const other=await open(c)
  await other.click("#file-state")
  await other.getByText("No other drafts in this browser.",{exact:true}).waitFor()
  await other.close()
  await p.bringToFront()
  await p.click('[data-tool="text"]')
  await p.mouse.click(550,250)
  await p.keyboard.insertText("Привет из черновика")
  await state(p,"Draft saved")
  await crash(p)
  const q=await open(c)
  const dialog=q.locator("#recovery[open]")
  const file=await download(q,()=>dialog.getByText("Download",{exact:true}).click())
  assert.equal(file.objects.length,2)
  assert.equal(file.objects[1].text,"Привет из черновика")
  await dialog.getByText("Restore",{exact:true}).click()
  await state(q,"Draft saved")
  assert.deepEqual((await download(q,()=>save(q))).objects,file.objects)
  await state(q,"Download started")
  await q.reload()
  await q.click("#file-state")
  await q.getByText("No other drafts in this browser.",{exact:true}).waitFor()
})

// Read both stores in one transaction so the metadata stamp and payload
// refer to the same draft. Include the queued Blob bytes in the comparison.
async function offlineRecords(page) {
  return page.evaluate(async()=>{
    async function records(name,stores) {
      const db=await new Promise((resolve,reject)=>{
        const request=indexedDB.open(name)
        request.onsuccess=()=>resolve(request.result)
        request.onerror=()=>reject(request.error)
      })
      try {
        const tx=db.transaction(stores)
        return await Promise.all(stores.map(store=>new Promise((resolve,reject)=>{
          const all=tx.objectStore(store).getAll()
          all.onsuccess=()=>resolve(all.result)
          all.onerror=()=>reject(all.error)
        })))
      } finally {db.close()}
    }
    const [meta,docs]=await records("magenta-recovery",["drafts","documents"])
    const [queue]=await records("magenta-sync",["outbox"])
    for(const entry of queue) for(const intent of [entry,entry.next]) {
      if(intent) intent.file.blob=await intent.file.blob.text()
    }
    return {meta,docs,queue}
  })
}

test("offline saves coalesce and edits after Save survive a renderer crash separately",async t=>{
  const c=await profile(t)
  const p=await open(c)
  await draw(p,240)
  await c.setOffline(true)
  await create(p,"Offline")
  await queued(p)
  await draw(p,400)
  await save(p)
  await state(p,"Saved locally")
  await queued(p)
  await c.setOffline(false)
  await synced(p)
  const [file]=await files(c,"Offline")
  assert.equal(file.lock_version,0)
  assert.equal(file.objects.length,2)
  await c.setOffline(true)
  await draw(p,550)
  await save(p)
  await queued(p)
  await draw(p,710)
  const before=await offlineRecords(p)
  assert.equal(before.meta.length,1)
  assert.equal(before.docs.length,1)
  assert.equal(before.queue.length,1)
  assert.equal(JSON.parse(before.docs[0].content).objects.length,4)
  assert.equal(JSON.parse(before.queue[0].file.blob).objects.length,3)
  await menu(p,"Export…")
  const panel=p.locator("#artwork-export")
  await panel.getByRole("combobox",{name:"Format"}).selectOption("WebP")
  await panel.getByLabel("File name",{exact:true}).fill("Proof")
  const exported=p.waitForEvent("download")
  await panel.getByRole("button",{name:"Download WebP"}).click()
  const artwork=await exported
  assert.equal(artwork.suggestedFilename(),"Proof.webp")
  assert.equal((await readFile(await artwork.path())).toString("ascii",8,12),"WEBP")
  await state(p,"Draft saved")
  await queued(p)
  assert.deepEqual(await offlineRecords(p),before)
  await crash(p)
  await c.setOffline(false)
  const q=await c.newPage()
  const uploaded=q.waitForResponse(r=>r.request().method()==="PATCH")
  await q.goto(url)
  assert.equal((await uploaded).status(),200)
  const [updated]=await files(c,"Offline")
  assert.equal(updated.lock_version,1)
  assert.equal(updated.objects.length,3)
  await q.locator("#recovery[open]").getByText("Restore",{exact:true}).click()
  await state(q,"Draft saved")
  const local=await download(q,()=>save(q))
  assert.equal(local.objects.length,4)
  assert.equal((await files(c,"Offline"))[0].content,updated.content)
})

test("conflicting changes stay downloadable and Save as new keeps both versions",async t=>{
  const c=await profile(t)
  const p=await open(c)
  await draw(p,240)
  await create(p,"Conflict")
  await synced(p)
  const other=await open(await profile(t))
  await menu(other,"Server files…")
  await other.getByRole("button",{name:"Open Conflict"}).click()
  await other.getByText("Opened from server · Conflict",{exact:true}).waitFor()
  await c.setOffline(true)
  await draw(p,400)
  await save(p)
  await queued(p)
  await draw(other,700)
  await save(other)
  await synced(other)
  const [remote]=await files(other.context(),"Conflict")
  await c.setOffline(false)
  await p.locator("#sync-state").filter({hasText:"Sync needs attention"}).click()
  const queue=p.locator("#sync-queue[open]")
  const local=await download(p,()=>queue.getByText("Download",{exact:true}).click())
  assert.equal(local.objects.length,2)
  assert.notDeepEqual(local.objects,remote.objects)
  await queue.getByText("Save as new",{exact:true}).click()
  await synced(p)
  const both=await files(c,"Conflict")
  assert.equal(both.length,2)
  assert.equal(both.find(f=>f.id===remote.id).content,remote.content)
  assert.deepEqual(both.find(f=>f.id!==remote.id).objects,local.objects)
})

test("lost creation response retries without duplicating a committed file",async t=>{
  const c=await profile(t)
  const p=await open(c)
  await draw(p,240)
  const tokens=[]
  await p.route("**/server_files",async route=>{
    if (route.request().method()!=="POST") return route.continue()
    tokens.push(route.request().headers()["idempotency-key"])
    if (tokens.length>1) return route.continue()
    const response=await route.fetch()
    assert.equal(response.status(),201)
    await route.abort("connectionreset")
  })
  await create(p,"Lost response")
  await synced(p)
  assert.equal(tokens.length,2)
  assert.ok(tokens[0])
  assert.equal(tokens[0],tokens[1])
  assert.equal((await files(c,"Lost response")).length,1)
})

test("blocked IndexedDB warns and leaves manual download available",async t=>{
  const c=await profile(t)
  await c.addInitScript(()=>Object.defineProperty(window,"indexedDB",{get(){throw new Error("Storage blocked")}}))
  const p=await open(c)
  await state(p,"Drafts unavailable")
  await p.click('[data-tool="rectangle"]')
  await p.mouse.move(350,220)
  await p.mouse.down()
  await p.mouse.move(430,300)
  await p.mouse.up()
  await state(p,"Draft failed")
  const local=await download(p,()=>save(p))
  assert.equal(local.objects.length,1)
})

test("restarting Chrome preserves a queued animation, embedded image and newer local draft",async t=>{
  const launch=async()=>{
    const c=await chromium.launchPersistentContext(process.env.CHECK_PROFILE,{
      channel:"chrome",args:["--enable-unsafe-swiftshader"],viewport:{width:1200,height:800}
    })
    c.setDefaultTimeout(18000)
    t.after(()=>c.close())
    return c
  }
  const c=await launch()
  const p=await open(c)
  const chooser=p.waitForEvent("filechooser")
  await menu(p,"Open local file…")
  await (await chooser).setFiles("docs/timeline.magenta")
  await p.getByText(/Opened locally/).waitFor()
  const png=await readFile("public/icon.png","base64")
  await p.locator("canvas").first().evaluate((canvas,data)=>{
    const transfer=new DataTransfer()
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    transfer.items.add(new File([bytes],"icon.png",{type:"image/png"}))
    canvas.dispatchEvent(new DragEvent("drop",{dataTransfer:transfer,clientX:830,clientY:300}))
  },png)
  await state(p,"Draft saved")
  const original=await download(p,()=>menu(p,"Download .magenta copy"))
  assert.equal(original.assets[0].data,png)
  assert.ok(original.objects.some(item=>item.tracks?.length))
  await c.setOffline(true)
  await create(p,"Restart")
  await queued(p)
  await draw(p,240)
  await c.close()

  const reopened=await launch()
  const q=await open(reopened)
  await q.locator("#recovery[open]").getByText("Restore",{exact:true}).click()
  await state(q,"Draft saved")
  await q.locator("#sync-state").waitFor({state:"hidden"})
  const local=await download(q,()=>save(q))
  const rows=await files(reopened,"Restart")
  assert.equal(rows.length,1)
  const remote=JSON.parse(rows[0].content)
  assert.deepEqual(remote.objects,original.objects)
  assert.deepEqual(remote.assets,original.assets)
  assert.deepEqual(remote.timeline,original.timeline)
  assert.deepEqual(local.assets,remote.assets)
  assert.deepEqual(local.timeline,remote.timeline)
  assert.equal(local.objects.length,remote.objects.length+1)
})

async function importArtwork(page,place=false) {
  const png=await readFile("public/icon.png","base64")
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 180">
    <defs><linearGradient id="ink"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient>
    <clipPath id="crop"><circle cx="64" cy="64" r="52"/></clipPath></defs>
    <rect width="300" height="180" fill="url(#ink)"/>
    <g clip-path="url(#crop)"><image width="128" height="128" href="data:image/png;base64,${png}"/></g>
    <text x="140" y="95" font-family="Inter">Offline</text></svg>`
  await loadLocal(page,{name:"Offline.svg",mimeType:"image/svg+xml",buffer:Buffer.from(svg)},place)
  await state(page,place?"Draft saved":"Local")
  const copy=await download(page,()=>menu(page,"Download .magenta copy"))
  assert.equal(copy.assets.length,1)
  assert.equal(copy.assets[0].data,png)
  assert.ok(copy.objects.some(o=>o.maskId))
  assert.ok(copy.objects.some(o=>o.text==="Offline"))
  assert.ok(copy.objects.some(o=>o.appearance))
  return copy
}

async function loadLocal(page,file,place=false) {
  const chooser=page.waitForEvent("filechooser")
  await menu(page,place?"Place SVG…":"Open local file…")
  await (await chooser).setFiles(file)
  if(!place) await page.getByText("Opened locally · "+file.name,{exact:true}).waitFor()
}

test("SVG opens, saves and reopens offline in both native formats",async t=>{
  const c=await profile(t)
  const p=await open(c)
  await c.setOffline(true)
  await p.waitForFunction(()=>!navigator.onLine)
  const source=await importArtwork(p)
  for(const [name,label] of [["Copy.magenta","Save locally"],["Copy.magentapack","Save as .magentapack"]]){
    const event=p.waitForEvent("download")
    await menu(p,label)
    const file=await event
    assert.ok(file.suggestedFilename().endsWith(name.slice(4)))
    await loadLocal(p,{name,mimeType:"application/octet-stream",buffer:await readFile(await file.path())})
    const reopened=await download(p,()=>menu(p,"Download .magenta copy"))
    assert.deepEqual(reopened.objects,source.objects)
    assert.deepEqual(reopened.assets,source.assets)
  }
  const placed=await importArtwork(p,true)
  assert.equal(placed.id,source.id)
  assert.ok(placed.objects.length>source.objects.length)
  const next=p.waitForEvent("download")
  await save(p)
  const file=await next
  assert.ok(file.suggestedFilename().endsWith(".magentapack"))
  await loadLocal(p,{name:"Updated.magentapack",mimeType:"application/octet-stream",buffer:await readFile(await file.path())})
  const updated=await download(p,()=>menu(p,"Download .magenta copy"))
  assert.deepEqual(updated.objects,placed.objects)
  assert.deepEqual(updated.assets,placed.assets)
  assert.equal((await offlineRecords(p)).queue.length,0)
})

test("offline SVG placement keeps the server destination and a newer draft survives a crash",async t=>{
  const c=await profile(t)
  const p=await open(c)
  await draw(p,240)
  await create(p,"Placed")
  await synced(p)
  const [before]=await files(c,"Placed")
  await c.setOffline(true)
  await p.waitForFunction(()=>!navigator.onLine)
  const placed=await importArtwork(p,true)
  await save(p)
  await queued(p)
  await state(p,"Saved locally")
  await p.locator("canvas").first().focus()
  await p.keyboard.press("ArrowRight")
  await state(p,"Draft saved")
  const edited=await download(p,()=>menu(p,"Download .magenta copy"))
  assert.notDeepEqual(edited.objects,placed.objects)
  const {docs,queue}=await offlineRecords(p)
  assert.equal(docs.length,1)
  assert.equal(queue.length,1)
  assert.deepEqual(JSON.parse(queue[0].file.blob).objects,placed.objects)
  assert.deepEqual(JSON.parse(docs[0].content).objects,edited.objects)
  await crash(p)
  await c.setOffline(false)
  const q=await c.newPage()
  const uploaded=q.waitForResponse(r=>r.request().method()==="PATCH")
  await q.goto(url+"?canvas")
  assert.equal((await uploaded).status(),200)
  const saved=await files(c,"Placed")
  assert.equal(saved.length,1)
  assert.equal(saved[0].id,before.id)
  assert.equal(saved[0].lock_version,before.lock_version+1)
  assert.deepEqual(saved[0].objects,placed.objects)
  assert.deepEqual(JSON.parse(saved[0].content).assets,placed.assets)
  await q.locator("#recovery[open]").getByText("Restore",{exact:true}).click()
  await state(q,"Draft saved")
  await c.setOffline(true)
  const restored=await download(q,()=>save(q))
  assert.deepEqual(restored.objects,edited.objects)
  assert.deepEqual(restored.assets,edited.assets)
  assert.equal((await offlineRecords(q)).queue.length,0)
})

test("an already loaded tab can recover a local SVG draft entirely offline",async t=>{
  const c=await profile(t)
  const standby=await open(c)
  const p=await open(c)
  await c.setOffline(true)
  await p.waitForFunction(()=>!navigator.onLine)
  const source=await importArtwork(p)
  await p.locator("canvas").first().focus()
  await p.keyboard.press("Control+a")
  await p.keyboard.press("ArrowRight")
  await state(p,"Draft saved")
  const edited=await download(p,()=>menu(p,"Download .magenta copy"))
  assert.notDeepEqual(edited.objects,source.objects)
  const before=await offlineRecords(p)
  assert.equal(before.docs.length,1)
  await loadLocal(p,{name:"Broken.svg",mimeType:"image/svg+xml",buffer:Buffer.from("<svg>")},true)
  await p.getByText("Invalid SVG document.",{exact:true}).waitFor()
  assert.deepEqual(await offlineRecords(p),before)
  await crash(p)
  await standby.bringToFront()
  await standby.waitForFunction(()=>!navigator.onLine)
  await standby.click("#file-state")
  await standby.locator("#recovery[open]").getByText("Restore",{exact:true}).click()
  await state(standby,"Draft saved")
  const copy=await download(standby,()=>save(standby))
  assert.deepEqual(copy.objects,edited.objects)
  assert.deepEqual(copy.assets,edited.assets)
  assert.equal((await offlineRecords(standby)).queue.length,0)
})
