import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, until, rectangle } from "./team.mjs"

test("two editors update and reset linked paint, text and image overrides",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const a=await join(browser,"alex",errors), b=await join(browser,"mira",errors)
  const {page}=a
  await page.waitForSelector("#participants span:nth-child(2)")
  const action=(p,name)=>p.locator("#layers").getByRole("button",{name,exact:true}).click()
  for (const p of [page,b.page]) await p.click("#layers-toggle")
  await rectangle(page,335,220)
  await page.keyboard.press("t")
  await page.mouse.click(350,350)
  await page.keyboard.type("Original")
  await page.keyboard.press("Escape")
  const blue=await page.locator("canvas").first().evaluate(async canvas=>{
    const source=document.createElement("canvas")
    source.width=source.height=40
    const ctx=source.getContext("2d")
    ctx.fillStyle="red"
    ctx.fillRect(0,0,40,40)
    const transfer=new DataTransfer()
    transfer.items.add(new File([await new Promise(resolve=>source.toBlob(resolve))],"red.png",{type:"image/png"}))
    canvas.dispatchEvent(new DragEvent("drop",{dataTransfer:transfer,clientX:480,clientY:320}))
    ctx.fillStyle="blue"
    ctx.fillRect(0,0,40,40)
    return source.toDataURL().split(",")[1]
  })
  await page.waitForSelector('[data-kind="image"]')
  await page.keyboard.press("Control+a")
  await action(page,"Component")
  await action(page,"Insert")
  await action(page,"Overrides")
  const panel=page.locator("#overrides")
  const layer=panel.locator("select").first()
  await layer.selectOption({index:1})
  const text=panel.locator("textarea")
  await text.fill("Local")
  await text.press("Enter")
  const changed=async()=> (await a.server()).objects.find(item=>item.instanceOf)?.overrides ?? []
  await until(async()=> (await changed()).some(o=>o.value==="Local"),"instance text")
  await layer.selectOption({index:0})
  const color=panel.locator('input[type=color]').first()
  await color.fill("#ff0066")
  await until(async()=> (await changed()).some(o=>o.path.at(-1)==="color"),"instance color")
  await until(()=>b.reads.some(r=>r.delta?.objects?.put?.some(i=>i.overrides?.length===2)),"remote overrides")
  await b.page.locator('[data-kind="instance"] .layer-name').click()
  await action(b.page,"Overrides")
  const remote=b.page.locator("#overrides")
  assert.equal(await remote.locator("textarea").inputValue(),"Local")
  await remote.getByRole("button",{name:"Reset Text",exact:true}).click()
  await until(async()=> (await changed()).length===1,"individual reset")
  assert.equal(await remote.locator("textarea").inputValue(),"Original")
  await remote.getByRole("button",{name:"Reset all"}).click()
  await until(async()=> (await a.server()).version===14,"all overrides removed")
  await remote.locator("select").first().selectOption({index:2})
  await remote.locator('input[type="file"]').setInputFiles({name:"blue.png",mimeType:"image/png",buffer:Buffer.from(blue,"base64")})
  await until(async()=> (await changed()).some(o=>o.path[0]==="assetId"),"replacement image")
  assert.equal((await a.server()).assets.length,2)
  await remote.getByRole("button",{name:"Reset Image",exact:true}).click()
  await until(async()=> (await a.server()).assets.length===1,"released image")
  assert.deepEqual(errors,[])
})
