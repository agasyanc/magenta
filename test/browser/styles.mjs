import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, until, rectangle } from "./team.mjs"

test("two editors share document colors, switch themes and detach a property",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const a=await join(browser,"alex",errors), b=await join(browser,"mira",errors)
  const {page}=a
  await page.waitForSelector("#participants span:nth-child(2)")
  await rectangle(page,335,220)
  await page.keyboard.press("Control+a")
  for (const p of [page,b.page]) {
    await p.click("#inspector-toggle")
    await p.locator("#styles summary").click()
  }
  const styles=page.locator("#styles"),remote=b.page.locator("#styles")
  await styles.getByRole("button",{name:"Save as style"}).click()
  await until(async()=> (await a.server()).objects[0]?.links?.length===1,"saved color")
  const name=styles.getByRole("textbox",{name:"Style name"})
  await name.fill("Accent")
  await name.press("Enter")
  await until(async()=> (await a.server()).library.entries[0].name==="Accent","rename")
  const color=styles.locator("input[type=color]").last()
  await color.fill("#ff0066")
  await until(async()=> (await a.server()).library.entries[0].dark.includes("255"),"dark color")
  await until(()=>b.reads.some(r=>r.delta?.library?.entries[0]?.dark.includes("255")),"library delta")
  await remote.getByRole("combobox",{name:"Document theme"}).selectOption("dark")
  await until(async()=> (await a.server()).objects[0].appearance[0].color.includes("255"),"theme applied")
  await until(async()=>await styles.getByRole("combobox",{name:"Document theme"}).inputValue()==="dark","remote theme")
  await styles.getByRole("button",{name:"Unlink"}).click()
  await until(async()=> !(await a.server()).objects[0].links,"local value")
  await styles.getByRole("combobox",{name:"Document theme"}).selectOption("light")
  await until(async()=> (await a.server()).library.theme==="light","light mode")
  assert.ok((await a.server()).objects[0].appearance[0].color.includes("255"))
  await styles.getByRole("combobox",{name:"Style property"}).selectOption("Effects")
  await styles.getByRole("button",{name:"Save as style"}).click()
  await styles.getByRole("button",{name:"Add effect"}).click()
  await until(async()=> (await a.server()).objects[0].appearance.at(-1).type==="shadow","linked shadow")
  await styles.getByRole("combobox",{name:"Effect 1"}).selectOption("inner")
  await until(async()=> (await a.server()).objects[0].appearance.at(-1).type==="inner","inner shadow")
  await styles.getByRole("button",{name:"Delete style"}).click()
  await until(async()=> (await a.server()).library.entries.length===1,"deleted style")
  assert.equal((await a.server()).objects[0].appearance.at(-1).type,"inner")
  assert.deepEqual(errors,[])
})
