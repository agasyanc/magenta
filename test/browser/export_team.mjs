import {holdJPEG} from "./export_worker.mjs"
import {test} from "node:test"
import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {chromium} from "playwright-core"
import {join,rectangle,snapshot,until} from "./team.mjs"

test("a remote delta during encoding keeps the export pinned and the shared history live",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const a=await join(browser,"alex",errors),b=await join(browser,"mira",errors)
  const p=a.page
  for (const {page} of [a,b]) await page.waitForSelector("#participants span:nth-child(2)")
  async function revision(n,reader) {
    await until(()=>reader.reads.some(r=>r.lock_version===n),"remote revision "+n)
    for (const {page} of [a,b]) await page.waitForSelector('#file-state[data-state="clean"]')
    const doc=await a.server()
    assert.equal(doc.revision,n)
    return doc
  }
  const panel=p.locator("#artwork-export")
  async function open(){
    await p.click("#files")
    await p.getByText("Export…",{exact:true}).click()
    await panel.getByRole("combobox",{name:"Export area"}).selectOption({label:"Current page"})
    await panel.locator(".primary:enabled").waitFor()
    return panel.locator("img").evaluate(img=>img.naturalWidth)
  }
  async function download(format){
    const event=p.waitForEvent("download")
    await panel.getByRole("button",{name:"Download "+format}).click()
    const file=await event
    return readFile(await file.path())
  }
  await rectangle(p,205,225)
  const first=await revision(1,b)
  const width=await open()
  const worker=await holdJPEG(p)
  const format=panel.getByRole("combobox",{name:"Format"})
  await format.selectOption("JPEG")
  await until(()=>worker.evaluate(()=>!!self.finishJPEG),"encoding JPEG")
  await rectangle(b.page,720,430)
  const both=await revision(2,a)
  assert.equal(both.objects.length,2)
  await worker.evaluate(()=>self.finishJPEG())
  await panel.locator(".primary:enabled").waitFor()
  assert.equal(await panel.locator("img").evaluate(img=>img.naturalWidth),width)
  // Re-render at a different scale after the remote change.
  await panel.getByRole("button",{name:"2×",exact:true}).click()
  const jpg=await download("JPEG")
  const actual=await p.evaluate(async bytes=>{
    const img=await createImageBitmap(new Blob([new Uint8Array(bytes)]))
    const w=img.width
    img.close()
    return w
  },Array.from(jpg))
  assert.ok(Math.abs(actual-2*width)<=1)
  assert.deepEqual((await snapshot(p)).objects,both.objects)
  assert.ok(await open()>width*4)
  await download("PNG")
  assert.equal(a.writes.length,1)
  assert.deepEqual(await a.server(),both)
  await p.keyboard.press("Control+z")
  const undone=await revision(3,b)
  assert.deepEqual(undone.objects,both.objects.filter(o=>o.id!==first.objects[0].id))
  await open()
  await format.selectOption("SVG")
  assert.match((await download("SVG")).toString(),/^<svg /)
  await p.keyboard.press("Control+Shift+z")
  assert.deepEqual((await revision(4,b)).objects,both.objects)
  assert.deepEqual((await snapshot(b.page)).objects,both.objects)
  assert.equal(a.writes.length,3)
  assert.equal(b.writes.length,1)
  assert.deepEqual(errors,[])
})
