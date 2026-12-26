import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, until, rectangle } from "./team.mjs"

test("two editors combine vector layers, undo and edit the result",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const a=await join(browser,"alex",errors), b=await join(browser,"mira",errors)
  const {page}=a
  await page.waitForSelector("#participants span:nth-child(2)")
  await rectangle(page,335,220)
  await rectangle(page,375,250)
  await page.keyboard.press("Control+a")
  await page.click("#inspector-toggle")
  await b.page.click("#layers-toggle")
  const combine=(name,modifiers=[])=>page.locator("#path-operations").getByRole("button",{name,exact:true}).click({modifiers})
  const rows=b.page.locator('.layer-row[data-kind="vector"]')
  await until(async()=>await rows.count()===2,"two originals")
  const [base,top]=(await a.server()).objects
  const action=name=>page.locator("#boolean-actions").getByRole("button",{name,exact:true}).click()
  const operation=async()=> (await a.server()).objects[0].operation
  await combine("Union")
  await until(async()=>await operation()==="Union","live union")
  await until(()=>b.reads.some(r=>r.delta?.objects?.put?.some(i=>i.operation==="Union")),"remote live union")
  assert.equal(await rows.count(),2)
  await combine("Intersect")
  await until(async()=>await operation()==="Intersect","switch operation")
  await action("Edit shapes")
  await page.mouse.move(335,220)
  await page.mouse.down()
  await page.mouse.move(321,203,{steps:5})
  await page.mouse.up()
  await until(async()=>JSON.stringify((await a.server()).objects.find(item=>item.id===base.id).paths)!==JSON.stringify(base.paths),"edit operand")
  await page.keyboard.press("Control+z")
  await page.keyboard.press("Escape")
  await action("Flatten")
  await until(async()=>await rows.count()===1,"remote flatten")
  await page.keyboard.press("Control+z")
  await until(async()=>await operation()==="Intersect","undo flatten")
  await action("Release")
  await until(async()=> (await a.server()).objects.length===2,"release")
  await page.keyboard.press("Control+a")
  await combine("Union",["Shift"])
  await until(async()=>await rows.count()===1,"remote union")
  await until(()=>b.reads.some(r=>r.delta?.objects?.remove?.includes(top.id)),"removed operand")
  const result=(await a.server()).objects[0]
  assert.equal(result.id,base.id)
  assert.equal(result.paths[0].nodes.length,8)
  await page.keyboard.press("Control+z")
  await until(async()=>await rows.count()===2,"remote undo")
  await combine("Subtract",["Shift"])
  await until(async()=>await rows.count()===1,"remote subtraction")
  const before=(await a.server()).objects[0]
  await page.mouse.move(335,220)
  await page.mouse.down()
  await page.mouse.move(321,203,{steps:5})
  await page.mouse.up()
  await until(async()=>JSON.stringify((await a.server()).objects[0].paths)!==JSON.stringify(before.paths),"edited anchor")
  assert.deepEqual(errors,[])
})
