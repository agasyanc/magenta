import {clipboardGeometry} from "./svg_replay"
import type { PaintInput, PaintResult } from "./svg_paint_plan"
import { geometryReader, readGeometry, type PathInput } from "./svg_geometry"
import { svgSession, svgRuntimes } from "./svg_session"
import { extent, fitGroups } from "../frames"
import { svgTree } from "./svg_tree"
import { InvalidSVG, length, limit, type Size } from "./svg_common"
import { Point } from "@agasyanc/palka/geometry"
import type { CanvasKit, TypefaceFontProvider } from "canvaskit-wasm"
import { decodeAppearance } from "../appearance"
import { svgOriginals, svgText } from "./svg_content"
import { newDocument, newId, pruneImages, type VectorObject } from "../document"
import { box, pathData, type Contour, type Shape } from "../geometry"
import { transferFiles } from "../images"
import { bounds } from "../selection"
import type { ImportAdapter, ImportPlan, ImportProgress, ImportResult, ImportSource, ImportWarning } from "./import_plan"

function svgGeometry(el: Element,size:Size) {
  const num=(key:string)=>length(el.getAttribute(key),key==="r" ? Math.hypot(size.width,size.height)/Math.SQRT2 :
    /y|height/.test(key) ? size.height : size.width)
  switch (el.localName) {
    case "path": return el.getAttribute("d")
    case "line": return `M${num("x1")} ${num("y1")}L${num("x2")} ${num("y2")}`
    case "polyline":
    case "polygon": return "M" + el.getAttribute("points") + (el.localName === "polygon" ? "Z" : "")
    case "rect": {
      const x = num("x"), y = num("y"), w = num("width"), h = num("height")
      if (!(w>0 && h>0)) return
      const rx=Math.min(w/2,el.hasAttribute("rx") ? num("rx") : num("ry"))
      const ry=Math.min(h/2,el.hasAttribute("ry") ? num("ry") : num("rx"))
      if(rx>0 && ry>0){
        // Cubic quarter ellipses keep rounded clip corners editable.
        const k=4*(Math.SQRT2-1)/3,dx=rx*k,dy=ry*k
        return `M${x+rx} ${y}h${w-2*rx}c${dx} 0 ${rx} ${ry-dy} ${rx} ${ry}`+
          `v${h-2*ry}c0 ${dy} ${dx-rx} ${ry} ${-rx} ${ry}`+
          `h${2*rx-w}c${-dx} 0 ${-rx} ${dy-ry} ${-rx} ${-ry}`+
          `v${2*ry-h}c0 ${-dy} ${rx-dx} ${-ry} ${rx} ${-ry}Z`
      }
      return `M${x} ${y}h${w}v${h}h${-w}Z`
    }
    case "circle":
    case "ellipse": {
      const x = num("cx"), y = num("cy"), rx = num("r") || num("rx"), ry = num("r") || num("ry")
      if (!(rx>0 && ry>0)) return
      return pathData({ paths: [box(new Point(x-rx,y-ry),new Point(x+rx,y+ry),true,false,false)] })
    }
  }
}

export const svgLimits=Object.freeze({
  inputBytes:48_000_000, depth:96, expandedElements:100_000, pathCommands:500_000,
  originalBytes:36_000_000, decodedPixels:128*1024*1024
})

export function svgFile(file:File) {
  return /\.svg$/i.test(file.name) || file.type==="image/svg+xml"
}

const fragment=/^<(?:path|g|use|image|text|circle|ellipse|line|polygon|polyline|rect)\b/
const rawPath=/^m[\s,]*[-+.\d]/i
export function transferSVG(data:DataTransfer):ImportSource|undefined {
  const xml=data.getData("image/svg+xml")
  if (xml.trim()) return {kind:"clipboard",mime:"image/svg+xml",text:xml}
  const files=transferFiles(data)
  const file=files.find(svgFile)
  if (file) return {kind:"file",file:{name:file.name,blob:file}}
  if (files.length) return
  const text=data.getData("text/plain")
  if (/^\s*(?:<svg\b|<\?xml\b|<!--|<!DOCTYPE\s+svg)/i.test(text) || fragment.test(text.trimStart()) || rawPath.test(text.trimStart()))
    return {kind:"clipboard",mime:"text/plain",text}
}

// A fresh random namespace per import, with unique suffixes across objects,
// paths and anchors. Even the largest allowed plan fits in 32 counter bits.
function partIds(){
  const prefix=newId().slice(0,24)
  let index=0
  // Flat IDs avoid flattening thousands of concatenated strings during JSON encoding.
  return ()=>[prefix,(index++).toString(16).padStart(8,"0")].join("")
}

