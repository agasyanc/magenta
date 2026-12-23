import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"

const url = "http://127.0.0.1:"+Number(process.env.CHECK_PORT)

test("recent files sync across profiles and open in their own workspace",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  const button=(page,name)=>page.getByRole("button",{name,exact:true})
  const login=async()=>{
    const page=await browser.newPage({viewport:{width:1100,height:740}})
    page.setDefaultTimeout(16000)
    page.on("pageerror",error=>errors.push(error.message))
    await page.goto(url)
    await page.click("#account.palka-button")
    await page.fill("#account-dialog input[name=email]","alex@example.test")
    await page.fill("#account-dialog input[name=password]",process.env.CHECK_PASSWORD)
    await page.locator("#account-dialog").getByRole("button",{name:"Sign in",exact:true}).click()
    await page.locator(".library-home[open]").waitFor()
    return page
  }
  const first=await login()
  await first.locator(".empty-library").waitFor()
  await first.locator(".library-start select").selectOption({label:"Studio"})
  const recorded=first.waitForResponse(r=>r.url().endsWith("/recent") && r.request().method()==="POST")
  await button(first,"Open Bloom").click()
  assert.equal((await recorded).status(),204)
  const other=await login()
  await other.locator(".library-cover img").waitFor()
  await other.getByText("Studio · Brand",{exact:true}).waitFor()
  await other.screenshot({path:"tmp/recent-home.png"})
  await other.setViewportSize({width:375,height:720})
  await other.screenshot({path:"tmp/recent-small.png"})
  assert.ok(await other.locator("#server-files").evaluate(d=>d.scrollWidth<=d.clientWidth))
  await button(other,"Open Bloom").click()
  await other.locator("#workspace-switch").filter({hasText:"Studio"}).waitFor()
  await other.reload()
  await first.bringToFront()
  await first.reload()
  await button(first,"Open Bloom").waitFor()
  await other.bringToFront()
  await button(other,"Remove Bloom from Recent").click()
  await other.getByText(/Open a server file to see/).waitFor()
  await first.bringToFront()
  // Independent headless contexts may both stay focused. Allow one 20s refresh cycle.
  await first.getByText(/Open a server file to see/).waitFor({timeout:30000})
  await first.getByTitle("All files",{exact:true}).click()
  await button(first,"Open Bloom").waitFor()
  await button(first,"Blank canvas").click()
  await first.locator("#server-files").waitFor({state:"hidden"})
  await first.goto(url+"/?canvas")
  await first.waitForSelector("#file-state.palka-button")
  await first.click("#files",{timeout:3000})
})
