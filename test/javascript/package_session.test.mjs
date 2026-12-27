import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { build } from "esbuild"
import { unpack,pack } from "../../script/prototypes/container.mjs"

async function bundle(contents){
  const built=await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,format:"esm",write:false})
  return built.outputFiles[0].text
}
const source=await bundle(`
  export { openPackage,packageSession } from "./script/prototypes/session.mjs"
  export { binaryAsset,assetPayload } from "./app/javascript/binary_asset"
  export { parseDocument,snapshotContent } from "./app/javascript/document"
  export { trimHistory,shareAssets } from "./app/javascript/history"
  export { imageCache } from "./app/javascript/images"
`)
const api=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"))
const workerCode=await bundle('import "./script/prototypes/session_worker.mjs"')

// Exercise the actual message handlers with a structured clone boundary.
// OPFS handles are provided by the browser in the end-to-end benchmark.
class LocalWorker {
  constructor(){
    const scope={postMessage:data=>queueMicrotask(()=>this.onmessage({data}))}
    new Function("self",workerCode)(scope)
    this.postMessage=({handle,...message},transfer)=>scope.onmessage({data:{...structuredClone(message,{transfer}),handle}})
  }
  terminate(){}
}

test("binary originals stay shared in history and the image cache",()=>{
  const assets=[{id:"a",data:"AQID"},{id:"b",data:"AQID"}]
  const opened=api.openPackage(pack("{}",assets)).assets
  api.shareAssets(opened,[])
  const bytes=api.assetPayload(opened[0])
  assert.deepEqual(bytes,Uint8Array.of(1,2,3))
  assert.equal(bytes,api.assetPayload(opened[1]))
  assert.equal(JSON.stringify(opened),JSON.stringify(assets))
  const undo=opened.map(asset=>({content:"",assets:[asset]}))
  api.trimHistory(undo,[],3)
  assert.equal(undo.length,2)
  let deleted=0
  const cache=api.imageCache({MakeImageFromEncoded(data){
    assert.equal(data,bytes)
    return {delete(){deleted++}}
  }})
  assert.equal(cache.get(opened[0]),cache.get(opened[1]))
  cache.retain([opened[1]])
  assert.equal(deleted,0)
  cache.retain([])
  assert.equal(deleted,1)
})

test("session serializes edits, replaces stale originals and recovers after failure",async()=>{
  const session=api.packageSession(new LocalWorker())
  await session.startup
  let output
  const handle={async createWritable(){
    const chunks=[]
    return {async write(data){chunks.push(Buffer.from(data))},async close(){output=Buffer.concat(chunks)}}
  }}
  for(const path of ["examples/bloom.magenta","docs/nested-timelines.magenta","test/fixtures/files/alpha6-width.magenta"]){
    const doc=api.parseDocument(readFileSync(path,"utf8"))
    await session.save(doc,handle)
    assert.equal(unpack(output).content,api.snapshotContent(doc))
    doc.assets=[api.binaryAsset("x",Uint8Array.of(1))]
    assert.equal((await session.save(doc,handle)).sent,1)
    doc.name="edited"
    assert.equal((await session.save(doc,handle)).sent,0)
    assert.equal(unpack(output).content,api.snapshotContent(doc))
    doc.assets=[api.binaryAsset("x",Uint8Array.of(2))]
    await assert.rejects(session.save(doc,{async createWritable(){throw Error("Disk full")}}),/Disk full/)
    assert.equal((await session.save(doc,handle)).sent,1)
    assert.deepEqual(unpack(output).assets,[{id:"x",data:"Ag=="}])
  }
  session.close()
  await assert.rejects(session.save({},handle),/unavailable/)
})

test("session drops unused originals, bounds the cache and rejects overlapping writes",async()=>{
  const session=api.packageSession(new LocalWorker())
  await session.startup
  const doc=api.parseDocument(readFileSync("examples/bloom.magenta","utf8"))
  const handle={async createWritable(){return {async write(){},async close(){}}}}
  const small=api.binaryAsset("x",Uint8Array.of(3))
  const large=api.binaryAsset("y",new Uint8Array(16*1024*1024))
  doc.assets=[small,large]
  const first=session.save(doc,handle)
  await assert.rejects(session.save(doc,handle),/unavailable/)
  assert.equal((await first).cacheBytes,1)
  assert.equal(api.assetPayload(large).byteLength,16*1024*1024)
  doc.assets=[large]
  assert.equal((await session.save(doc,handle)).sent,16*1024*1024)
  doc.assets=[small]
  assert.equal((await session.save(doc,handle)).sent,1)
  assert.equal((await session.save(doc,handle)).sent,0)
  session.close()
})

