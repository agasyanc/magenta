import type { CanvasKit, TypefaceFontProvider } from "canvaskit-wasm"
import { Color } from "@agasyanc/palka/color"
import { artworkPainter } from "../artwork_painter"
import { svgMarkup } from "./formats"
import { rasterCanvas, rasterSurface, encodePNG } from "../copy_image"
import type { MagentaDocument } from "../document"
import { outputSize, planExport, rasterSize, type ExportTarget } from "../export_plan"
import { imageCache } from "../images"
import { booleanResult } from "../path_operations"
import { pathCache } from "../render_cache"
import { textLayout } from "../text"
import type { TimelineView } from "../timing"

export type Progress=(stage:string,fraction?:number)=>void
export const extensions={PNG:"png",JPEG:"jpg",WebP:"webp",SVG:"svg"}
export type ExportFormat=keyof typeof extensions
export type Settings={format:ExportFormat,scale:number,quality:number,background?:Color}

type Raster=ReturnType<typeof rasterSurface>

async function encode(kit:CanvasKit,raster:Raster,format:Exclude<ExportFormat,"SVG">,quality:number) {
  if (format==="PNG") return encodePNG(kit,raster,false)!
  const type="image/"+format.toLowerCase()
  // Matte only the encoder copy. The cached pixels keep their original alpha.
  const canvas=rasterCanvas(kit,raster,format==="JPEG")
  try {
    const blob="convertToBlob" in canvas ? await canvas.convertToBlob({type,quality:quality/100}) :
      await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,type,quality/100))
    if (blob?.type!==type) throw Error("Could not encode "+format+" in this browser. Try PNG.")
    return blob
  } finally {canvas.width=canvas.height=0}
}

export function exportEngine(kit:CanvasKit,fonts:TypefaceFontProvider,doc:MagentaDocument,
  time?:number,view?:TimelineView,progress:Progress=()=>{}) {
  const assets=new Map(doc.assets.map(asset=>[asset.id,asset]))
  const cache=imageCache(kit,8*1024*1024),paths=pathCache(kit,true),engine=textLayout(kit,fonts)
  const paint=new kit.Paint()
  paint.setAntiAlias(true)
  let raster:(Raster & {key:string})|undefined
  function releaseRaster(){
    raster?.surface.dispose()
    raster=undefined
  }
  function releaseFrame() {
    releaseRaster()
    paths.retain([])
    engine.retain(new Set())
    cache.retain([])
  }
  function prepare(target:ExportTarget) {
    releaseFrame()
    const request={target,time,view}
    progress("Preparing artwork…")
    const plan=planExport(kit,doc,request,engine,fonts)
    let count=0,last=0
    function step() {
      // Release paths between objects without flushing reused bitmaps.
      if (++count%128===0) paths.retain([])
      if (count%32 || performance.now()-last<40) return
      last=performance.now()
      progress("Rendering…",Math.min(.99,count/plan.items.length))
    }
    const draw=artworkPainter(kit,assets,plan.groups,cache,engine,paths,paint,
      group=>booleanResult(kit,group,plan.groups),plan.placements,step)
    return {
      box:plan.box,
      size:(scale:number,format:ExportFormat="PNG")=>format==="SVG" ? outputSize(plan,scale) : rasterSize(plan,scale),
      async render({format,scale,quality,background}:Settings) {
        if (format==="SVG") {
          progress("Writing SVG…")
          const markup=svgMarkup(doc,kit,fonts,request,{plan,...outputSize(plan,scale),background})
          return new Blob([markup],{type:"image/svg+xml"})
        }
        if (format==="JPEG" && background) background=new Color(background.r,background.g,background.b,1)
        const size={...rasterSize(plan,scale),scale,background}
        // A single native surface serves all encoders until geometry,
        // resolution or the painted background changes.
        const key=JSON.stringify([scale,background?.toArray()])
        if (!raster || raster.key!==key) {
          releaseRaster()
          count=last=0
          progress("Rendering…",0)
          raster={key,...rasterSurface(kit,plan,draw,size)}
        }
        progress("Encoding "+format+"…")
        return encode(kit,raster,format,quality)
      }
    }
  }
  function dispose() {
    releaseFrame()
    paint.delete()
  }
  return {prepare,releaseFrame,dispose}
}
