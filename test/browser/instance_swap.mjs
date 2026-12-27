import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { join, until, rectangle } from "./team.mjs"

test("two editors swap one nested instance, reset it and change the default",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const errors=[]
  const a=await join(browser,"alex",errors), b=await join(browser,"mira",errors)
  const {page}=a
  await page.waitForSelector("#participants span:nth-child(2)")
  const action=(p,name)=>p.locator("#layers").getByRole("button",{name,exact:true}).click()
  const pick=(p,id)=>p.locator('.layer-row[data-id="'+id+'"] .layer-name').click()
  for (const p of [page,b.page]) await p.click("#layers-toggle")
  await rectangle(page,335,220)
  await page.keyboard.press("Control+a")
  await action(page,"Component")
  await action(page,"Insert")
  await action(page,"Component")
  await until(async()=> (await a.server()).version===16,"nested original")
  const [icon,,card,slot]=(await a.server()).objects
  assert.equal(slot.instanceOf,icon.id)
  await rectangle(page,350,460)
  await page.locator('.layer-row[aria-level="1"][data-kind="vector"] .layer-name').click()
  await action(page,"Component")
  await until(async()=> (await a.server()).objects.filter(i=>i.component).length===3,"alternative")
  const alternative=(await a.server()).objects.find(i=>i.component && ![icon.id,card.id].includes(i.id))
  await pick(page,card.id)
  await action(page,"Insert")
  await page.keyboard.press("Control+d")
  const copies=async()=> (await a.server()).objects.filter(i=>i.instanceOf===card.id)
  await until(async()=> (await copies()).length===2,"two copies")
  const [first]=await copies()
  await pick(page,first.id)
  await action(page,"Overrides")
  const swap=p=>p.locator("#overrides").getByRole("combobox",{name:"Instance Swap"})
  assert.equal(await swap(page).inputValue(),icon.id)
  assert.equal(await swap(page).locator('option[value="'+card.id+'"]').isDisabled(),true)
  await swap(page).selectOption(alternative.id)
  await until(()=>b.reads.some(r=>r.delta?.objects?.put?.some(i=>i.id===first.id && i.overrides?.[0].value===alternative.id)),"remote swap")
  assert.equal((await copies())[1].overrides,undefined)
  await pick(b.page,first.id)
  await action(b.page,"Overrides")
  assert.equal(await swap(b.page).inputValue(),alternative.id)
  await b.page.getByRole("button",{name:"Reset Instance Swap"}).click()
  await until(async()=> !(await copies())[0].overrides,"reset")
  const picker=b.page.locator("#layers .component-library select")
  // The slot and its component must agree in the same event, even before paint.
  const current=await b.page.locator('.layer-row[data-id="'+slot.id+'"] .layer-name').evaluate(button=>{
    button.click()
    return document.querySelector("#layers .component-library select").value
  })
  assert.equal(current,icon.id)
  await picker.selectOption(alternative.id)
  await action(b.page,"Swap")
  await until(async()=> (await a.server()).objects.find(i=>i.id===slot.id).instanceOf===alternative.id,"changed default")
  await until(async()=>await swap(page).inputValue()===alternative.id,"inherited change")
  assert.deepEqual(errors,[])
})
