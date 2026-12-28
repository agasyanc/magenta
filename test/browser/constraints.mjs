import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, rectangle, until } from "./team.mjs"

test("pin a child on two axes and resize from both frame panels across editors",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const {page,server}=await join(browser,"alex",errors),b=await join(browser,"mira",errors)
  await page.waitForSelector("#participants span:nth-child(2)")
  await rectangle(page,370,240)
  await page.keyboard.press("Control+a")
  await page.keyboard.press("Control+Alt+g")
  await until(async()=> (await server()).objects[0]?.type==="frame","wrapped frame")
  const [frame,child]=(await server()).objects
  for (const p of [page,b.page]) {
    await p.click("#layers-toggle")
    await p.click("#inspector-toggle")
  }
  const pick=(p,id)=>p.locator('.layer-row[data-id="'+id+'"] .layer-name').click()
  await pick(page,child.id)
  await page.getByRole("button",{name:"Pin right",exact:true}).click()
  await page.getByRole("button",{name:"Pin left",exact:true}).click()
  const axis=(p,name)=>p.locator("#constraints").getByRole("combobox",{name})
  await axis(page,"Vertical constraint").selectOption("center")
  await until(async()=> (await server()).objects[1].constraints?.y==="center","saved pins")
  await pick(b.page,child.id)
  await until(async()=> await axis(b.page,"Horizontal constraint").inputValue()==="end","remote pins")
  await pick(page,frame.id)
  // The child and frame share the width field until the selection redraw.
  await page.locator("#frame-panel").waitFor({state:"visible"})
  async function edit(field,value) {
    await field.fill(String(value))
    await field.press("Enter")
  }
  await edit(page.locator("#inspector input").nth(2),frame.width+100)
  await until(async()=> (await server()).objects[0].width===frame.width+100,"width")
  await edit(page.locator("#frame-panel input").nth(2),frame.height+80)
  await until(async()=> (await server()).objects[0].height===frame.height+80,"height")
  const next=(await server()).objects[1]
  const point=i=>i.paths[0].nodes[0].p
  assert.deepEqual(point(next),{x:point(child).x+100,y:point(child).y+40})
  assert.deepEqual(errors,[])
})
