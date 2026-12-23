import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { chromium } from "playwright-core"
import { join, rectangle, snapshot } from "./team.mjs"

async function switchTo(page,team) {
  await page.click("#workspace-switch")
  await page.locator("#team-dialog").getByRole("button",{name:team}).click()
}
async function library(page) {
  await page.click("#files")
  await page.getByText("Server files…",{exact:true}).click()
  return page.locator("#server-files")
}
async function localSave(page) {
  const saved=page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  return JSON.parse(await readFile(await (await saved).path(),"utf8"))
}

test("workspace switching and live membership removal",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const owner=await join(browser,"alex",errors)
  const member=await join(browser,"mira",errors)
  const p=member.page
  const admin=owner.page
  await p.waitForSelector("#participants span:nth-child(2)")

  await t.test("an editor in Studio is a viewer in Lab with a separate library",async()=>{
    await switchTo(p,/Lab · Viewer/)
    const lab=await library(p)
    const sample=lab.getByRole("button",{name:"Open Sample"})
    await sample.waitFor()
    assert.equal(await lab.locator(".library-file").count(),1)
    assert.doesNotMatch(await lab.innerText(),/Internal|Private|Review/)
    assert.equal(await lab.locator("form").isVisible(),false)
    assert.equal(await lab.locator(".file-more").count(),0)
    await sample.click()
    await p.getByText(/View access/).waitFor()
    await rectangle(p,220,210)
    await p.waitForSelector('#file-state:has-text("Draft saved")')
    assert.equal((await localSave(p)).objects.length,1)
    const again=await library(p)
    await again.getByRole("button",{name:"Open Sample"}).click()
    await p.getByText(/View access/).last().waitFor()
    assert.equal((await snapshot(p)).objects.length,0)
    assert.equal((await owner.server()).revision,0)
  })

  await t.test("removing a member closes the live session and leaves a local canvas",async()=>{
    await switchTo(p,/Studio · Editor/)
    const studio=await library(p)
    await studio.getByRole("button",{name:"Open Review"}).click()
    await p.waitForSelector("#participants span:nth-child(2)")
    await rectangle(p,290,300)
    await p.waitForSelector('#file-state:has-text("Server saved")')
    const before=await owner.server()
    assert.equal(before.objects.length,1)
    await admin.click("#workspace-switch")
    const dialog=admin.locator("#team-dialog")
    const action=name=>dialog.getByRole("button",{name,exact:typeof name==="string"}).click()
    await action("Manage Studio")
    await action(/Mira ·/)
    for (const [role,status] of [["viewer","Local"],["editor","Server"]]) {
      await dialog.getByLabel("Workspace role").selectOption(role)
      await action("Save role")
      await p.locator("#file-state").filter({hasText:status}).waitFor({timeout:8000})
      await action(/Mira ·/)
    }
    await action("Remove member…")
    await action("Remove member")
    await p.locator("#participants span").first().waitFor({state:"detached"})
    await p.locator("#file-state").filter({hasText:"Local"}).waitFor({timeout:5000})
    await p.getByText(/Access to this document ended/).waitFor()
    await p.bringToFront()
    await rectangle(p,220,470)
    await p.waitForSelector('#file-state:has-text("Draft saved")')
    assert.equal((await localSave(p)).objects.length,2)
    assert.deepEqual(await owner.server(),before)
    await p.click("#workspace-switch")
    await p.getByRole("button",{name:/Lab · Viewer/}).waitFor()
    assert.doesNotMatch(await p.locator("#team-dialog").innerText(),/Studio/)
  })
  assert.deepEqual(errors,[])
})