test("incremental saves follow the last successful revision across editing and document switches",async()=>{
  const worker=new LocalWorker()
  const send=worker.postMessage
  let message,output
  worker.postMessage=data=>{message=data;send(data)}
  const session=api.packageSession(worker)
  await session.startup
  const handle={async createWritable(){
    const chunks=[]
    return {async write(data){chunks.push(Buffer.from(data))},async close(){output=Buffer.concat(chunks)}}
  }}
  const doc=api.parseDocument(readFileSync("examples/bloom.magenta","utf8"))
  let token={}
  const save=async()=>{
    const content=api.snapshotContent(doc)
    const result=await session.save(doc,handle,{session:token,content})
    assert.deepEqual(unpack(output),{content,assets:JSON.parse(JSON.stringify(doc.assets))})
    return result
  }
  doc.assets=[api.binaryAsset("x",Uint8Array.of(1)),{id:"y",data:"Ag=="}]
  assert.equal((await save()).objectsSent,doc.objects.length)
  assert.equal((await save()).sent,0)
  assert.equal(message.scene,undefined)
  assert.equal(message.resources,undefined)
  assert.deepEqual(message.delta,{})
  doc.objects.reverse()
  assert.equal((await save()).objectsSent,0)
  assert.ok(message.delta.objects.order.length)
  const removed=doc.objects.splice(2,1)[0]
  assert.equal((await save()).objectsSent,0)
  doc.objects.splice(2,0,removed)
  assert.equal((await save()).objectsSent,1)
  doc.assets.reverse()
  assert.equal((await save()).sent,0)
  assert.deepEqual(message.change.order,["y","x"])
  doc.objects.find(o=>o.type==="vector").paths[0].nodes[0].p.x+=3
  doc.assets[1]=api.binaryAsset("x",Uint8Array.of(7))
  const checkpoint={session:token,content:api.snapshotContent(doc)}
  await assert.rejects(session.save(doc,{async createWritable(){throw Error("Disk full")}},checkpoint),/Disk full/)
  const retry=await save()
  assert.deepEqual([retry.objectsSent,retry.resourcesSent,retry.sent],[1,1,1])
  doc.assets.shift()
  await save()
  assert.deepEqual(message.change.remove,["y"])
  worker.postMessage=data=>send({...data,revision:0})
  await assert.rejects(save(),/Stale package revision/)
  worker.postMessage=data=>{message=data;send(data)}
  assert.equal((await save()).objectsSent,0)
  doc.objects[0].layerName="migrate to pages"
  assert.equal((await save()).objectsSent,doc.objects.length)
  delete doc.objects[0].layerName
  await save()
  token={}
  assert.equal((await save()).objectsSent,doc.objects.length)
  assert.equal(message.revision,undefined)
  session.close()
})

import { indexedScene,indexScene,sceneDelta,applyScene } from "../../app/javascript/files/package/scene_delta.mjs"

test("row boundaries survive quoted brackets, nested arrays, duplicate labels and page changes",()=>{
  const text='🎨 "],{\\\\"objects":[],\n'
  const pages=[{id:"a",name:text},{id:"b",name:text}]
  const objects=[{id:"a",nested:[{pages,text}]},{id:"b",objects:[{id:text}]}]
  const doc={format:"magenta",name:text,objects,assets:[]}
  let index,state
  for(const item of [doc,{...doc,pages},{pages,objects,assets:[]},
    {pages:pages.slice().reverse(),objects,assets:[]},
    {pages:[pages[0],{...pages[1],name:"new"}],objects:[],assets:[]},doc]){
    const content=JSON.stringify(item)
    const next=indexScene(content)
    assert.deepEqual(next.objects.map(s=>JSON.parse(s)),item.objects)
    assert.deepEqual(next.pages.map(s=>JSON.parse(s)),item.pages ?? [])
    state=applyScene(state,sceneDelta(index,next))
    assert.equal(state.content,content)
    index=next
  }
})

