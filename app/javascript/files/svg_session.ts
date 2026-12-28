import type {XMLChunk,XMLDone,XMLRequest} from "./svg_xml"
import type {ImportAdapter} from "./import_plan"
import {canvasKitModule} from "./wasm_stream"
import type { GeometrySetup,GeometryReply,GeometryRequest,PathInput } from "./svg_geometry"
import { InvalidSVG } from "./svg_common"

type Runtime={script:string,wasm:string}
export const svgRuntimes=new WeakMap<HTMLCanvasElement,Runtime>()

// Each adapter has one active import. A cancelled request discards the
// entire worker, including a synchronous CanvasKit call already in progress.
export function svgSession(runtime:Runtime){
  let warming=false
  let worker:Worker|undefined
  let idle:ReturnType<typeof setTimeout>|undefined
  function reset(){
    clearTimeout(idle)
    worker?.terminate()
    worker=undefined
    warming=false
  }
  // Overlap script loading with file I/O and XML parsing. Documents with
  // no paths still release the speculative worker on the idle timeout.
  function start(){
    if(worker) return worker
    const target=worker=new Worker(runtime.script,{type:"module",name:"svg-geometry"})
    const module=canvasKitModule(runtime.wasm)
    if(module){
      try{target.postMessage({wasm:runtime.wasm,module} satisfies GeometrySetup)}
      catch{ /* Some browsers cannot clone modules. Use the offline blob. */ }
    }
    target.onerror=()=>{if(worker===target) reset()}
    idle=setTimeout(reset,30000)
    return target
  }
  // Start instantiation during tree traversal on the first curved path.
  function warm(){
    if(warming) return
    start().postMessage({wasm:runtime.wasm,warm:true} satisfies GeometrySetup)
    warming=true
  }
  type Geometry=Extract<GeometryReply,{data:Float64Array}>
  function request<T extends Geometry|XMLDone>(message:GeometryRequest|XMLRequest,signal:AbortSignal,chunk?:(part:XMLChunk)=>void){
    signal.throwIfAborted()
    const target=start()
    clearTimeout(idle)
    return new Promise<T>((resolve,reject)=>{
      function clear(){
        signal.removeEventListener("abort",abort)
        target.onmessage=target.onerror=target.onmessageerror=null
      }
      function fail(error:unknown){
        clear()
        reset()
        reject(error)
      }
      function abort(){fail(signal.reason)}
      signal.addEventListener("abort",abort,{once:true})
      target.onerror=target.onmessageerror=()=>fail(new InvalidSVG("malformed","SVG worker stopped. Try importing again."))
      target.onmessage=({data}:MessageEvent<Extract<GeometryReply,{error:string}>|XMLChunk|T>)=>{
        if("error" in data) return fail(new InvalidSVG(data.error,data.message))
        if("tokens" in data){
          try {chunk!(data)} catch(error){fail(error)}
          return
        }
        clear()
        idle=setTimeout(reset,30000)
        resolve(data)
      }
      try{target.postMessage(message)}
      catch(error){fail(error)}
    })
  }
  function batch(inputs:PathInput[],remaining:number,signal:AbortSignal){
    return request<Geometry>({inputs,remaining,wasm:runtime.wasm},signal)
  }
  async function parse(xml:string|Blob,{limits,progress,signal,metrics}:Parameters<ImportAdapter["prepare"]>[1]){
    // Rebuild only an inert tree for CSS matching and SVG text layout.
    // The parser never attaches imported nodes to the active document.
    const doc=document.implementation.createDocument(null,"")
    const ids=new Map<string,Element>()
    let parent:Element|null=null
    let total=0
    const reply=await request<XMLDone>({xml,wasm:runtime.wasm,maxBytes:limits.inputBytes,
      maxDepth:limits.depth,maxCommands:limits.pathCommands,maxElements:limits.expandedElements},signal,({tokens,count})=>{
      const start=performance.now()
      for(let i=0;i<tokens.length;){
        const type=tokens[i++]
        if(type===0) parent=parent!.parentElement
        else if(type===1){
          const name=tokens[i++] as string,ns=tokens[i++] as string
          const element=doc.createElementNS(ns || null,name)
          for(let n=tokens[i++] as number;n>0;n--){
            const key=tokens[i++] as string,uri=tokens[i++] as string,value=tokens[i++] as string
            if(uri) element.setAttributeNS(uri,key,value)
            else element.setAttribute(key,value)
          }
          if(element.id){
            if(ids.has(element.id)) throw new InvalidSVG("malformed","Duplicate SVG identifier.")
            ids.set(element.id,element)
          }
          const container:Node=parent ?? doc
          container.appendChild(element)
          parent=element
        }else{
          const text=tokens[i++] as string
          parent!.appendChild(type===4 ? doc.createCDATASection(text) : doc.createTextNode(text))
        }
      }
      total=count
      progress?.("xml",count)
      if(metrics){
        metrics.xmlChunks++
        metrics.maxXmlSliceMs=Math.max(metrics.maxXmlSliceMs,performance.now()-start)
      }
    })
    if(metrics) metrics.xmlMs=reply.xmlMs
    return {doc,ids,total}
  }
  return {start,warm,batch,reset,parse}
}
