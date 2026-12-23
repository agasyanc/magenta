import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { chromium } from "playwright-core"

const url = "http://127.0.0.1:" + Number(process.env.CHECK_PORT) + "/"
const mode = process.env.CHECK_MODE

test("First owner in " + mode + " mode", async () => {
  const browser = await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  try {
    const page = await browser.newPage({viewport:{width:mode==="team"?820:360,height:720}})
    const errors = []
    page.on("pageerror", error => errors.push(error.message))
    page.setDefaultTimeout(7500)
    const click = name => page.getByRole("button",{name,exact:true}).click()
    await page.goto(url)
    assert.equal(page.url(),url+"setup")
    await page.fill("#token","invalid")
    await click("Continue")
    await page.getByText(/Invalid or expired/).waitFor()
    await page.fill("#token",process.env.CHECK_TOKEN)
    await page.press("#token","Enter")
    await page.click("#"+mode)
    if (mode==="team") await page.selectOption("#registration","approval")
    else assert.ok(await page.isHidden("#registration"))
    await page.uncheck("#guest_access")
    assert.ok(await page.isDisabled("#guest_storage"))
    await click("Continue")
    await click("Back")
    assert.ok(!await page.isChecked("#guest_access"))
    await click("Continue")
    const password = randomUUID()
    await page.fill("#name","Artist")
    await page.fill("#email","artist@example.test")
    await page.fill("#password",password)
    await page.fill("#confirm",randomUUID())
    await click("Create owner")
    await page.getByText("Passwords do not match.").waitFor()
    await page.fill("#confirm",password)
    // Race two submissions with the same code. Return only the winning
    // response to the form so we can exercise the rest of the flow.
    const statuses = []
    await page.route(url+"setup", async route => {
      const responses = await Promise.all([route.fetch(), route.fetch()])
      statuses.push(...responses.map(r => r.status()))
      await route.fulfill({response:responses.find(r => r.ok()) ?? responses[0]})
    }, {times:1})
    await click("Create owner")
    await page.waitForSelector("#codes")
    assert.equal(statuses.filter(status => status === 200).length,1)
    assert.ok(statuses.some(status => [403,404,409].includes(status)),String(statuses))
    const download = page.waitForEvent("download")
    await click("Download codes (.txt)")
    const codes = (await readFile(await (await download).path(),"utf8")).trim()
    assert.equal(new Set(codes.split("\n")).size,5)
    assert.ok(codes === await page.textContent("#codes"))
    await page.getByRole("checkbox").check()
    await click("Open Magenta")
    await page.waitForSelector("#account.avatar")
    const state = await (await page.request.get(url+"account")).json()
    assert.equal(state.mode,mode)
    assert.equal(state.registration,mode==="team"?"approval":"closed")
    assert.equal(state.user.role,"owner")
    assert.equal(state.guest,false)
    assert.equal((await page.request.get(url+"setup")).status(),404)
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
})
