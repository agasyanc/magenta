import { collectionDelta } from "../delta"
import { indexedScene,indexScene,preparedIndex,sceneDelta } from "./scene_delta.mjs"
import { assetPayload } from "../../binary_asset"
import { encodeAppearance } from "../../appearance"
import { from64 } from "./stream.mjs"

// Structured clone drops Palka prototypes. Encode paint stacks while their
// methods are available. The worker receives only one copy of each page.
function sceneForWorker(doc){
  const objects=items=>items.map(item=>item.type==="vector" && item.appearance ?
    {...item,appearance:encodeAppearance(item.appearance)} : item)
  const scene={...doc,assets:[]}
  if(doc.book){
    const pages=doc.book.pages.map(page=>({...page,objects:objects(page.objects)}))
    const current=pages[doc.book.pages.indexOf(doc.book.current)]
    scene.book={pages,current}
    scene.objects=current.objects
  } else scene.objects=objects(doc.objects)
  return scene
}

export function packageSession(worker,progress=()=>{}){
  const keys=new WeakMap()
  let base
  let known=new Set(),sequence=0,pending,closed=false,ready=false
  function close(reason=Error("Package session closed")){
    closed=true
    worker.terminate()
    pending?.reject(reason)
    pending=undefined
    known.clear()
    base=undefined
  }
  const startup=new Promise((resolve,reject)=>{pending={resolve,reject}})
  worker.onerror=e=>close(Error(e.message))
  worker.onmessageerror=()=>close(Error("Cannot receive worker message"))
  worker.onmessage=({data})=>{
    if(closed) return
    if(data.progress) return progress(data.progress)
    const task=pending
    pending=undefined
    if(data.error) return task.reject(Error(data.error))
    if(data instanceof Uint8Array) return task.resolve(data)
    if(data.ready) ready=true
    else if(data.keys){
      known=new Set(data.keys)
      delete data.keys
    }
    task.resolve(data)
  }
  function request(message){
    return new Promise((resolve,reject)=>{
      if(closed || !ready || pending) throw Error("Package session unavailable")
      pending={resolve,reject}
      try { worker.postMessage(message) }
      catch(error){ pending=undefined;reject(error) }
    })
  }
  async function save(doc,handle,checkpoint){
    if(closed || !ready || pending) throw Error("Package session unavailable")
    const id=doc.id
    const previous=checkpoint && base?.session===checkpoint.session && base?.id===id ? base : undefined
    const hints=checkpoint?.vertices ?? checkpoint?.candidates
    const fast=previous?.version && hints?.from===previous.version &&
      previous.version!==checkpoint.version && indexedScene(previous,checkpoint.content,hints.indices)
    const index=fast?.index ?? (checkpoint && (previous?.content===checkpoint.content ? previous.index : preparedIndex(checkpoint) ?? indexScene(checkpoint.content)))
    const delta=fast?.delta ?? (checkpoint && sceneDelta(previous?.index,index))
    const scene=checkpoint ? undefined : sceneForWorker(doc)
    const updates=new Map(),transfer=[]
    // Check element identities against a copy, including in-place reorders.
    // Evicted payloads must still be resent even with an unchanged table.
    const reuse=checkpoint?.version && previous?.owners?.length===doc.assets.length &&
      doc.assets.every((asset,i)=>asset===previous.owners[i] && known.has(previous.resources[i].key))
    const legacy=reuse ? previous.legacy : new Map()
    let sent=0
    const resources=reuse ? previous.resources : doc.assets.map(asset=>{
      const payload=assetPayload(asset)
      const string=typeof payload==="string"
      const index=string ? legacy : keys
      if(!index.has(payload)) index.set(payload,(string && previous?.legacy.get(payload)) || ++sequence)
      const key=index.get(payload)
      if(!known.has(key) && !updates.has(key)){
        // Avoid structured-cloning large originals. Transfer only fresh
        // buffers, never editor-owned or shared history storage.
        const data=string ? from64(payload) : payload.byteLength>=256*1024 ? new Uint8Array(payload) : payload
        if(data!==payload) transfer.push(data.buffer)
        updates.set(key,data)
        sent+=data.length
      }
      return {id:asset.id,key}
    })
    const change=previous ? collectionDelta(previous.resources,resources) : undefined
    const count=part=>part?.rows?.length ?? part?.put?.length ?? 0
    const objectsSent=checkpoint ? count(delta.objects) : (scene.book?.pages.reduce((n,p)=>n+p.objects.length,0) ?? scene.objects.length)
    const resourcesSent=previous ? count(change) : resources.length
    const owners=checkpoint?.version && (reuse ? previous.owners : doc.assets.slice())
    const message={scene,resources:previous ? undefined : resources,updates,handle,delta,change,
      revision:previous?.revision}
    const result=await new Promise((resolve,reject)=>{
      pending={resolve,reject}
      try { worker.postMessage(message,transfer) }
      catch(error){ pending=undefined;reject(error) }
    })
    base=checkpoint && {session:checkpoint.session,id,version:checkpoint.version,owners,content:checkpoint.content,index,resources,legacy,revision:result.revision}
    return {...result,indexed:!!fast,sent,objectsSent,resourcesSent,pagesSent:count(delta?.pages)}
  }
  return {startup,save,read:open=>request({open}),encode:preview=>request({preview}),close}
}
