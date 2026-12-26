import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, until, rectangle } from "./team.mjs"

test("two editors cut and reconnect a path without replacing its layer",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const a=await join(browser,"alex",errors), b=await join(browser,"mira",errors)
  const {page}=a
  await page.waitForSelector("#participants span:nth-child(2)")
  await rectangle(page,335,220)
  await until(async()=> (await a.server()).objects.length===1,"original")
  const original=(await a.server()).objects[0]
  await page.click("#inspector-toggle")
  await page.click('[data-tool="knife"]')
  await page.mouse.click(375,220)
  const action=name=>page.locator("#point-actions").getByRole("button",{name,exact:true}).click()
  const path=async()=> (await a.server()).objects[0].paths[0]
  await until(async()=>!(await path()).closed,"open contour")
  await action("Merge points")
  await until(async()=> (await path()).closed && (await path()).nodes.length===5,"merged ends")
  await page.keyboard.press("k")
  await page.mouse.move(380,200)
  await page.mouse.down()
  await page.mouse.move(380,310,{steps:6})
  await page.mouse.up()
  await until(async()=> (await a.server()).objects[0].paths.length===2,"two cuts")
  await until(()=>b.reads.some(r=>r.delta?.objects?.put?.some(i=>i.id===original.id && i.paths.length===2)),"remote cut")
  await page.keyboard.press("Control+z")
  await until(async()=> (await path()).closed,"undo")
  assert.equal((await a.server()).objects[0].id,original.id)
  assert.deepEqual(errors,[])
})
