import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { collide, until, join, snapshot } from "./team.mjs"
import { chromium } from "playwright-core"

test("shared SVG import and concurrent edits",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const a=await join(browser,"alex",errors)
  const b=await join(browser,"mira",errors)
  const peers=[a,b]
  for (const {page} of peers) await page.waitForSelector("#participants span:nth-child(2)")

  async function compare(revision,count) {
    await until(()=>peers.every(p=>p.reads.some(r=>r.lock_version===revision) ||
      p.writes.some(w=>w.status===200 && w.lock_version===revision-1)),"delivery of revision "+revision)
    for (const {page} of peers) await page.waitForSelector('#file-state[data-state="clean"]')
    const file=await a.server()
    assert.equal(file.revision,revision)
    if(count) assert.equal(file.objects.length,count)
    for (const {page} of peers) {
      const copy=await snapshot(page)
      assert.deepEqual(copy.objects,file.objects)
      assert.deepEqual(copy.assets,file.assets)
    }
    return file
  }

  async function place(body,page=a.page){
    const picker=page.waitForEvent("filechooser")
    await page.click("#files")
    await page.getByText("Place SVG…",{exact:true}).click()
    await (await picker).setFiles({name:"Team.svg",mimeType:"image/svg+xml",
      buffer:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160">${body}</svg>`)})
  }
  const png=await readFile("public/icon.png","base64")
  await place(`<defs>
    <linearGradient id="paint"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient>
    <clipPath id="cut"><circle cx="180" cy="50" r="24"/></clipPath></defs>
    <rect width="100" height="40" fill="url(#paint)"/>
    <text font-family="Inter" y="95">Team</text>
    <image y="110" width="32" height="32" href="data:image/png;base64,${png}"/>
    <g clip-path="url(#cut)"><rect x="120" width="120" height="80"/></g>`)
  const initial=await compare(1)
  assert.equal(initial.assets.length,1)
  assert.ok(initial.objects.some(o=>o.maskId))
  assert.ok(initial.objects.some(o=>o.appearance))
  const count=initial.objects.length
  const get=(doc,type)=>doc.objects.find(o=>o.type===type)
  const types=["text","image"]
  for(const {page} of peers) await page.click("#layers-toggle")
  async function move(page,i){
    const id=get(initial,types[i]).id
    await page.click('.layer-row[data-id="'+id+'"] .layer-name')
    await page.locator("canvas").first().focus()
    await page.keyboard.press(i?"ArrowDown":"ArrowRight")
  }
  await collide(a,b,move)
  const merged=await compare(3,count)
  for(const type of types) assert.notDeepEqual(get(merged,type).center,get(initial,type).center)
  assert.deepEqual(initial.assets,merged.assets)
  for(const p of peers) for(const write of p.writes.filter(w=>w.lock_version>0)){
    assert.ok(write.delta)
    assert.ok(!JSON.stringify(write).includes(png.slice(0,100)))
  }
  const shortcut=process.platform==="darwin"?"Meta":"Control"
  await b.page.locator("canvas").first().focus()
  await b.page.keyboard.press(shortcut+"+z")
  const undone=await compare(4,count)
  assert.deepEqual(get(undone,"image"),get(initial,"image"))
  assert.deepEqual(get(undone,"text"),get(merged,"text"))
  await b.page.locator("canvas").first().focus()
  await b.page.keyboard.press(shortcut+"+Shift+z")
  assert.deepEqual((await compare(5,count)).objects,merged.objects)

  const partial='<rect width="32" height="24"/><image href="https://invalid.example/missing.png"/>'
  // Clipboard review leaves live delivery active.
  await a.page.locator("canvas").first().evaluate((el,body)=>{
    el.focus()
    const clipboardData=new DataTransfer()
    clipboardData.setData("image/svg+xml","<svg>"+body+"</svg>")
    el.dispatchEvent(new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData}))
  },partial)
  const confirm=a.page.getByRole("button",{name:"Import supported layers"})
  await confirm.waitFor()
  await move(b.page,1)
  await until(()=>a.reads.some(r=>r.lock_version===6),"remote change during review")
  await confirm.click()
  await a.page.getByText(/Document changed/).waitFor()
  const sixth=await compare(6,count)

  // Place holds the file operation lock. Merge the queued remote edit on release.
  await place(partial)
  await confirm.waitFor()
  await move(b.page,0)
  await until(()=>b.writes.some(w=>w.lock_version===6 && w.status===200),"remote commit during Place")
  await confirm.click()
  const eighth=await compare(8,count+1)
  assert.notDeepEqual(get(eighth,"text").center,get(sixth,"text").center)
  assert.deepEqual(eighth.assets,initial.assets)
  // A staged checkpoint must arrive in one revision and preserve every
  // imported anchor through shared Undo and Redo alongside existing assets.
  const paths=Array.from({length:600},(_,i)=>
    `<path d="M${(i%24)*10} ${Math.floor(i/24)*6}c2 2 6 2 8 0v4h-8Z"/>`)
  await place("<g>"+paths.join("")+"</g>")
  const ninth=await compare(9,count+602)
  assert.deepEqual(ninth.assets,eighth.assets)
  await a.page.locator("canvas").first().focus()
  await a.page.keyboard.press(shortcut+"+z")
  assert.deepEqual((await compare(10,count+1)).objects,eighth.objects)
  await a.page.locator("canvas").first().focus()
  await a.page.keyboard.press(shortcut+"+Shift+z")
  const restored=await compare(11,count+602)
  assert.deepEqual(restored.objects,ninth.objects)

  // A read-only participant can keep a local draft without writing to Studio.
  await a.page.click("#workspace-switch")
  const dialog=a.page.locator("#team-dialog")
  await dialog.getByRole("button",{name:"Manage Studio"}).click()
  await dialog.getByRole("button",{name:/Mira ·/}).click()
  await dialog.getByLabel("Workspace role").selectOption("viewer")
  await dialog.getByRole("button",{name:"Save role"}).click()
  await b.page.locator("#file-state").filter({hasText:"Local"}).waitFor()
  const writes=b.writes.length
  await place('<path d="M0 0H30V20Z"/>',b.page)
  await b.page.waitForSelector('#file-state:has-text("Draft saved")')
  assert.equal((await snapshot(b.page)).objects.length,restored.objects.length+1)
  assert.equal(b.writes.length,writes)
  assert.deepEqual(await a.server(),restored)
  assert.deepEqual(errors,[])
})
