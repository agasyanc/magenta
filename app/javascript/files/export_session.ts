import type { CanvasKit, TypefaceFontProvider } from "canvaskit-wasm"
import { Rectangle } from "@agasyanc/palka/geometry"
import { assetPayload } from "../binary_asset"
import { activePage, parseDocument, snapshotContent, viewPage, type MagentaDocument } from "../document"
import { outputSize, rasterSize, type ExportTarget } from "../export_plan"
import { layerState } from "../layers"
import type { TimelineView } from "../timing"
import { exportEngine, type Settings, type Progress } from "./export_engine"
import { runtimes, type Runtime } from "./export_runtime"
export { extensions, type ExportFormat, type Settings } from "./export_engine"

type Area = {label:string,target:ExportTarget,name:string}
type Snapshot={pageId:string,content:string,assets:{id:string,data:string|Uint8Array}[],time?:number,view?:TimelineView}
type RenderOptions=Omit<Settings,"background">&{background?:number[]}
export type Command={kind:"open",runtime:Runtime,snapshot:Snapshot} | {kind:"prepare",target:ExportTarget} |
  {kind:"render",options:RenderOptions} | {kind:"release"}
export type Reply={stage:string,fraction?:number} | {error:string} | {result:Blob|number[]}

// Only one request may own the renderer at a time. Termination interrupts
// synchronous Skia calls as well as asynchronous encoders. Retry reconstructs
// the same pinned snapshot, even after remote edits or loss of connectivity.
function remote(runtime:Runtime,snapshot:Snapshot,progress:Progress) {
  let worker:Worker|undefined
  let pending:{resolve:(value:Blob|number[])=>void,reject:(error:Error)=>void}|undefined
  let area:Area|undefined
  function cancel(error:Error=new DOMException("Export cancelled.","AbortError")) {
    worker?.terminate()
    worker=area=undefined
    pending?.reject(error)
    pending=undefined
  }
  function send(command:Command) {
    return new Promise<Blob|number[]>((resolve,reject)=>{
      if (pending) throw Error("Export already in progress.")
      if (!worker) {
        const channel=worker=new Worker(runtime.script,{type:"module",name:"magenta-export"})
        channel.onerror=()=>{if(channel===worker) cancel(Error("Could not start the export worker."))}
        channel.onmessage=({data}:MessageEvent<Reply>)=>{
          if (worker!==channel || !pending) return
          if ("stage" in data) return progress(data.stage,data.fraction)
          if ("error" in data) pending.reject(Error(data.error))
          else pending.resolve(data.result)
          pending=undefined
        }
        channel.postMessage({kind:"open",runtime,snapshot} satisfies Command)
      }
      worker.postMessage(command)
      pending={resolve,reject}
    })
  }
  async function prepare(next:Area) {
    area=undefined
    const dims=await send({kind:"prepare",target:next.target}) as number[]
    area=next
    const box=new Rectangle(dims[0],dims[1],dims[2],dims[3])
    return {
      box,
      size:(scale:number,format:Settings["format"]="PNG")=>format==="SVG" ? outputSize({box},scale) : rasterSize({box},scale),
      async render(settings:Settings) {
        if (area!==next) await prepare(next)
        const options={...settings,background:settings.background?.toArray()}
        return await send({kind:"render",options}) as Blob
      }
    }
  }
  function releaseFrame() {
    area=undefined
    if (pending) cancel()
    else worker?.postMessage({kind:"release"} satisfies Command)
  }
  return {prepare,releaseFrame,dispose:()=>cancel(),interrupt:()=>{if(pending) cancel()}}
}

export function exportSession(kit:CanvasKit,fonts:TypefaceFontProvider,source:MagentaDocument,
  ids:string[],name:string,time?:number,view?:TimelineView,canvas?:HTMLCanvasElement,content=snapshotContent(source)) {
  const pageId=activePage(source)
  const {hidden}=layerState(source.objects)
  const selection=ids.filter(id=>!hidden.has(id))
  const areas:Area[]=[{label:"Current page",target:{kind:"page"},name}]
  if (selection.length) areas.push({label:"Selection",target:{kind:"selection",ids:selection},name})
  let initial=areas.length-1
  for (const item of source.objects) {
    if (item.type!=="frame" || hidden.has(item.id)) continue
    if (selection.length===1 && selection[0]===item.id) initial=areas.length
    areas.push({label:"Frame · "+item.name,target:{kind:"frame",id:item.id},name:item.name})
  }
  const session={areas,initial,time,progress:undefined as Progress|undefined}
  const progress:Progress=(stage,n)=>session.progress?.(stage,n)
  const runtime=canvas && runtimes.get(canvas)
  if (runtime) {
    const assets=source.assets.map(asset=>({id:asset.id,data:assetPayload(asset)}))
    return Object.assign(session,remote(runtime,{content,pageId,assets,time,view},progress))
  }
  // Compatibility path for non-browser callers and browsers without worker canvas.
  const doc=viewPage(parseDocument(content,source.assets.slice()),pageId)
  const engine=exportEngine(kit,fonts,doc,time,view,progress)
  return Object.assign(session,{...engine,prepare:async(area:Area)=>engine.prepare(area.target),interrupt:()=>{}})
}
