import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, until, rectangle } from "./team.mjs"

test("auto layout wraps, aligns and fills across two editors",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const a=await join(browser,"alex",errors), b=await join(browser,"mira",errors)
  const {page}=a
  await page.waitForSelector("#participants span:nth-child(2)")
  await page.click("#layers-toggle")
  await b.page.click("#layers-toggle")
  await rectangle(page,372,250)
  await rectangle(page,560,310)
  await page.keyboard.press("Control+a")
  await page.keyboard.press("Shift+a")
  await until(async()=> (await a.server()).objects[0]?.layout,"layout frame")
  const [frame,first,second]=(await a.server()).objects
  assert.equal(frame.width,176)
  await page.waitForSelector("#inspector")
  const panel=page.locator("#auto-layout")
  await panel.getByRole("combobox",{name:"Direction"}).selectOption("vertical")
  const gap=panel.locator("input").first()
  await gap.fill("20")
  await gap.press("Enter")
  await panel.getByRole("button",{name:"Align bottom right"}).click()
  await until(async()=> (await a.server()).objects[0].height===152,"hug height")
  const pick=(p,id)=>p.locator('.layer-row[data-id="'+id+'"] .layer-name').click()
  await pick(page,second.id)
  await panel.getByRole("combobox",{name:"Width sizing"}).selectOption("fill")
  await until(async()=> (await a.server()).objects[2].sizing?.x==="fill","fill width")
  await pick(b.page,frame.id)
  await b.page.click("#inspector-toggle")
  const remote=b.page.locator("#auto-layout")
  await until(async()=>await remote.getByRole("combobox",{name:"Width sizing"}).inputValue()==="fixed","parent fixed")
  const field=b.page.locator("#inspector input").nth(2)
  await field.fill("230")
  await field.press("Enter")
  await until(async()=> (await a.server()).objects[0].width===230,"remote resize")
  const box=i=>i.paths[0].nodes.map(n=>n.p.x)
  const [,left,right]=(await a.server()).objects
  assert.equal(left.id,first.id)
  assert.equal(Math.max(...box(right))-Math.min(...box(right)),230)
  assert.equal(Math.max(...box(left)),Math.max(...box(right)))
  assert.deepEqual(errors,[])
})
