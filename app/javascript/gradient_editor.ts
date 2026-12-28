import { Point } from "@agasyanc/palka/geometry"
import { Stroke } from "@agasyanc/palka/appearance"
import type { Canvas, CanvasKit, Paint } from "canvaskit-wasm"
import { newId, type VectorObject } from "./document"
import { appearance, layers } from "./appearance"
import { axis, radialMap, gradientFrame, isRamp, moveHandle, sample, type Ramp } from "./gradients"
import type { Drag } from "./selection"

export class GradientEditor {
  private focus?: { shape: string, layer: string, stop: string }
  constructor(private refresh: () => void) {}

  get active() { return !!this.focus }

  stop(shape: VectorObject, layer: string) {
    return this.focus?.shape === shape.id && this.focus.layer === layer ? this.focus.stop : undefined
  }

  select(shape: VectorObject, layer: string, stop: string) {
    this.focus = {shape:shape.id,layer,stop}
    this.refresh()
  }

  close() {
    this.focus = undefined
    this.refresh()
  }

  target(shapes: VectorObject[]) {
    const shape = shapes[0]
    if (!this.focus || shapes.length !== 1 || shape.id !== this.focus.shape) return
    const stack = appearance(shape)
    const layer = layers(stack).find(item => item.id === this.focus!.layer)
    if (!layer?.visible || !isRamp(layer.paint)) return
    const ramp = layer.paint
    const stop = ramp.getStop(this.focus.stop) ?? ramp.stops[0]
    const frame = gradientFrame(shape,layer instanceof Stroke ? layer.width : 1)
    const set = (paint: Ramp) => { shape.appearance = stack.update(layer.id,{paint}) }
    return {shape,layer,ramp,frame,stop,set}
  }

  remove(target: Target) {
    const {ramp,stop,set,shape,layer} = target
    if (ramp.stops.length <= 2) return
    const updated = ramp.removeStop(stop.id)
    set(updated)
    this.select(shape,layer.id,updated.orderedStops()[0].id)
  }

  down(target: Target, p: Point, zoom: number): Drag | undefined {
    const {ramp,frame,shape,layer,set} = target
    const {a,b,markers,offset,focus} = controls(target,zoom)
    if(ramp.kind==="radial" && focus && p.distance(focus)*zoom<=6){
      const inverse=ramp.transform.inverted()
      return q=>{
        const local=inverse.transformPoint(q.subtract(a))
        const factor=Math.min(1,a.distance(b)/Math.max(local.length(),1e-10))
        set(ramp.with({focal:frame.local(a.add(local.multiply(factor)))}))
      }
    }
    const hit = markers.slice().reverse().find(m => m.p.distance(p)*zoom <= 10)
    const start = a.distance(p) <= b.distance(p)
    if (!hit && (start ? a : b).distance(p)*zoom <= 9) {
      const origin = start ? a : b
      return (q,e) => set(moveHandle(ramp,frame,start,origin.add(q.subtract(p)),e.shiftKey))
    }
    const t = offset(p)
    const onLine = a.add(b.subtract(a).multiply(t)).distance(p)*zoom <= 6
    if (hit || onLine) {
      const id = hit?.stop.id ?? newId()
      const initial = hit ? ramp : ramp.addStop({id,offset:t,color:sample(ramp,t)})
      if (!hit) set(initial)
      this.select(shape,layer.id,id)
      const delta = (hit?.stop.offset ?? t)-t
      return q => set(initial.updateStop(id,{offset:Math.max(0,Math.min(1,offset(q)+delta))}))
    }
    if (p.x < frame.x || p.x > frame.x+frame.w || p.y < frame.y || p.y > frame.y+frame.h) return
    // Draw a fresh axis without replacing the existing colors.
    return (q,e) => {
      if (q.distance(p)*zoom < 3) return
      const moved = ramp.kind === "linear" ? ramp.with({start:frame.local(p)}) : ramp.with({center:frame.local(p)})
      set(moveHandle(moved,frame,false,q,e.shiftKey))
    }
  }

  draw(target: Target, kit: CanvasKit, ctx: Canvas, paint: Paint, z: number) {
    const {a,b,markers,focus} = controls(target,z)
    const dark = kit.Color(44,40,54)
    const accent = kit.Color(237,0,124)
    paint.setStyle(kit.PaintStyle.Stroke)
    for (const [width,color] of [[3,kit.WHITE],[1,dark]] as const) {
      paint.setColor(color)
      paint.setStrokeWidth(width/z)
      if(target.ramp.kind==="radial" && !target.ramp.transform.is_identity()){
        ctx.save()
        ctx.concat(radialMap(target.ramp,a))
        ctx.drawCircle(a.x,a.y,a.distance(b),paint)
        ctx.restore()
      } else if(target.ramp.kind!=="linear") ctx.drawCircle(a.x,a.y,a.distance(b),paint)
      ctx.drawLine(a.x,a.y,b.x,b.y,paint)
      for (const m of markers) ctx.drawLine(m.base.x,m.base.y,m.p.x,m.p.y,paint)
    }
    paint.setStyle(kit.PaintStyle.Fill)
    for (const point of [a,b]) {
      ctx.drawCircle(point.x,point.y,6/z,paint)
      paint.setColor(kit.WHITE)
      ctx.drawCircle(point.x,point.y,4.5/z,paint)
      paint.setColor(dark)
    }
    if(focus){
      paint.setColor(kit.WHITE)
      ctx.drawCircle(focus.x,focus.y,5/z,paint)
      paint.setColor(accent)
      ctx.drawCircle(focus.x,focus.y,3/z,paint)
    }
    for (const {p,stop} of markers) {
      const active = stop.id === target.stop.id
      paint.setColor(active ? accent : dark)
      ctx.drawCircle(p.x,p.y,(active ? 9 : 8)/z,paint)
      paint.setColor(kit.WHITE)
      ctx.drawCircle(p.x,p.y,7/z,paint)
      paint.setColor(kit.Color(...stop.color.toArray()))
      ctx.drawCircle(p.x,p.y,5.5/z,paint)
    }
  }
}

type Target = NonNullable<ReturnType<GradientEditor["target"]>>

function controls({ramp,frame,stop}: Target, zoom: number) {
  const {a,b} = axis(ramp,frame)
  const v = b.subtract(a)
  const normal = new Point(-v.y,v.x).multiply(20/zoom/Math.max(1e-8,v.length()))
  const markers = ramp.stops.map(item => {
    const base = a.add(v.multiply(item.offset))
    return {base,p:base.add(normal),stop:item}
  })
  // Draw the selected stop last, even when two offsets coincide.
  markers.sort((l,r) => Number(l.stop.id === stop.id)-Number(r.stop.id === stop.id))
  const offset = (p: Point) => Math.max(0,Math.min(1,p.subtract(a).dot(v)/Math.max(1e-12,v.dot(v))))
  const focus=ramp.kind==="radial" ? a.add(ramp.transform.transformPoint(frame.world(ramp.focal).subtract(a))) : undefined
  return {a,b,markers,offset,focus:focus && focus.distance(a)*zoom>9 ? focus : undefined}
}
