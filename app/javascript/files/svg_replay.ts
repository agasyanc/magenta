import {Fill,Stroke} from "@agasyanc/palka/appearance"
import {isRamp} from "../gradients"
import {geometryReader} from "./svg_geometry"
import type {ImportAdapter,ImportPlan} from "./import_plan"
import type {VectorObject} from "../document"

type Options=Parameters<ImportAdapter["prepare"]>[1]

// Keep only worker buffers and detached metadata for a single vector
// clipboard. Never retain editable paths, DOM nodes or native resources.
export function clipboardGeometry(){
  const batches:Float64Array[]=[]
  const vectors:VectorObject[]=[]
  let bytes=0
  return {
    add(data:Float64Array){
      bytes+=data.byteLength
      if(bytes<=4*1024*1024) batches.push(data)
    },
    vectors,
    finish(plan:ImportPlan){
      if(!batches.length || bytes>4*1024*1024 || plan.objects.length<500 ||
        plan.objects.length>16000 || plan.assets.length || plan.warnings.length) return
      // Empty paths, collapsed clips and reordered contours would shift
      // the stream. Require an exact one-to-one match, in source order.
      let n=0,paintUnits=0
      for(const item of plan.objects){
        if(item.type==="vector"){
          if(item!==vectors[n++]) return
          // Palka paint stacks are immutable. Bound their retained size
          // separately from the packed contours and exclude resources.
          if(item.appearance) for(const layer of item.appearance.items){
            if(!(layer instanceof Fill || layer instanceof Stroke)) return
            paintUnits+=1+(layer instanceof Stroke ? layer.dash.length : 0)
            if(isRamp(layer.paint)) paintUnits+=layer.paint.stops.length
            else if(layer.paint.kind!=="solid") return
            if(paintUnits>65536) return
          }
        }else if(item.type!=="group" && item.type!=="frame") return
      }
      if(n!==vectors.length) return
      vectors.length=0
      const records=plan.objects.map(item=>item.type==="vector" ? {...item,paths:[] as VectorObject["paths"]} : {...item})
      const {viewport,anchorBounds,name}=plan
      const frame=plan.rootFrame && {...plan.rootFrame}
      return async (nextId:()=>string,{signal,progress,stageVector,metrics}:Options):Promise<ImportPlan>=>{
        const objects:ImportPlan["objects"]=[]
        const ids=new Map<string,string>()
        function id(old:string){
          let value=ids.get(old)
          if(!value) ids.set(old,value=nextId())
          return value
        }
        let batch=0,start=performance.now()
        let read=geometryReader(batches[batch])
        const total=records.length
        progress?.("convert",0,total)
        for(const record of records){
          const item={...record,id:id(record.id)}
          if(item.parentId) item.parentId=id(item.parentId)
          if(item.type==="group" && item.maskId) item.maskId=id(item.maskId)
          if(item.type==="vector"){
            if(read.done()) read=geometryReader(batches[++batch])
            item.paths=read()
            for(const path of item.paths){
              path.id=nextId()
              for(const node of path.nodes) node.id=nextId()
            }
            if(viewport) stageVector?.(item,viewport)
          }
          objects.push(item)
          if(objects.length%256===0 && performance.now()-start>=6){
            progress?.("convert",objects.length,total)
            await new Promise(resolve=>setTimeout(resolve,0))
            signal.throwIfAborted()
            start=performance.now()
          }
        }
        if(metrics) metrics.replayed=n
        progress?.("validate",0)
        return {name,objects,viewport,anchorBounds,rootFrame:frame && {...frame,id:nextId()},warnings:[],assets:[]}
      }
    }
  }
}
