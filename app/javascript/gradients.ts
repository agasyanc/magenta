import { Color } from "@agasyanc/palka/color"
import { Point, snapDirection } from "@agasyanc/palka/geometry"
import { LinearGradient, RadialGradient, ConicGradient, SolidPaint, type Paint, type PaintPoint } from "@agasyanc/palka/paint"
import type { CanvasKit } from "canvaskit-wasm"
import type { Shape } from "./geometry"
import { shapeKnots } from "./knots"
import { bounds } from "./selection"

export type Ramp = LinearGradient | RadialGradient | ConicGradient
export type PaintKind = "solid" | Ramp["kind"]
export const isRamp = (paint: Paint): paint is Ramp =>
  paint instanceof LinearGradient || paint instanceof RadialGradient || paint instanceof ConicGradient

export function switchPaint(paint: Paint, kind: PaintKind, selected?: string, shape?: Shape) {
  if (paint.kind === kind) return paint
  const first = isRamp(paint) ? (paint.getStop(selected ?? "") ?? paint.stops[0]).color : paint instanceof SolidPaint ? paint.color : new Color("#2a2633")
  if (kind === "solid") return new SolidPaint(first)
  const stops = isRamp(paint) ? paint.stops : [
    { id: "start", offset: 0, color: first },
    { id: "end", offset: 1, color: new Color(first.r+first.g+first.b > 600 ? "#2a2633" : "#ffffff").opacify(first.alpha) }
  ]
  const center = { x: .5, y: .5 }
  if (kind === "linear") {
    const frame = shape && gradientFrame(shape)
    if (frame && frame.h > 4*frame.w) return new LinearGradient({ start:{x:.5,y:0}, end:{x:.5,y:1}, stops })
    return new LinearGradient({ start:{x:0,y:.5}, end:{x:1,y:.5}, stops })
  }
  if (kind === "radial") return new RadialGradient({ center, radius: .5, stops })
  return new ConicGradient({ center, angle: 0, stops })
}

export function encodeGradient(paint: Ramp) {
  const stops = paint.stops.map(({ id,offset,color }) => ({ id,offset,color:color.toRgbaString() }))
  if (paint.kind === "linear") return { kind: paint.kind, start: paint.start, end: paint.end, stops } as const
  if (paint.kind === "radial") return { kind: paint.kind, center: paint.center, radius: paint.radius, stops } as const
  return { kind: paint.kind, center: paint.center, angle: paint.angle, stops } as const
}

export function decodeGradient(data: ReturnType<typeof encodeGradient>, readColor: (value: string) => Color) {
  const stops = data.stops.map(({id, offset, color}) => {
    if (typeof id !== "string" || typeof color !== "string") throw new Error("Invalid gradient stop")
    return { id,offset,color:readColor(color) }
  })
  if (data.kind === "linear") return new LinearGradient({ start:data.start,end:data.end,stops })
  if (data.kind === "radial" && data.radius > 0) return new RadialGradient({ center:data.center,radius:data.radius,stops })
  if (data.kind === "conic") return new ConicGradient({ center:data.center,angle:data.angle,stops })
  throw new Error("Invalid gradient")
}

export function sample(ramp: Ramp, offset: number) {
  const stops = ramp.orderedStops()
  const i = stops.findIndex(s => s.offset > offset)
  if (i < 0) return stops[stops.length-1].color
  if (!i) return stops[0].color
  const a = stops[i-1], b = stops[i]
  const t = (offset-a.offset)/(b.offset-a.offset)
  const mix = (x:number,y:number) => x+(y-x)*t
  return new Color(Math.round(mix(a.color.r,b.color.r)),Math.round(mix(a.color.g,b.color.g)),
    Math.round(mix(a.color.b,b.color.b)),mix(a.color.alpha,b.color.alpha))
}

// Store handles relative to the shape. Give horizontal/vertical paths and brush dots a usable frame.
export function gradientFrame(shape: Shape, width = 1) {
  const rect = bounds(shapeKnots(shape).map(n => n.p))
  const w = rect.width || width, h = rect.height || width
  const x = rect.center.x-w/2, y = rect.center.y-h/2
  return { x,y,w,h, scale: Math.max(w,h),
    world: (p: PaintPoint) => new Point(x+p.x*w,y+p.y*h),
    local: (p: Point) => ({x:(p.x-x)/w,y:(p.y-y)/h}) }
}
export type Frame = ReturnType<typeof gradientFrame>

