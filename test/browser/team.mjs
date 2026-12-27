import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"

const url = process.env.CHECK_ORIGIN ?? "http://127.0.0.1:"+Number(process.env.CHECK_PORT)
const endpoint = url+process.env.CHECK_PATH
const timeout = 25000
const delay = ms=>new Promise(resolve=>setTimeout(resolve,ms))

async function until(check,label) {
  const end = Date.now()+timeout
  while (Date.now()<end) {
    if (await check()) return
    await delay(120)
  }
  assert.fail("Timed out waiting for "+label)
}

async function join(browser,name,errors,prepare) {
  const page = await browser.newPage({viewport:{width:1100,height:740}})
  page.setDefaultTimeout(timeout)
  page.on("pageerror",error=>errors.push(error.message))
  await prepare?.(page)
  await page.goto(url+"?canvas")
  await page.click("#account.palka-button")
  await page.fill("#account-dialog input[name=email]",name+"@example.test")
  await page.fill("#account-dialog input[name=password]",process.env.CHECK_PASSWORD)
  await page.locator("#account-dialog").getByRole("button",{name:"Sign in",exact:true}).click()
  await page.click("#workspace-switch")
  await page.locator("#team-dialog").getByRole("button",{name:/Studio ·/}).click()
  await page.click("#files")
  await page.getByText("Server files…",{exact:true}).click()
  const opened = page.waitForRequest(r=>r.url()===endpoint && r.method()==="GET")
  await page.getByRole("button",{name:"Open Review"}).click()
  const workspace = (await opened).headers()["x-magenta-workspace"]
  assert.ok(workspace)
  await page.waitForSelector("#participants span")
  return watchFile(page,endpoint,workspace)
}

export function watchFile(page,endpoint,workspace) {
  const writes=[],reads=[]
  page.on("response",async response=>{
    const req=response.request()
    if (req.url()===endpoint && req.method()==="PATCH")
      writes.push({status:response.status(),...req.postDataJSON()})
    if (req.url().startsWith(endpoint+"?since=") && response.ok()) {
      const result=await response.json().catch(()=>null)
      if (result?.delta || result?.content) reads.push(result)
    }
  })
  async function server() {
    const response=await page.request.get(endpoint,{headers:{"X-Magenta-Workspace":workspace}})
    assert.equal(response.status(),200)
    const file=await response.json()
    return {revision:file.lock_version,...JSON.parse(file.content)}
  }
  return {page,server,writes,reads,workspace}
}

async function snapshot(page) {
  const download=page.waitForEvent("download")
  await page.click("#files")
  await page.getByText("Download .magenta copy",{exact:true}).click()
  return JSON.parse(await readFile(await (await download).path(),"utf8"))
}

async function gesture(page,x,y,dx,dy) {
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+dx,y+dy,{steps:4})
}

async function rectangle(page,x,y,finish=true) {
  await page.click('[data-tool="rectangle"]')
  await gesture(page,x,y,84,66)
  if (finish) await page.mouse.up()
}

export { endpoint, until, join, snapshot, gesture, rectangle }

// Hold the second writer until the first has committed. Both requests
// must carry the same starting revision and hit the actual Rails endpoint.
export async function collide(first,second,action,target=endpoint) {
  const gate=Promise.withResolvers()
  const both=Promise.withResolvers()
  const seen=new Set()
  const handlers=[first,second].map(({page},index)=>async route=>{
    if (route.request().method()!=="PATCH" || seen.has(page)) return route.continue()
    seen.add(page)
    if (seen.size===2) both.resolve()
    await both.promise
    if (index===1) await gate.promise
    await route.continue()
  })
  const peers=[first,second]
  const starts=peers.map(p=>p.writes.length)
  for (const [i,peer] of peers.entries()) await peer.page.route(target,handlers[i])
  try {
    await Promise.all(peers.map(({page},i)=>action(page,i)))
    await until(()=>seen.size===2,"two competing writes")
    await until(()=>first.writes.length>starts[0],"first commit")
    gate.resolve()
    await until(()=>second.writes.length>starts[1],"stale response")
    const [a,b]=peers.map((peer,i)=>peer.writes[starts[i]])
    assert.equal(a.lock_version,b.lock_version)
    assert.equal(a.status,200)
    assert.equal(b.status,409)
  } finally {
    both.resolve()
    gate.resolve()
    for (const [i,peer] of peers.entries()) await peer.page.unroute(target,handlers[i])
  }
}
