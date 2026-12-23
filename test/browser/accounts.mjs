import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { chromium } from "playwright-core"

const url="http://127.0.0.1:"+Number(process.env.CHECK_PORT)+"/"
const email="artist@example.test"
const password=randomUUID()
const errors=[]

async function profile(browser) {
  const page=await browser.newPage()
  page.setDefaultTimeout(15000)
  page.on("pageerror",error=>errors.push(error.message))
  await page.goto(url+"?canvas")
  const dialog=page.locator("#account-dialog")
  const open=()=>page.click("#account.palka-button")
  const click=name=>dialog.getByRole("button",{name,exact:true}).click()
  async function submit(name,fields) {
    for (const [key,value] of Object.entries(fields))
      await dialog.locator("input[name="+key+"]").fill(value)
    await click(name)
  }
  async function login(email,password) {
    await submit("Sign in",{email,password})
    await page.waitForSelector("#account.avatar")
  }
  async function logout() {
    await open()
    await click("Sign out")
    await page.waitForSelector("#account:not(.avatar)")
  }
  async function follow(link) {
    assert.ok(link.startsWith(url+"#"))
    await page.goto("about:blank")
    await page.goto(link.replace("/#","/?canvas#"))
    await dialog.waitFor()
    assert.equal(new URL(page.url()).hash,"")
  }
  const secret=()=>dialog.locator("pre").innerText()
  return {page,dialog,open,click,submit,login,logout,follow,secret}
}

test("account lifecycle without SMTP",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const owner=await profile(browser)
  const artist=await profile(browser)
  const {page,dialog,open,click,submit,login,logout,follow,secret}=artist
  const ownerPassword=process.env.CHECK_PASSWORD
  if (process.env.MAGENTA_REGISTRATION==="approval") {
    await t.test("without guest access a new user waits for approval before opening the editor",async()=>{
      await owner.login("owner@example.test",ownerPassword)
      await owner.page.waitForSelector("canvas")
      await click("Create account")
      await submit("Create account",{name:"Artist",email,password})
      await dialog.getByText(/waiting for administrator approval/i).waitFor()
      await click("I’ve saved my codes")
      await submit("Sign in",{email,password})
      await dialog.getByRole("alert").filter({hasText:/waiting for administrator approval/i}).waitFor()
      assert.equal(await page.locator("canvas").count(),0)
      await owner.open()
      await owner.click("Registration requests")
      await owner.click("Approve "+email)
      await owner.dialog.getByText("No pending requests.").waitFor()
      await login(email,password)
      await page.waitForSelector("canvas")
      await logout()
      await page.waitForSelector("#locked")
    })
    assert.deepEqual(errors,[])
    return
  }
  await owner.open()
  await owner.login("owner@example.test",ownerPassword)
  let original,code
  await t.test("owner revokes an invitation and issues a new email-bound link",async()=>{
    await owner.open()
    await owner.click("Invitations")
    await owner.submit("Create link",{email})
    const first=await owner.secret()
    await owner.click("Done")
    await owner.click("Invitations")
    await owner.click("Revoke")
    await owner.dialog.getByText("Active invitations").waitFor({state:"hidden"})
    await owner.submit("Create link",{email})
    const second=await owner.secret()
    assert.ok(first!==second)
    await owner.click("Done")
    await follow(first)
    await submit("Create account",{name:"Artist",email,password})
    await dialog.getByText(/Invalid or expired/).waitFor()
    await follow(second)
  })
  await t.test("register, download codes and replace them from the user profile",async()=>{
    await submit("Create account",{name:"Artist",email,password})
    original=await secret()
    assert.equal(new Set(original.split("\n")).size,5)
    const saved=page.waitForEvent("download")
    await click("Download codes")
    assert.ok((await readFile(await (await saved).path(),"utf8")).trim()===original)
    await click("I’ve saved my codes")
    await open()
    await dialog.getByText(/artist@example.test · user/).waitFor()
    assert.doesNotMatch(await dialog.innerText(),/Invitations|Registration requests/)
    await click("Replace recovery codes")
    await submit("Create new codes",{password})
    code=(await secret()).split("\n")[0]
    assert.ok(!original.includes(code))
    await click("I’ve saved my codes")
    await logout()
  })
  await t.test("recover with a new code and sign in again",async()=>{
    const replacement=randomUUID()
    await open()
    await click("Forgot password?")
    await submit("Reset password",{email,code:original.split("\n")[0],password:replacement})
    await dialog.getByText(/Invalid or expired/).waitFor()
    await submit("Reset password",{code})
    await click("Sign in")
    await login(email,replacement)
    await logout()
  })
  await t.test("owner issues a reset link and the user signs in with the updated password",async()=>{
    await owner.click("Help a user recover access")
    await owner.submit("Create reset link",{email,password:ownerPassword})
    await follow(await owner.secret())
    const replacement=randomUUID()
    await submit("Reset password",{password:replacement})
    await click("Sign in")
    await login(email,replacement)
    await page.reload()
    await page.waitForSelector('#account[aria-label="Account · Artist"]')
    await logout()
  })
  assert.deepEqual(errors,[])
})