test("indexed rows handle varying lengths, escaped braces and incomplete hints",()=>{
  const doc={pages:[{id:"p",name:"one"},{id:"q",name:"🎨 }"}],
    objects:Array.from({length:6},(_,i)=>({id:String(i),pageId:i<3 ? "p" : "q",p:{x:i,y:0}})),assets:[]}
  const content=JSON.stringify(doc)
  const base={index:indexScene(content),content}
  const state=applyScene(null,sceneDelta(null,base.index))
  doc.objects[0].p.x=-100
  doc.objects[3].name='quoted "}\\{'
  doc.objects[5].p.x=1e-8
  const next=JSON.stringify(doc)
  for(const indices of [[0,3],[3,5],[0,5],[5,3,0],[-1],[0,3,5,6],[0,3,3,5]]){
    assert.equal(indexedScene(base,next,indices),undefined)
  }
  const fast=indexedScene(base,next,[0,3,5])
  assert.deepEqual(fast.index,indexScene(next))
  assert.equal(applyScene(state,fast.delta).content,next)
  const undo=indexedScene({content:next,index:fast.index},content,[0,3,5])
  assert.deepEqual(undo.index,base.index)
  doc.objects.pop()
  assert.equal(indexedScene(base,JSON.stringify(doc),[0,3,5]),undefined)
})

test("indexed saves require the last acknowledged version and preserve other changes",async()=>{
  const session=api.packageSession(new LocalWorker())
  await session.startup
  const token={},a={},b={},c={}
  const doc=api.parseDocument(readFileSync("examples/bloom.magenta","utf8"))
  let output
  const handle={async createWritable(){
    const chunks=[]
    return {async write(data){chunks.push(Buffer.from(data))},async close(){output=Buffer.concat(chunks)}}
  }}
  const save=async(version,vertices)=>{
    const content=api.snapshotContent(doc)
    const result=await session.save(doc,handle,{session:token,version,content,vertices})
    assert.equal(unpack(output).content,content)
    return result
  }
  await save(a)
  const i=doc.objects.findIndex(o=>o.type==="vector")
  const point=doc.objects[i].paths[0].nodes[0].p
  point.x+=100
  assert.ok((await save(b,{from:a,indices:[i]})).indexed)
  point.x-=100
  assert.ok((await save(a,{from:b,indices:[i]})).indexed)
  point.x+=3
  assert.equal((await save(c,{from:b,indices:[i]})).indexed,false)
  point.x+=4
  doc.name="also changed"
  assert.equal((await save({},{from:c,indices:[i]})).indexed,false)
  session.close()
})

import { inflateSync } from "node:zlib"
import { prepareIndex,preparedIndex } from "../../app/javascript/files/package/scene_delta.mjs"

test("prepared row indexes are reusable only on the same unchanged checkpoint",async()=>{
  const text='🎨 "],{\\\\"objects":[],\n'
  const snapshot={content:JSON.stringify({objects:Array.from({length:18000},(_,i)=>({id:i,text})),pages:[]})}
  const index=await prepareIndex(snapshot,async()=>{})
  assert.equal(preparedIndex(snapshot),index)
  assert.equal(preparedIndex({...snapshot}),undefined)
  assert.deepEqual(index,indexScene(snapshot.content))
  assert.equal(applyScene(null,sceneDelta(null,index)).content,snapshot.content)
  snapshot.content='{"objects":[]}'
  assert.equal(preparedIndex(snapshot),undefined)
})

test("production package worker returns lossless straight RGBA and recovers after PNG errors",async()=>{
  const source=await bundle('import "./app/javascript/package_worker.mjs"')
  for(const compression of [CompressionStream,undefined]){
    const worker={terminate(){}}
    const session=api.packageSession(worker)
    const scope={postMessage(data,transfer){
      const copy=structuredClone(data,{transfer})
      queueMicrotask(()=>worker.onmessage({data:copy}))
    }}
    worker.postMessage=data=>scope.onmessage({data:structuredClone(data)})
    new Function("self","CompressionStream",source)(scope,compression)
    await session.startup
    await assert.rejects(session.encode(new Uint8Array(1)),/Invalid preview/)
    const stride=480*4
    const pixels=Uint8Array.from({length:stride*300},(_,i)=>((i%stride)*31+Math.floor(i/stride))%256)
    const task=session.encode(pixels)
    await assert.rejects(session.encode(pixels),/unavailable/)
    const png=Buffer.from(await task)
    assert.equal(png.readUInt32BE(16),480)
    assert.equal(png.readUInt32BE(20),300)
    const rows=inflateSync(png.subarray(41,41+png.readUInt32BE(33)))
    const decoded=new Uint8Array(pixels.length)
    for(let i=0;i<decoded.length;i++){
      const offset=Math.floor(i/stride)*(stride+1)
      const filter=rows[offset]
      assert.ok(filter<=2)
      decoded[i]=rows[offset+1+i%stride]+(filter===1 && i%stride>=4 ? decoded[i-4] : filter===2 && i>=stride ? decoded[i-stride] : 0)
    }
    assert.ok(Buffer.from(decoded).equals(Buffer.from(pixels)))
    const interrupted=session.encode(pixels)
    session.close()
    await assert.rejects(interrupted,/closed/)
  }
})
