import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, rectangle, until } from "./team.mjs"

test("inspect, align, distribute and undo a multi-selection",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const {page,server}=await join(browser,"alex",errors)
  await page.click("#inspector-toggle")
  for (const [x,y] of [[310,220],[430,280],[660,320]]) await rectangle(page,x,y)
  await page.keyboard.press("Control+a")
  const panel=page.locator("#inspector")
  const input=i=>panel.locator("input").nth(i)
  const edit=async(i,v)=>{
    await input(i).fill(String(v))
    await input(i).press("Enter")
  }
  await panel.getByRole("button",{name:"Align top"}).click({timeout:5000})
  await until(async()=>Number(await input(3).inputValue())===66,"aligned height")
  await panel.getByRole("button",{name:"Distribute horizontally"}).click()
  await edit(0,-200)
  await edit(2,400)
  await until(async()=>Number(await input(2).inputValue())===400,"selection width")
  await edit(4,90)
  await until(async()=>Number(await input(3).inputValue())===400,"rotation")
  assert.equal(Number(await input(4).inputValue()),0)
  await panel.getByText("Transform · 3",{exact:true}).click()
  await page.keyboard.press("Control+z")
  await until(async()=>Number(await input(2).inputValue())===400,"undo rotation")
  assert.equal(Number(await input(0).inputValue()),-200)
  await until(async()=> (await server()).objects.length===3,"shared document")
  await panel.getByRole("button",{name:"Keep proportions"}).click()
  await edit(2,200)
  await until(async()=>Number(await input(3).inputValue())===33,"linked dimensions")
  await page.click("#animate")
  await page.click("#layers-toggle")
  await page.locator(".layer-name").first().click()
  await panel.getByText("Animate · Transform").waitFor()
  await edit(0,42)
  await until(async()=> (await server()).objects.some(item=>item.tracks?.some(track=>
    track.path.join(".")==="transform.x" && track.keys.some(key=>key.value===42))),"saved animation")
  assert.deepEqual(errors,[])
})
