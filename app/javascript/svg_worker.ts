import {parseXML,type XMLRequest} from "./files/svg_xml"
import {trackCanvasKit} from "./files/wasm_stream"
import CanvasKitInit from "canvaskit-wasm"
import { InvalidSVG } from "./files/svg_common"
import { packGeometry, type GeometrySetup, type GeometryRequest, type GeometryReply } from "./files/svg_geometry"

let kit:Awaited<ReturnType<typeof CanvasKitInit>>|undefined
let loading:Promise<NonNullable<typeof kit>>|undefined
function initialize(wasm:string){
  return loading??=CanvasKitInit({locateFile:()=>wasm}).then(value=>{
    performance.mark("svg-wasm")
    return kit=value
  })
}
let prefix:Map<string,Float32Array>|undefined
async function xml(data:XMLRequest){
  const curves=new Set<string>()
  prefix=undefined
  let started=false
  const parsed=await parseXML(data,chunk=>self.postMessage(chunk),d=>{
    if(!started){
      started=true
      void initialize(data.wasm).catch(()=>{})
    }
    if(curves.size<256 && d.length<=256 && data.maxCommands>=65536) curves.add(d)
  })
  // Reuse only raw commands. Actual instances still pass the normal
  // command budget, transformation, finite-coordinate and paint checks.
  if(curves.size && loading){
    const value=await loading
    prefix=new Map()
    for(const d of curves){
      const path=value.Path.MakeFromSVGString(d)
      if(!path) continue
      try {prefix.set(d,path.toCmds())} finally {path.delete()}
    }
  }
  self.postMessage(parsed)
}
let ready=false,painted=false
self.onmessage=async({data}:MessageEvent<GeometryRequest|GeometrySetup|XMLRequest>)=>{
  if("module" in data){
    trackCanvasKit(data.wasm,data.module)
    return
  }
  if("warm" in data){
    // Report failure through the request that actually needs CanvasKit.
    void initialize(data.wasm).catch(()=>{})
    return
  }
  try {
    if("xml" in data){await xml(data);return}
    if(loading && !kit) await loading
    let result=packGeometry(kit,data,prefix)
    prefix=undefined
    if(!result){
      result=packGeometry(await initialize(data.wasm),data)!
    }
    if(!painted && result.paints?.some(p=>p?.fill || p?.stroke)){
      performance.mark("svg-gradient")
      painted=true
    }
    if(!ready){
      performance.mark("svg-ready")
      ready=true
    }
    self.postMessage(result,{transfer:[result.data.buffer]})
  }catch(error){
    const reply:GeometryReply={
      error:error instanceof InvalidSVG && error.code==="limit" ? "limit" : "malformed",
      message:error instanceof InvalidSVG ? error.message : "Could not read SVG geometry."
    }
    self.postMessage(reply)
  }
}