function readPaint(shape:Shape,el:Element,resources:Map<string,string>,warn:(feature:string,el:Element)=>void){
  const width=Number(el.getAttribute("stroke-width"))
  if(el.getAttribute("data-magenta-open")!=="true" && Number.isFinite(width) && width>0) shape.width=width
  shape.evenOdd=el.getAttribute("fill-rule")==="evenodd"
  if(el.getAttribute("fill")==="none") shape.fill=false
  const data=el.getAttribute("data-magenta-appearance")
  if(data){
    try {
      const meta=JSON.parse(decodeURIComponent(data))
      for(const layer of meta.layers) if(layer.texture){
        const id=resources.get(encodeURIComponent(layer.texture.asset))
        if(!id) throw new InvalidSVG("asset","Missing SVG texture.")
        layer.texture.asset=id
      }
      shape.appearance=decodeAppearance(meta.layers)
      if(Number.isFinite(meta.compositeOpacity) && meta.compositeOpacity>=0 && meta.compositeOpacity<1)
        shape.compositeOpacity=meta.compositeOpacity
      shape.fill=meta.fill===true
      shape.width=Number.isFinite(meta.width) && meta.width>0 ? meta.width : undefined
    } catch(error){
      if(error instanceof InvalidSVG) throw error
      warn("invalid Magenta appearance",el)
    }
  }
}

function readFile(blob:Blob,signal:AbortSignal,progress?:ImportProgress){
  if(typeof FileReader==="undefined") return blob.text()
  signal.throwIfAborted()
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    const abort=()=>reader.abort()
    signal.addEventListener("abort",abort,{once:true})
    reader.onprogress=e=>progress?.("read",e.loaded,blob.size)
    reader.onloadend=()=>{
      signal.removeEventListener("abort",abort)
      if(signal.aborted || reader.error) reject(signal.reason ?? reader.error)
      else resolve(reader.result as string)
    }
    reader.readAsText(blob,"UTF-8")
  })
}

