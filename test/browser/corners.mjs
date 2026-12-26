import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, until, rectangle } from "./team.mjs"

test("two editors share independent radii, smoothing and reset",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const a=await join(browser,"alex",errors), b=await join(browser,"mira",errors)
  const {page}=a
  await page.waitForSelector("#participants span:nth-child(2)")
  await rectangle(page,335,220)
  await until(async()=> (await a.server()).objects.length===1,"original")
  await page.keyboard.press("Control+a")
  await page.click("#inspector-toggle")
  const panel=page.locator("#corner-controls")
  const input=i=>panel.locator("input").nth(i)
  const edit=async(i,v)=>{
    await input(i).fill(String(v))
    await input(i).press("Enter")
  }
  const nodes=async()=> (await a.server()).objects[0].paths[0].nodes
  await edit(0,14)
  await until(async()=> (await nodes()).every(n=>n.radius===14),"shared radius")
  await panel.getByRole("button",{name:"Independent"}).click()
  await edit(2,22)
  await edit(3,60)
  await until(async()=> (await nodes())[1].smoothing===.6,"local smoothing")
  assert.deepEqual((await nodes()).map(n=>n.radius),[14,22,14,14])
  await until(()=>b.reads.some(r=>r.delta?.objects?.put?.some(i=>i.paths?.[0].nodes[1].smoothing===.6)),"remote smoothing")
  await panel.getByRole("button",{name:"Reset",exact:true}).click()
  await until(async()=> (await nodes()).every(n=>!n.radius && !n.smoothing),"reset corners")
  await page.keyboard.press("Control+z")
  await until(async()=> (await nodes())[1].smoothing===.6,"undo reset")
  assert.deepEqual(errors,[])
})