export function axis(ramp: Ramp, frame: Frame) {
  const a = frame.world(ramp.kind === "linear" ? ramp.start : ramp.center)
  const b = ramp.kind === "linear" ? frame.world(ramp.end) :
    a.add(new Point(frame.scale*(ramp.kind === "radial" ? ramp.radius : .5),0)
      .rotate(ramp.kind === "conic" ? ramp.angle : 0))
  return { a,b }
}

export function moveHandle(ramp: Ramp, frame: Frame, start: boolean, to: Point, shift: boolean) {
  const {a,b} = axis(ramp,frame)
  if (ramp.kind === "linear") {
    const fixed = start ? b : a
    const p = shift ? fixed.add(snapDirection(to.subtract(fixed),Math.PI/4)) : to
    if (fixed.distance(p) < 1e-5) return ramp
    return ramp.with(start ? {start:frame.local(p)} : {end:frame.local(p)})
  }
  if (start) return ramp.with({center:frame.local(to)})
  if (ramp.kind === "radial") return ramp.with({radius: Math.max(1e-5,a.distance(to)/frame.scale)})
  const angle = to.subtract(a).angle()
  return ramp.with({angle:shift ? Math.round(angle*4/Math.PI)*Math.PI/4 : angle})
}

export function shader(kit: CanvasKit, ramp: Ramp, frame: Frame) {
  const stops = ramp.orderedStops()
  const colors = stops.map(s => kit.Color(...s.color.toArray()))
  const offsets = stops.map(s => s.offset)
  const {a,b} = axis(ramp,frame)
  const clamp = kit.TileMode.Clamp
  if (ramp.kind === "linear") return kit.Shader.MakeLinearGradient([a.x,a.y],[b.x,b.y],colors,offsets,clamp)
  if (ramp.kind === "radial") return kit.Shader.MakeRadialGradient([a.x,a.y],a.distance(b),colors,offsets,clamp)
  return kit.Shader.MakeSweepGradient(a.x,a.y,colors,offsets,clamp,kit.Matrix.rotated(ramp.angle,a.x,a.y))
}

let sequence = 0
export function svgGradient(kit: CanvasKit, ramp: Ramp, frame: Frame, pad: number) {
  const id = "magenta-gradient-" + ++sequence
  const {a,b} = axis(ramp,frame)
  const ref = `url(#${id})`
  if (ramp.kind !== "conic") {
    const tag = ramp.kind + "Gradient"
    const coords = ramp.kind === "linear" ? `x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"` :
      `cx="${a.x}" cy="${a.y}" r="${a.distance(b)}"`
    const stops = ramp.orderedStops().map(({offset,color}) =>
      `<stop offset="${offset}" stop-color="${color.toHexString()}" stop-opacity="${color.alpha}"/>`).join("")
    return { ref, def:`<defs><${tag} id="${id}" gradientUnits="userSpaceOnUse" ${coords}>${stops}</${tag}></defs>` }
  }
  // SVG has no sweep-gradient primitive. Bake only the paint, leaving the path editable.
  const x = frame.x-pad, y = frame.y-pad, w = frame.w+2*pad, h = frame.h+2*pad
  const scale = 1024 / Math.max(w,h)
  const width = Math.ceil(w*scale), height = Math.ceil(h*scale)
  const surface = kit.MakeSurface(width,height)
  if (!surface) throw new Error("Cannot export conic gradient")
  const paint = new kit.Paint()
  const fill = shader(kit,ramp,frame)
  try {
    const canvas = surface.getCanvas()
    canvas.scale(width/w,height/h)
    canvas.translate(-x,-y)
    paint.setShader(fill)
    canvas.drawRect(kit.XYWHRect(x,y,w,h),paint)
    surface.flush()
    const image = surface.makeImageSnapshot()
    const bytes = image.encodeToBytes()
    image.delete()
    if (!bytes) throw new Error("Cannot encode conic gradient")
    let binary = ""
    for (let i=0;i<bytes.length;i+=32768) binary += String.fromCharCode(...bytes.subarray(i,i+32768))
    const def = `<defs><pattern id="${id}" patternUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><image width="${w}" height="${h}" preserveAspectRatio="none" href="data:image/png;base64,${btoa(binary)}"/></pattern></defs>`
    return {ref,def}
  } finally { fill.delete(); paint.delete(); surface.dispose() }
}
