import { applyScene } from "./scene_delta.mjs"
import { applyCollectionDelta } from "../delta"
import { snapshotContent } from "../../document"

// One acknowledged mirror per editor. Failed writes leave the previous
// scene and binary cache untouched.
export function attachMirror(scope,writePackage,readPackage,encodePreview){
  let cache=new Map(),base,revision=0
  scope.onmessage=async({data:{open,preview,scene,resources,updates,handle,delta,change,revision:from}})=>{
    try {
      if(preview){
        const png=await encodePreview(preview)
        scope.postMessage(png,[png.buffer])
        return
      }
      if(open){
        const {drawing,transfer}=await readPackage(open)
        scope.postMessage(drawing,transfer)
        return
      }
      const start=performance.now()
      if(from!==undefined && (!base || from!==revision)) throw Error("Stale package revision")
      const index=delta && applyScene(from===undefined ? undefined : base.index,delta)
      if(from!==undefined) resources=applyCollectionDelta(base.resources,change)
      const content=index ? index.content : snapshotContent(scene)
      const serialize=performance.now()-start
      const next=new Map()
      let retained=0
      const assets=resources.map(({id,key})=>{
        const data=updates.get(key) ?? cache.get(key)
        if(!data) throw Error("Missing package original")
        if(!next.has(key) && retained+data.length<=16*1024*1024){
          retained+=data.length
          next.set(key,data)
        }
        return {id,data}
      })
      const stats=await writePackage({content,assets},1,handle)
      cache=next
      base=delta && {index,resources}
      revision++
      scope.postMessage({...stats,revision,serialize,keys:[...next.keys()],cacheBytes:retained})
    } catch(error) {
      scope.postMessage({error:error instanceof Error ? error.message : String(error)})
    }
  }
  scope.postMessage({ready:true})
}
