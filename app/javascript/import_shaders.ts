import { Fill, Stroke } from "@agasyanc/palka/appearance"
import type { CanvasKit, Path, Surface } from "canvaskit-wasm"
import type { VectorObject } from "./document"
import { gradientFrame, isRamp, shader } from "./gradients"
import type { ImportMetrics } from "./files/import_plan"

// The scratch targets share the viewport's Ganesh context. Cache only the
// variants tried on this surface, never native paints, paths or snapshots.
const warmed=new WeakMap<Surface,Set<number>>()
export function importShaders(kit:CanvasKit,current:()=>Surface|null,metrics?:ImportMetrics){
  let frame=0,disabled=false
  const offered=new Set<number>()
  // Borrow paths only until the editor publishes or disposes its stage.
  // Limit speculative GPU work to one variant per animation frame.
  const queue=new Map<number,()=>void>()
  function run(){
    frame=0
    const next=queue.entries().next()
    if(next.done || disabled) return
    const [key,draw]=next.value
    queue.delete(key)
    draw()
    if(queue.size && !disabled) frame=requestAnimationFrame(run)
  }
  function stop(){
    if(frame) cancelAnimationFrame(frame)
    frame=0
    queue.clear()
  }
  function sample(item:VectorObject,path:Path,mask:boolean){
    if(disabled || item.paths.length!==1 || item.paths[0].nodes.length>64) return
    const base=item.appearance?.items[0]
    const ramp=base instanceof Fill && isRamp(base.paint) ? base.paint : undefined
    if(!mask && !ramp && (!item.fill || item.appearance || item.paths[0].nodes.length<2)) return
    const line=item.appearance?.items[1]
    const stroke=line instanceof Stroke && !line.dash.length && line.paint.kind==="solid" ? line : undefined
    // Key by shader family, simple outline and large stop table.
    const focal=ramp?.kind==="radial" && (ramp.focal.x!==ramp.center.x || ramp.focal.y!==ramp.center.y)
    const family=mask ? 0 : !ramp ? 1 : ramp.kind==="linear" ? 2 : focal ? 3 : ramp.kind==="radial" ? 4 : 5
    const kind=family*4+Number(!!stroke)*2+Number(!!ramp && ramp.stops.length>8)
    if(offered.has(kind)) return
    offered.add(kind)
    const surface=current()
    if(!surface) return
    const seen=warmed.get(surface) ?? new Set<number>()
    if(!warmed.has(surface)) warmed.set(surface,seen)
    if(seen.has(kind)) return
    queue.set(kind,()=>{
      if(surface!==current() || seen.has(kind)) return
      seen.add(kind)
      draw(surface)
    })
    if(!frame) frame=requestAnimationFrame(run)
    function draw(surface:Surface){
      const start=performance.now()
      try {
        const info={width:48,height:48,colorType:kit.ColorType.RGBA_8888,
          alphaType:kit.AlphaType.Premul,colorSpace:kit.ColorSpace.SRGB}
        const scratch=surface.getCanvas().makeSurface(info)
        if(!scratch) return
        try {
          const ctx=scratch.getCanvas()
          ctx.clear(kit.TRANSPARENT)
          const [l,t,r,b]=path.getBounds()
          ctx.save()
          ctx.translate(24-(l+r)/2,24-(t+b)/2)
          const paint=new kit.Paint()
          try {
            paint.setAntiAlias(true)
            if(mask){
              ctx.clear(kit.WHITE)
              paint.setBlendMode(kit.BlendMode.DstIn)
              ctx.saveLayer(paint)
              paint.setBlendMode(kit.BlendMode.SrcOver)
            }
            if(ramp && base instanceof Fill){
              paint.setColor(kit.Color(255,255,255,base.opacity))
              const fill=shader(kit,ramp,gradientFrame(item))
              if(fill) try {paint.setShader(fill)} finally {fill.delete()}
            }
            ctx.drawPath(path,paint)
            if(mask) ctx.restore()
            else if(stroke){
              paint.setShader(null)
              paint.setColor(kit.Color(0,0,0,stroke.opacity))
              paint.setStyle(kit.PaintStyle.Stroke)
              paint.setStrokeWidth(stroke.width)
              ctx.drawPath(path,paint)
            }
            ctx.restore()
            scratch.flush()
          } finally {paint.delete()}
        } finally {scratch.dispose()}
        if(metrics) metrics.warmups++
      } catch {
        // Loss of a GPU surface must not prevent a detached SVG import.
        disabled=true
      } finally {
        const ms=performance.now()-start
        if(ms>50) disabled=true
        if(metrics){
          metrics.warmMs+=ms
          metrics.maxWarmMs=Math.max(metrics.maxWarmMs,ms)
        }
      }
    }
  }
  return {sample,stop}
}
