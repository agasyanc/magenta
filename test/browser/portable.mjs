import { test } from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFile,writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { basename,dirname,join } from "node:path"
import { chromium } from "playwright-core"
import { rectangle, snapshot } from "./team.mjs"

const hash=data=>createHash("sha256").update(data).digest("hex")
const path=process.env.CHECK_EXPORT
const old=process.env.CHECK_STAGE!=="current"

test(old?process.env.CHECK_STAGE+" opens, edits and exports the restored document offline":"restore version 57 and download a portable document",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const page=await browser.newPage()
  const errors=[]
  page.setDefaultTimeout(30000)
  page.on("pageerror",error=>errors.push(error.message))
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  await page.goto("http://127.0.0.1:"+process.env.CHECK_PORT+"/?canvas")
  await page.waitForSelector("#file-state.palka-button")
  async function menu(name){
    await page.click("#files")
    await page.getByText(name,{exact:true}).click()
  }
  if(!old){
    await menu("Server files…")
    await page.getByRole("button",{name:"Open Magenta • Bloom",exact:true}).click()
    await page.getByText(/Opened from server/).waitFor()
    await menu("Version history…")
    const click=name=>page.locator("#versions").getByRole("button",{name}).click()
    await click(/^Version 57/)
    await click("Restore…")
    const restored=page.waitForResponse(r=>r.url().endsWith("/versions/56/restore"))
    await click("Confirm restore")
    assert.equal((await restored).status(),200)
    await page.locator("#versions").waitFor({state:"hidden"})
    const download=page.waitForEvent("download")
    await menu("Download .magenta copy")
    await (await download).saveAs(path)
  }
  const doc=JSON.parse(await readFile(path,"utf8"))
  assert.equal(doc.version,12)
  const png=Buffer.from(doc.assets.find(a=>a.id==="original").data,"base64")
  assert.equal(png.length,10*1024*1024)
  assert.equal(hash(png),process.env.CHECK_PNG)
  assert.equal(doc.objects.find(o=>o.type==="vector").paths[0].nodes[0].p.x,456)
  async function open(file){
    const chooser=page.waitForEvent("filechooser")
    await menu("Open local file…")
    await (await chooser).setFiles(file)
    await page.getByText("Opened locally · "+basename(file),{exact:true}).waitFor()
    return snapshot(page)
  }
  await page.context().setOffline(true)
  await page.waitForFunction(()=>!navigator.onLine)
  if(old){
    const copy=await open(path)
    assert.equal(hash(JSON.stringify(copy)),hash(JSON.stringify(doc)))
    await rectangle(page,250,260)
    const edited=await snapshot(page)
    assert.equal(edited.objects.length,doc.objects.length+1)
    assert.equal(hash(JSON.stringify(edited.assets)),hash(JSON.stringify(doc.assets)))
    t.diagnostic("Offline round trip SHA-256 "+hash(JSON.stringify(copy)))
  }
  for(const name of ["timeline","nested-timelines"]){
    const source=fileURLToPath(new URL("../../docs/"+name+".magenta",import.meta.url))
    const exported=join(dirname(path),"export-"+name+".magenta")
    if(old){
      assert.deepEqual(await open(exported),JSON.parse(await readFile(exported,"utf8")))
    } else {
      const current=await open(source)
      assert.ok(current.timeline && current.objects.some(o=>o.tracks?.length))
      await writeFile(exported,JSON.stringify(current))
    }
    t.diagnostic("Checked "+name)
  }
  assert.equal(await page.evaluate(()=>navigator.onLine),false)
})
