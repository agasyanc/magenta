import {test} from "node:test"
import assert from "node:assert/strict"
import {build} from "esbuild"

const result = await build({
  stdin:{contents:`
    export * from "./app/javascript/files/outbox"
    export * from "./app/javascript/files/storage"
  `,resolveDir:process.cwd()},
  bundle:true,write:false,format:"esm",platform:"node"
})
const {SyncQueue,enqueue,ServerError,ServerStorageAdapter} =
  await import("data:text/javascript;base64,"+Buffer.from(result.outputFiles[0].contents).toString("base64"))

const handle = {id:7,name:"Example",lock_version:2}
function job(request,previous,id="session") {
  return {workspace:"workspace",id,previous,request,file:{name:"Example.magenta",blob:new Blob([request])}}
}

function setup(write) {
  const rows = new Map(), events=[]
  const db = {
    async list(){return [...rows.values()]},
    async change(id,fn) {
      const row = fn(rows.get(id))
      if (row) rows.set(id,row)
      else rows.delete(id)
      return row
    }
  }
  const queue=new SyncQueue(db,{write},event=>events.push(event))
  return {queue,rows,events,save:j=>db.change(j.id,row=>enqueue(row,j))}
}

test("unattempted offline saves collapse to the most recent explicit checkpoint",async()=>{
  const bodies=[]
  const {queue,rows,save}=setup(async file=>{bodies.push(await file.blob.text());return handle})
  await save(job("one"))
  await save(job("two"))
  await queue.pump()
  assert.deepEqual(bodies,["two"])
  assert.equal(rows.size,0)
})

test("lost creation response retries the same token before updating to the latest requested revision",async()=>{
  const sent=[]
  const {queue,rows,save,events}=setup(async(file,previous,token)=>{
    sent.push([await file.blob.text(),previous?.lock_version,token])
    if (sent.length===1) throw new TypeError("disconnected")
    return previous ? {...handle,lock_version:3} : handle
  })
  await save(job("one"))
  await assert.rejects(queue.pump(),/disconnected/)
  await save(job("two"))
  await save(job("three"))
  await queue.pump()
  assert.deepEqual(sent,[["one",undefined,"session"],["one",undefined,"session"],["three",2,"three"]])
  assert.equal(events.at(-1).request,"three")
  assert.equal(rows.size,0)
})

test("conflicts stay durable, skip automatic retry and can be saved as a new document",async()=>{
  const sent=[]
  const {queue,rows,save}=setup(async(file,previous)=>{
    sent.push(previous)
    if (previous) throw new ServerError(409,"conflict")
    return handle
  })
  await save(job("local",handle))
  await queue.pump()
  await queue.pump()
  const pending=rows.get("session")
  assert.equal(pending.issue,"conflict")
  assert.equal(sent.length,1)
  await save(job("newer",handle))
  await assert.rejects(queue.resolve(pending,"discard"),/changed/)
  await queue.resolve(rows.get("session"),"copy")
  await queue.pump()
  assert.deepEqual(sent,[handle,undefined])
  assert.equal(rows.size,0)
})

test("one transient failure does not block unrelated saves and invalid acknowledgements keep the file",async()=>{
  const {queue,rows,save}=setup(async file=>{
    const body=await file.blob.text()
    if (body==="slow") throw new ServerError(503,"retry later")
    if (body==="invalid") return {}
    return handle
  })
  await save(job("slow",undefined,"a"))
  await save(job("invalid",undefined,"b"))
  await save(job("ok",undefined,"c"))
  await assert.rejects(queue.pump(),/confirmation/)
  assert.deepEqual([...rows.keys()],["a","b"])
  assert.ok([...rows.values()].every(row=>!row.issue))
})

test("queued writes send the original version, workspace and retry token",async t=>{
  let sent
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    sent={url,...options}
    return Response.json(handle)
  })
  const server=new ServerStorageAdapter("/server_files","csrf","scope")
  await server.write(job("content").file,handle,"token")
  assert.equal(sent.url,"/server_files/7")
  assert.equal(sent.headers["X-Magenta-Workspace"],"scope")
  assert.equal(sent.headers["Idempotency-Key"],"token")
  assert.equal(JSON.parse(sent.body).lock_version,2)
})

test("coalesced project saves retain the intended folder and allow recovery if it disappears",async()=>{
  const sent=[]
  const {queue,rows,save}=setup(async payload=>{
    sent.push([payload.projectId,await payload.blob.text()])
    if (payload.projectId) throw new ServerError(404,"Project missing")
    return handle
  })
  const first=job("version 1")
  first.file.projectId=42
  await save(first)
  await save(job("version 2"))
  await queue.pump()
  const pending=rows.get(first.id)
  assert.equal(pending.issue,"Project missing")
  await queue.resolve(pending,"copy")
  await queue.pump()
  assert.deepEqual(sent,[[42,"version 2"],[undefined,"version 2"]])
  assert.equal(rows.size,0)
})

test("denied updates detach the latest checkpoint without deleting or retrying the queue",async()=>{
  for (const status of [403,404]) {
    let calls=0
    const {queue,rows,events,save}=setup(async()=>{
      calls++
      await save(job("newer",handle))
      throw new ServerError(status,"access ended")
    })
    await save(job("older",handle))
    await queue.pump()
    await queue.pump()
    assert.equal(calls,1)
    assert.equal(rows.get("session").issue,"access ended")
    assert.equal(await rows.get("session").next.file.blob.text(),"newer")
    assert.deepEqual(events,[{id:"session",request:"newer",denied:handle.id}])
  }
})
