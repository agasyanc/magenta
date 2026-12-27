import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { chromium } from "playwright-core"
import { unzipSync,strFromU8 } from "fflate"
import { join,watchFile,collide,rectangle,until,snapshot } from "./team.mjs"

const fixture="test/fixtures/files/package-v1.magentapack"
const name="Imported artwork"
async function menu(page,title){
  await page.click("#files")
  await page.getByText(title,{exact:true}).click()
}
async function download(page,action){
  const next=page.waitForEvent("download")
  await action()
  return readFile(await (await next).path())
}
async function verifyPackage(page,expected){
  const data=await download(page,()=>menu(page,"Export .magentapack copy"))
  const files=unzipSync(data)
  assert.deepEqual(JSON.parse(strFromU8(files["document.json"])),{...expected,assets:[]})
  const {resources}=JSON.parse(strFromU8(files["manifest.json"]))
  assert.deepEqual(resources.map(({id,path})=>({id,data:Buffer.from(files[path]).toString("base64")})),expected.assets)
  assert.equal(resources[0].path,resources[1].path)
}

test("imported package keeps shared originals through conflicts, restore and revocation",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  const owner=await join(browser,"alex",errors),member=await join(browser,"mira",errors)
  const p=owner.page,q=member.page
  const picker=p.waitForEvent("filechooser")
  await menu(p,"Open local file…")
  await (await picker).setFiles(fixture)
  await p.getByText("Opened locally · package-v1.magentapack",{exact:true}).waitFor()
  const original={...await snapshot(p),name}
  assert.equal(original.pages.length,2)
  assert.equal(original.assets.length,2)
  await menu(p,"Server files…")
  await p.fill("#server-files form input",name)
  const created=p.waitForResponse(r=>r.request().method()==="POST" && r.url().endsWith("/server_files"))
  await p.click("#server-files form button")
  const response=await created
  assert.ok(response.ok())
  const endpoint=response.url()+"/"+(await response.json()).id
  await p.waitForSelector('#file-state:has-text("Server saved")')
  const a=watchFile(p,endpoint,owner.workspace),b=watchFile(q,endpoint,member.workspace)
  const button=(page,name)=>page.getByRole("button",{name,exact:true}).click()
  async function open(){
    await menu(q,"Server files…")
    await button(q,"Open "+name)
    await q.getByText("Live editing · "+name,{exact:true}).first().waitFor()
    await q.waitForSelector("#participants span:nth-child(2)")
  }
  await open()
  async function compare(revision,count){
    await until(async()=>(await a.server()).revision===revision,"server revision "+revision)
    if(revision) await until(()=>[a,b].every(peer=>peer.reads.some(r=>r.lock_version===revision) ||
      peer.writes.some(w=>w.lock_version===revision-1 && w.status===200)),"both peers at "+revision)
    const {revision:actual,...doc}=await a.server()
    assert.equal(actual,revision)
    assert.equal(doc.objects.length,count)
    for(const page of [p,q]){
      await page.waitForSelector('#file-state[data-state="clean"]')
      assert.deepEqual(await snapshot(page),doc)
    }
    return doc
  }
  assert.deepEqual(await compare(0,2),original)
  await q.click("#pages")
  await q.locator("#page-list").getByRole("button",{name:"Two",exact:true}).click()
  await collide(a,b,(page,i)=>rectangle(page,i ? 740 : 240,290),endpoint)
  const merged=await compare(2,4)
  assert.deepEqual(merged.objects.map(o=>o.pageId),["p1","p1","p2","p2"])
  assert.deepEqual(merged.assets,original.assets)
  for(const write of [...a.writes,...b.writes]){
    assert.equal(write.delta.assets,undefined)
    assert.equal(write.content,undefined)
    assert.equal(write.delta.objects.put.length,1)
  }
  t.diagnostic("Concurrent page edits converged after a real 409 response")
  const png=await readFile("public/icon.png","base64")
  await q.locator("canvas").first().evaluate((canvas,data)=>{
    const transfer=new DataTransfer()
    transfer.items.add(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],"icon.png",{type:"image/png"}))
    canvas.dispatchEvent(new DragEvent("drop",{dataTransfer:transfer,clientX:440,clientY:180}))
  },png)
  const later=await compare(3,5)
  assert.equal(later.assets.length,3)
  assert.equal(later.assets.at(-1).data,png)
  await verifyPackage(p,later)
  const versions=p.locator("#versions")
  await menu(p,"Version history…")
  await versions.getByRole("button",{name:/^Version 1/}).click()
  await button(versions,"Restore…")
  await button(versions,"Confirm restore")
  await versions.waitFor({state:"hidden"})
  await until(()=>b.reads.some(r=>r.lock_version===4),"remote restore")
  assert.deepEqual(await a.server(),{revision:4,...original})
  for(const page of [p,q]) assert.deepEqual(await snapshot(page),original)
  await verifyPackage(q,original)
  await menu(p,"Version history…")
  await versions.getByRole("button",{name:/^Version 4/}).click()
  const previous=await download(p,()=>button(versions,"Download"))
  assert.deepEqual(JSON.parse(previous),later)
  await p.keyboard.press("Escape")
  t.diagnostic("Restore created revision 4 and retained all three assets in revision 3")

  async function restrict(enabled){
    await menu(p,"Server files…")
    await button(p,"Options for "+name)
    await button(p,"Document access…")
    const panel=p.locator("#team-dialog")
    await button(panel,enabled ? "Restrict access" : "Enable inheritance")
    await panel.getByRole("button",{name:enabled ? "Enable inheritance" : "Restrict access",exact:true}).waitFor()
    await button(panel,"Close dialog")
    await panel.waitFor({state:"hidden",timeout:3500})
    await button(p.locator("#server-files"),"Close dialog")
    await p.locator("#server-files").waitFor({state:"hidden",timeout:3500})
  }
  async function denied(){
    for(const suffix of ["","/preview","/versions","/versions/3"]){
      const response=await q.request.get(endpoint+suffix,{headers:{"X-Magenta-Workspace":member.workspace}})
      assert.ok([403,404].includes(response.status()),suffix+" "+response.status())
    }
    await q.locator("#participants span").first().waitFor({state:"detached"})
  }
  await restrict(true)
  await q.getByText(/Access to this document ended/).waitFor()
  await denied()
  await verifyPackage(q,original)
  await restrict(false)
  await open()
  await q.context().setOffline(true)
  await q.waitForFunction(()=>!navigator.onLine)
  await rectangle(q,320,500)
  await q.waitForSelector('#file-state:has-text("Draft saved")')
  const local=await snapshot(q)
  assert.equal(local.objects.length,3)
  await q.keyboard.press("Control+s")
  await q.waitForSelector('#sync-state:has-text("Offline")')
  await restrict(true)
  const queued=q.waitForResponse(r=>r.url()===endpoint && r.request().method()==="PATCH")
  await q.context().setOffline(false)
  const rejected=await queued
  assert.ok([403,404].includes(rejected.status()))
  assert.equal(rejected.request().postDataJSON().lock_version,4)
  await q.waitForSelector('#sync-state:has-text("Sync needs attention")')
  await denied()
  await q.waitForSelector('#file-state:has-text("Draft saved")')
  assert.deepEqual(await snapshot(q),local)
  await verifyPackage(q,local)
  await q.click("#sync-state")
  const queue=q.locator("#sync-queue")
  const recovered=await download(q,()=>button(queue,"Download"))
  assert.deepEqual(JSON.parse(recovered),local)
  await button(queue,"Close dialog")
  t.diagnostic("Offline PATCH rejected with "+rejected.status()+", local package and queue download intact")
  assert.deepEqual(await a.server(),{revision:4,...original})
  await rectangle(p,260,300)
  await until(async()=>(await a.server()).revision===5,"owner editing after revocation")
  assert.deepEqual(await snapshot(q),local)
  assert.ok(!b.reads.some(r=>r.lock_version===5))
  assert.deepEqual((await owner.server()).objects,[])
  await restrict(false)
  await open()
  assert.deepEqual(await snapshot(q),await snapshot(p))
  assert.equal((await a.server()).revision,5)
  await q.waitForSelector('#sync-state:has-text("Sync needs attention")')
})
