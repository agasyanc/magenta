import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, until, rectangle } from "./team.mjs"

test("page guides and frame grids sync while visibility stays local",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const a=await join(browser,"alex",errors), b=await join(browser,"mira",errors)
  const {page}=a
  await page.waitForSelector("#participants span:nth-child(2)")
  await page.keyboard.press("Shift+u")
  await page.waitForSelector("#rulers .ruler.x")
  const drag=async(x,y,u,v)=>{
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(u,v,{steps:5})
    await page.mouse.up()
  }
  await drag(7,320,460,320)
  await until(async()=> (await a.server()).pages?.[0].guides?.length===1,"saved guide")
  assert.equal(await b.page.locator("#rulers").isVisible(),false)
  await b.page.click("#rulers-toggle")
  await b.page.waitForSelector(".page-guide.x span")
  await drag(460,13,500,40)
  await until(async()=> (await a.server()).pages[0].guides[0].position===-50,"moved guide")
  await rectangle(page,335,220)
  await page.keyboard.press("Control+a")
  await page.keyboard.press("Control+Alt+g")
  await page.click("#inspector-toggle")
  const panel=page.locator("#layout-grids")
  await panel.getByRole("button",{name:"Add layout grid"}).click()
  await panel.getByRole("combobox",{name:"Grid type"}).selectOption("square")
  await until(async()=> (await a.server()).objects[0]?.grids?.[0].kind==="square","saved grid")
  await until(()=>b.reads.some(r=>r.delta?.objects?.put?.some(i=>i.grids?.[0].kind==="square")),"grid delta")
  await page.keyboard.press("Escape")
  await page.click("#grids-toggle")
  assert.equal(await page.locator("#grids-toggle").getAttribute("aria-pressed"),"false")
  assert.equal(await b.page.locator("#grids-toggle").getAttribute("aria-pressed"),"true")
  await drag(500,13,4,110)
  await until(async()=> !(await a.server()).pages[0].guides,"remove guide")
  assert.deepEqual(errors,[])
})
