import { test } from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { readFile } from "node:fs/promises"
import { createServer } from "node:https"
import { request } from "node:http"
import { X509Certificate, createHash } from "node:crypto"
import { chromium } from "playwright-core"

const cwd=process.env.CHECK_ROOT
const host="127.0.0.1"
const cert=await readFile(cwd+"/tmp/cert.pem")
const key=await readFile(cwd+"/tmp/key.pem")
const publicKey=new X509Certificate(cert).publicKey.export({type:"spki",format:"der"})
const pin=createHash("sha256").update(publicKey).digest("base64")
Object.assign(process.env,JSON.parse(await readFile(cwd+"/tmp/fixture.json","utf8")))

test("two HTTPS editors recover after a production Rails restart", {timeout:150000},async t=>{
  let backend,port,browser
  const tunnels=new Set()
  const errors=[]
  let upgrades=0
  function upstream(req){
    const headers={...req.headers,"x-forwarded-proto":"https"}
    return request({host,port,path:req.url,method:req.method,headers,agent:false})
  }
  const proxy=createServer({cert,key},(req,res)=>{
    const unavailable=()=>{if(!res.headersSent) res.writeHead(503);res.end()}
    if(!port) return unavailable()
    const out=upstream(req)
    out.on("error",unavailable)
    out.on("response",response=>{
      res.writeHead(response.statusCode,response.headers)
      response.pipe(res)
    })
    req.pipe(out)
  })
  proxy.on("upgrade",(req,socket,head)=>{
    socket.on("error",()=>socket.destroy())
    if(!port || req.url!=="/cable") return socket.destroy()
    const out=upstream(req)
    out.on("error",()=>socket.destroy())
    out.on("response",response=>{response.resume();socket.destroy()})
    out.on("upgrade",(response,peer,initial)=>{
      const headers=Object.entries(response.headers).map(([k,v])=>k+": "+v)
      socket.write(["HTTP/1.1 101 Switching Protocols",...headers,"",""].join("\r\n"))
      if(initial.length) socket.write(initial)
      if(head.length) peer.write(head)
      peer.on("error",()=>peer.destroy())
      socket.on("close",()=>{tunnels.delete(socket);peer.destroy()})
      peer.on("close",()=>socket.destroy())
      tunnels.add(socket)
      upgrades++
      socket.pipe(peer).pipe(socket)
    })
    out.end()
  })
  async function start(){
    backend=spawn("ruby",[process.cwd()+"/test/browser/https_server.rb"],
      {cwd,stdio:["pipe","inherit","inherit","pipe"],env:{...process.env,MAGENTA_PUBLIC_URL:process.env.CHECK_ORIGIN}})
    let value=""
    for await(const chunk of backend.stdio[3]) value+=chunk
    port=Number(value)
    assert.ok(port>0,"Rails did not start")
  }
  async function stop(){
    port=undefined
    if(!backend || backend.exitCode!==null) return
    const exited=once(backend,"exit")
    backend.stdin.end()
    const timer=setTimeout(()=>backend.kill("SIGKILL"),10000)
    const [code]=await exited
    clearTimeout(timer)
    assert.equal(code,0,"Rails did not shut down cleanly")
  }
  t.after(async()=>{
    await browser?.close()
    for(const socket of tunnels) socket.destroy()
    proxy.close()
    await stop()
  })
  proxy.listen(0,host)
  await once(proxy,"listening")
  const origin="https://"+host+":"+proxy.address().port
  process.env.CHECK_ORIGIN=origin
  const {join,until,rectangle,snapshot}=await import("./team.mjs")
  await start()
  browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--ignore-certificate-errors-spki-list="+pin]})
  const sockets=[[],[]]
  const peers=[]
  for(const [i,name] of ["alex","mira"].entries()){
    peers.push(await join(browser,name,errors,p=>p.on("websocket",ws=>sockets[i].push(ws))))
  }
  const [a,b]=peers
  async function connected(){
    for(const {page} of peers) await page.waitForSelector("#participants span:nth-child(2)")
    assert.equal(tunnels.size,2)
    for(const group of sockets) assert.equal(group.at(-1).url(),origin.replace("https:","wss:")+"/cable")
  }
  async function compare(n){
    await until(async()=>(await a.server()).revision>=n,"revision "+n)
    for(const {page} of peers) await page.waitForSelector('#file-state[data-state="clean"]')
    const server=await a.server()
    assert.equal(server.revision,n)
    assert.equal(server.objects.length,n)
    const copies=await Promise.all(peers.map(({page})=>snapshot(page)))
    for(const copy of copies){
      assert.deepEqual(copy.objects,server.objects)
      assert.deepEqual(copy.assets,server.assets)
    }
    return server
  }
  await connected()
  await rectangle(a.page,200,220,false)
  await b.page.waitForSelector("#peer-selections path[data-preview]")
  await a.page.mouse.up()
  await until(()=>b.reads.some(r=>r.lock_version===1),"initial shared drawing")
  const first=await compare(1)
  t.diagnostic("Both WSS subscriptions live, first edit saved and delivered")
  await stop()
  await until(()=>tunnels.size===0,"proxy tunnels closed")
  for(const {page} of peers) await page.locator("#participants span").first().waitFor({state:"detached"})
  await Promise.all(peers.map(async({page},i)=>{
    const unavailable=page.waitForResponse(response=>
      response.url().startsWith(origin+process.env.CHECK_PATH) && response.status()===503)
    await rectangle(page,i?670:320,430)
    await page.waitForSelector('#file-state:has-text("Draft saved")')
    await unavailable
  }))
  const drafts=await Promise.all(peers.map(({page})=>snapshot(page)))
  for(const draft of drafts) assert.equal(draft.objects.length,2)
  t.diagnostic("Rails stopped, both tabs received 503 and kept separate local edits")
  await start()
  await connected()
  assert.ok(upgrades>=4)
  await until(()=>peers.every(p=>p.reads.some(r=>r.lock_version===3)||p.writes.some(w=>w.status===200 && w.lock_version===2)),"merge after restart")
  const merged=await compare(3)
  for(const object of [...first.objects,...drafts.flatMap(d=>d.objects)]){
    assert.deepEqual(merged.objects.find(o=>o.id===object.id),object)
  }
  await rectangle(b.page,740,240,false)
  await a.page.waitForSelector("#peer-selections path[data-preview]")
  await b.page.mouse.up()
  await until(()=>a.reads.some(r=>r.lock_version===4),"new revision after restart")
  const final=await compare(4)
  const reopened=await join(browser,"alex",errors)
  assert.deepEqual((await snapshot(reopened.page)).objects,final.objects)
  assert.deepEqual(await reopened.server(),final)
  assert.deepEqual(errors,[])
  t.diagnostic("Presence and live previews restored, both local edits merged, revision 4 identical on server and both clients")
})
