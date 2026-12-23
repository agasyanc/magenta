import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { endpoint, until, join, snapshot, gesture, rectangle } from "./team.mjs"
import { chromium } from "playwright-core"

// Hold the second writer until the first has committed. Both requests
// must carry the same starting revision and hit the actual Rails endpoint.
async function collide(first,second,action) {
  const gate=Promise.withResolvers()
  const both=Promise.withResolvers()
  const seen=new Set()
  const handlers=[first,second].map(({page},index)=>async route=>{
    if (route.request().method()!=="PATCH" || seen.has(page)) return route.continue()
    seen.add(page)
    if (seen.size===2) both.resolve()
    await both.promise
    if (index===1) await gate.promise
    await route.continue()
  })
  const peers=[first,second]
  const starts=peers.map(p=>p.writes.length)
  for (const [i,peer] of peers.entries()) await peer.page.route(endpoint,handlers[i])
  try {
    await Promise.all(peers.map(({page},i)=>action(page,i)))
    await until(()=>seen.size===2,"two competing writes")
    await until(()=>first.writes.length>starts[0],"first commit")
    gate.resolve()
    await until(()=>second.writes.length>starts[1],"stale response")
    const [a,b]=peers.map((peer,i)=>peer.writes[starts[i]])
    assert.equal(a.lock_version,b.lock_version)
    assert.equal(a.status,200)
    assert.equal(b.status,409)
  } finally {
    both.resolve()
    gate.resolve()
    for (const [i,peer] of peers.entries()) await peer.page.unroute(endpoint,handlers[i])
  }
}

test("two designers edit the same document",async t=>{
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
    assert.equal(file.objects.length,count)
    for (const {page} of peers) {
      const copy=await snapshot(page)
      assert.deepEqual(copy.objects,file.objects)
      assert.deepEqual(copy.assets,file.assets)
    }
    return file
  }

  await t.test("presence and gesture preview precede a single committed delta",async()=>{
    await rectangle(a.page,205,225,false)
    await b.page.waitForSelector("#peer-selections path[data-preview]")
    await b.page.waitForSelector("#peer-cursors div:not([hidden])")
    assert.equal((await b.server()).revision,0)
    await a.page.mouse.up()
    await b.page.waitForSelector("#peer-selections path[data-preview]",{state:"detached"})
    await compare(1,1)
    assert.equal(a.writes[0].delta.objects.put.length,1)
    assert.equal(b.reads[0].delta.objects.put.length,1)
  })
  let merged
  await t.test("competing insertions merge and undo affects only the author",async()=>{
    await collide(a,b,(p,i)=>rectangle(p,i ? 780 : 220,430))
    merged=await compare(3,3)
    await a.page.keyboard.press("Control+z")
    const undone=await compare(4,2)
    assert.deepEqual(undone.objects,merged.objects.filter(o=>o.id!==a.writes[1].delta.objects.put[0].id))
    await a.page.keyboard.press("Control+Shift+z")
    assert.deepEqual((await compare(5,3)).objects,merged.objects)
  })

  await t.test("two different nodes of a single contour merge by identity",async()=>{
    await collide(a,b,async(p,i)=>{
      await p.keyboard.press("Escape")
      if (i) await gesture(p,289,291,19,21)
      else await gesture(p,205,225,-20,-17)
      await p.mouse.up()
    })
    const next=await compare(7,3)
    const points=doc=>doc.objects[0].paths[0].nodes.map(n=>n.p)
    const before=points(merged)
    const after=points(next)
    assert.equal(after.filter((p,i)=>p.x!==before[i].x).length,2)
  })

  await t.test("the disconnected editor catches up and sends its own unsaved edit",async()=>{
    await b.page.context().setOffline(true)
    await b.page.waitForFunction(()=>!navigator.onLine)
    await rectangle(b.page,550,450)
    await b.page.waitForSelector('#file-state:has-text("Draft saved")')
    await rectangle(a.page,550,210)
    await until(()=>a.writes.some(w=>w.lock_version===7 && w.status===200),"online change")
    assert.equal((await a.server()).objects.length,4)
    await b.page.context().setOffline(false)
    await compare(9,5)
    assert.ok(b.reads.some(r=>r.lock_version===8))
  })

  await t.test("image moves send one changed object without retransmitting its PNG",async()=>{
    const png=await readFile("public/icon.png","base64")
    await a.page.locator("canvas").first().evaluate((canvas,data)=>{
      const transfer=new DataTransfer()
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
      transfer.items.add(new File([bytes],"icon.png",{type:"image/png"}))
      canvas.dispatchEvent(new DragEvent("drop",{dataTransfer:transfer,clientX:855,clientY:280}))
    },png)
    const initial=await compare(10,6)
    assert.equal(initial.assets[0].data,png)
    await a.page.keyboard.press("ArrowRight")
    const moved=await compare(11,6)
    assert.equal(moved.objects.at(-1).center.x,initial.objects.at(-1).center.x+1)
    for (const packet of [a.writes.at(-1),b.reads.at(-1)]) {
      assert.equal(packet.content,undefined)
      assert.equal(packet.delta.assets,undefined)
      assert.equal(packet.delta.objects.put.length,1)
      assert.equal(packet.delta.objects.put[0].type,"image")
    }
    await a.page.keyboard.press("Backspace")
    const removed=await compare(12,5)
    assert.equal(removed.assets.length,0)
    assert.deepEqual(b.reads.at(-1).delta.objects.remove,[initial.objects.at(-1).id])
  })

  await t.test("divergent edits of one node leave the second drawing recoverable locally",async()=>{
    await collide(a,b,async(p,i)=>{
      await p.keyboard.press("Escape")
      await gesture(p,185,208,i ? 37 : 18,16)
      await p.mouse.up()
    })
    await b.page.getByText(/Could not safely combine/).waitFor()
    await b.page.waitForSelector('#file-state:has-text("Draft saved")')
    const accepted=await a.server()
    assert.equal(accepted.revision,13)
    assert.deepEqual((await snapshot(a.page)).objects,accepted.objects)
    const local=await snapshot(b.page)
    assert.notDeepEqual(local.objects,accepted.objects)
    assert.deepEqual(local.objects[0],b.writes.at(-1).delta.objects.put[0])
    await b.page.keyboard.press("Control+s")
    await b.page.waitForSelector('#file-state:has-text("Download started")')
    assert.deepEqual(await a.server(),accepted)
  })
  assert.deepEqual(errors,[])
})