export function svgImportAdapter(kit:CanvasKit,fonts?:TypefaceFontProvider,canvas?:HTMLCanvasElement):ImportAdapter {
  const runtime=canvas && svgRuntimes.get(canvas)
  const worker=runtime && svgSession(runtime)
  type Replay=NonNullable<ReturnType<ReturnType<typeof clipboardGeometry>["finish"]>>
  let cached:{text:string,mime:string,replay:Replay}|undefined
  let expires:ReturnType<typeof setTimeout>|undefined
  function remember(value?:typeof cached){
    clearTimeout(expires)
    cached=value
    if(value) expires=setTimeout(()=>{cached=undefined},30000)
  }
  return {async prepare(source,options){
    const {signal,limits,progress,stageVector,metrics}=options
    try {
      signal.throwIfAborted()
      if(worker) signal.addEventListener("abort",worker.reset,{once:true})
      progress?.("read",0)
      const clipboard=worker && source.kind==="clipboard" && limits===svgLimits && source.text.length<=2_000_000 ? source : undefined
      if(clipboard && cached && cached.text===clipboard.text && cached.mime===clipboard.mime){
        remember(cached)
        return {status:"ready",plan:await cached.replay(partIds(),options)}
      }
      remember()
      let replay=clipboard && clipboardGeometry()
      const file=source.kind==="file" ? source.file : undefined
      if(file) limit(file.blob.size>limits.inputBytes)
      if(file) worker?.start()
      // Pass a file handle directly to the worker. Plain clipboard paths
      // still use the geometry reader and do not require an XML document.
      let text=""
      if(source.kind==="clipboard" || !worker){
        const input=source.kind==="clipboard" ? source.text : await readFile(source.file.blob,signal,progress)
        signal.throwIfAborted()
        const max=source.kind==="clipboard" && !input.includes("data-magenta-asset") && !/data:image\/(png|jpeg|gif|webp);base64,/i.test(input)
          ? Math.min(2_000_000,limits.inputBytes) : limits.inputBytes
        limit(input.length>max || new TextEncoder().encode(input).length>max)
        text=input.trim()
      }
      const raw=source.kind==="clipboard" && rawPath.test(text)
      if(!raw && source.kind==="clipboard" && source.mime==="text/plain" && !text.startsWith("<"))
        return {status:"unsupported"}
      if(!file) worker?.start()
      const doc=newDocument(file?.name.replace(/\.svg$/i,"") || "Untitled")
      const objects=doc.objects
      let slice=false
      let viewport:ImportPlan["viewport"],rootFrame:ImportPlan["rootFrame"]
      const warnings=new Map<string,ImportWarning>()
      function warn(feature:string,el:Element,code:ImportWarning["code"]="unsupported"){
        const current=warnings.get(feature)
        if(current) current.count++
        else warnings.set(feature,{feature,code,count:1,firstElementId:el.id || undefined})
      }
      const resources=new Map<string,string>()
      const nextId=partIds()
      let remaining=limits.pathCommands
      type Reply=Awaited<ReturnType<NonNullable<typeof worker>["batch"]>>
      type Action=(read:()=>Contour[],paints:Reply["paints"])=>void
      let inputs:PathInput[]=[],actions:Action[]=[]
      let pending:Promise<{reply:Reply}|{error:unknown}>|undefined
      let previous:Action[]=[]
      function emit(action:()=>void){
        if(worker) actions.push(action)
        else action()
      }
      function convert(d:string,matrix?:DOMMatrix,el?:Element,finish?:(item:VectorObject,result?:PaintResult)=>void,paint?:PaintInput){
        const input:PathInput={d,matrix}
        if(paint) input.paint=paint
        if(worker){
          if(/[cCsSqQtTaA]/.test(d)) worker.warm()
          const index=inputs.push(input)-1
          actions.push((read,paints)=>append(read(),el,finish,paints?.[index]))
        }else{
          const {paths,used}=readGeometry(kit,input,remaining)
          remaining-=used
          append(paths,el,finish)
        }
      }
      // One batch in flight, one being traversed. Send the next request
      // before materializing the previous paths. Charge its command budget
      // first, so speculative traversal never bypasses the document limit.
      async function flush(drain:boolean){
        if(!worker) return
        signal.throwIfAborted()
        const start=metrics && performance.now()
        const result=pending && await pending
        signal.throwIfAborted()
        if(result && "error" in result) throw result.error
        if(result){
          remaining-=result.reply.used
          if(metrics){
            metrics.waitWorkerMs+=performance.now()-start!
            metrics.prefetched+=result.reply.prefetched
          }
        }
        pending=undefined
        if(inputs.length){
          if(metrics){
            metrics.batches++
            if(result) metrics.overlapped++
          }
          // Traversal can throw or be cancelled before the next await.
          pending=worker.batch(inputs,remaining,signal).then(reply=>({reply}),error=>({error}))
        }
        if(result){
          replay?.add(result.reply.data)
          const read=geometryReader(result.reply.data)
          for(const apply of previous) apply(read,result.reply.paints)
        }
        if(!pending){
          // This chunk contains only structural actions.
          for(const apply of actions) apply(emptyReader,undefined)
        }
        previous=pending ? actions : []
        inputs=[]
        actions=[]
        if(drain && pending) await flush(true)
      }
      function emptyReader():Contour[]{throw Error("Missing geometry batch")}
      function append(paths:Contour[],el?:Element,finish?:(item:VectorObject,result?:PaintResult)=>void,result?:PaintResult){
        if(!paths.length){ replay=undefined; if(el) warn("invalid geometry",el); return }
        for(const path of paths){
          path.id=nextId()
          for(const node of path.nodes) node.id=nextId()
        }
        const item:VectorObject={paths,fill:paths.some(p=>p.closed),type:"vector",id:nextId()}
        if(el && (el.hasAttribute("data-magenta-appearance") || el.hasAttribute("data-magenta-open")))
          readPaint(item,el,resources,warn)
        objects.push(item)
        finish?.(item,result)
        replay?.vectors.push(item)
        if(viewport && worker) stageVector?.(item,viewport)
      }

      if(raw) {
        progress?.("resolve",0)
        progress?.("convert",0,1)
        convert(text)
        if(inputs.length) await flush(true)
      } else {
        if(!worker && /<!ENTITY\b|<!DOCTYPE[^>]*\[/i.test(text)) throw new InvalidSVG("malformed","Unsupported SVG declaration.")
        // Clipboard tools also provide isolated SVG elements without a root.
        const markup=source.kind==="clipboard" && fragment.test(text) ? "<svg>"+text+"</svg>" : text
        if(worker) progress?.("xml",0)
        const treeData=await worker?.parse(file?.blob ?? markup,{limits,signal,progress,metrics})
        signal.throwIfAborted()
        const xml=treeData?.doc ?? new DOMParser().parseFromString(markup,"image/svg+xml")
        progress?.("resolve",0)
        const root=xml.documentElement
        if(root.localName!=="svg" || xml.querySelector("parsererror") ||
           root.namespaceURI && root.namespaceURI!=="http://www.w3.org/2000/svg")
          throw new InvalidSVG("malformed","Invalid SVG document.")
        slice=/\bslice\s*$/.test(root.getAttribute("preserveAspectRatio") ?? "")
        const total=treeData?.total ?? xml.querySelectorAll("*").length
        limit(total>limits.expandedElements)
        const original=svgOriginals(kit,doc.assets,nextId,limits,warn)
        for(const el of xml.querySelectorAll("defs image[data-magenta-asset]")){
          const key=el.getAttribute("data-magenta-asset")!
          const {id}=original(el,true)!
          if(resources.has(key) && resources.get(key)!==id) throw new InvalidSVG("asset","Ambiguous SVG texture.")
          resources.set(key,id)
        }
        const textBlock=svgText(kit,fonts,nextId,limits,warn)
        const tree=await svgTree(xml,{objects,nextId,warn,original,textBlock,
          total,ids:treeData?.ids,emit,flush,viewport:rect=>{if(total>=500) viewport=rect},
          convert(el,matrix,size,finish,paint){
            const d=el.getAttribute("data-magenta-path") ?? svgGeometry(el,size)
            if(!d || /NaN|Infinity/.test(d)){ warn("unsupported geometry",el); return }
            convert(d,matrix,el,finish,paint)
          }
        },{signal,limits,progress,metrics})
        viewport=tree.viewport
        rootFrame=tree.rootFrame
        if(rootFrame && rootFrame.name==="SVG") rootFrame.name=doc.name
      }
      progress?.("validate",0)
      signal.throwIfAborted()
      if(!doc.objects.length) throw new InvalidSVG("empty","No supported SVG artwork found.")
      limit(objects.length>limits.expandedElements)
      // Clip and crop wrappers can add levels beyond the XML nesting.
      if(objects.some(item=>item.type==="group" && item.maskId)) {
        const levels=new Map<string,number>()
        for(const item of objects){
          const depth=item.parentId ? levels.get(item.parentId)!+1 : rootFrame ? 2 : 1
          limit(!Number.isFinite(depth) || depth>limits.depth)
          levels.set(item.id,depth)
        }
      }
      pruneImages(doc)
      doc.objects=fitGroups(objects)
      const anchors:Point[]=[]
      for(const item of doc.objects){
        if(item.type==="vector") {
          for(const path of item.paths) for(const node of path.nodes) anchors.push(node.p)
        } else if(item.type!=="group") anchors.push(...extent(item))
      }
      const anchorBounds=bounds(anchors)
      // Keep direct point editing for plain artwork. If the root crops
      // geometry, placement needs the same clipping frame as Open.
      if(rootFrame?.clip && viewport && (anchorBounds.x<0 || anchorBounds.y<0 ||
          anchorBounds.x+anchorBounds.width>viewport.width || anchorBounds.y+anchorBounds.height>viewport.height ||
          slice)){
        wrapViewport(doc.objects,rootFrame)
        rootFrame=undefined
      }
      const plan:ImportPlan={name:doc.name,objects:doc.objects,assets:doc.assets,viewport,rootFrame,anchorBounds,warnings:[...warnings.values()]}
      const reuse=replay?.finish(plan)
      if(clipboard && reuse) remember({text:clipboard.text,mime:clipboard.mime,replay:reuse})
      return {status:"ready",plan}
    } catch(error){
      if(signal.aborted) return {status:"cancelled"}
      worker?.reset()
      if(error instanceof InvalidSVG) return {status:"failed",code:error.code,message:error.message}
      return {status:"failed",code:"malformed",message:"Could not read SVG geometry."}
    } finally {
      if(worker) signal.removeEventListener("abort",worker.reset)
    }
  }}
}

function wrapViewport(objects:ImportPlan["objects"],frame:NonNullable<ImportPlan["rootFrame"]>){
  for(const item of objects) item.parentId ??= frame.id
  objects.unshift(frame)
}

export function svgDocument(plan:ImportPlan){
  const doc=newDocument(plan.name)
  doc.assets=plan.assets
  doc.objects=plan.objects
  const center=(plan.viewport ?? plan.anchorBounds).center
  if(plan.rootFrame) wrapViewport(doc.objects,plan.rootFrame)
  for(const item of doc.objects){
    if(item.type==="vector") for(const path of item.paths) for(const node of path.nodes) node.p=node.p.subtract(center)
    else item.center=item.center.subtract(center)
  }
  return doc
}
