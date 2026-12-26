import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, until, gesture } from "./team.mjs"

test("parametric shapes share changes, expand and undo",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const a=await join(browser,"alex",errors), b=await join(browser,"mira",errors)
  const {page}=a
  await page.waitForSelector("#participants span:nth-child(2)")
  await page.click('[data-tool="star"]')
  await gesture(page,335,220,150,150)
  await page.mouse.up()
  await page.click("#inspector-toggle")
  await until(async()=> (await a.server()).objects[0]?.primitive?.kind==="star","star")
  const panel=page.locator("#primitive-controls")
  const field=panel.locator("input").first()
  await field.fill("8")
  await field.press("Enter")
  await until(()=>b.reads.some(r=>r.delta?.objects?.put?.some(i=>i.primitive?.sides===8)),"remote points")
  const shape=async()=> (await a.server()).objects[0]
  assert.equal((await shape()).paths[0].nodes.length,16)
  await panel.getByRole("button",{name:"Convert to path"}).click()
  await until(async()=>!(await shape()).primitive,"expanded")
  await page.keyboard.press("Control+z")
  await until(async()=> (await shape()).primitive?.sides===8,"undo")
  assert.deepEqual(errors,[])
})
