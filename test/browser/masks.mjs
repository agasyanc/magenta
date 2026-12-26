import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, until, rectangle } from "./team.mjs"

test("two editors create, invert and release an alpha mask",async t=>{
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
  const button=(p,name)=>p.locator("#mask-actions").getByRole("button",{name,exact:true})
  await button(page,"Use as mask").click()
  await until(async()=> (await a.server()).objects[0]?.maskId,"mask")
  const peer=b.page
  await peer.click("#inspector-toggle")
  await until(async()=>{
    await peer.keyboard.press("Control+a")
    return button(peer,"Invert").isVisible()
  },"peer mask")
  await button(peer,"Invert").click()
  await until(async()=> (await a.server()).objects[0]?.maskInverted,"inverse")
  await until(async()=> (await button(page,"Invert").getAttribute("aria-pressed"))==="true","peer inversion")
  await page.click("#layers-toggle")
  await page.waitForSelector('#layers [title^="Alpha mask"]')
  await button(page,"Edit mask").click()
  await page.waitForSelector('#layers [aria-selected="true"] [title^="Alpha mask"]')
  await page.keyboard.press("Escape")
  await page.keyboard.press("Control+a")
  await button(page,"Release").click()
  await until(async()=> (await a.server()).objects.length===2,"release")
  assert.deepEqual(errors,[])
})
