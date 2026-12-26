import type { Point } from "@agasyanc/palka/geometry"
import { Stroke, type StrokeOptions } from "@agasyanc/palka/appearance"
import type { Canvas, CanvasKit, Paint, Path } from "canvaskit-wasm"
import { profilePadding, widthRings } from "./width_profile"
import { pathData, type Shape } from "./geometry"
import { gradientFrame } from "./gradients"

export type Position = "center" | "inside" | "outside"
export type StrokeEdit = Parameters<Stroke["with"]>[0] & { position?: Position }

// Palka freezes Stroke in its constructor. Keep alignment in a private slot
// and preserve it when Appearance.update replaces the immutable stroke.
export class EditorStroke extends Stroke {
  readonly #position: Position
  constructor(options: StrokeOptions, position: Position = "center") {
    super(options)
    if (!["center","inside","outside"].includes(position)) throw new Error("Invalid stroke position")
    if (this.dash.length && !this.dash.some(n => n > 0)) throw new Error("Empty dash cycle")
    this.#position = position
  }
  get position() { return this.#position }
  override with({position = this.position, ...patch}: StrokeEdit): EditorStroke {
    const next = super.with(patch)
    return next === this && position === this.position ? this : new EditorStroke(next,position)
  }
}

export function closedShape(shape: Shape) {
  return shape.paths.length > 0 && shape.paths.every(p => p.closed && p.nodes.length > 1)
}

export function positionOf(layer: Stroke, shape: Shape): Position {
  return layer instanceof EditorStroke && closedShape(shape) ? layer.position : "center"
}

export function strokeSettings(layer: Stroke) {
  const {width,cap,join,miterLimit,dash,dashOffset} = layer
  return {width,cap,join,miterLimit,dash,dashOffset,
    position:layer instanceof EditorStroke ? layer.position : "center"}
}

function skiaStyle(kit:CanvasKit, layer:Stroke, position:Position) {
  return {
    cap: {round:kit.StrokeCap.Round, butt:kit.StrokeCap.Butt, square:kit.StrokeCap.Square}[layer.cap],
    join: {round:kit.StrokeJoin.Round, bevel:kit.StrokeJoin.Bevel, miter:kit.StrokeJoin.Miter}[layer.join],
    width: layer.width * (position === "center" ? 1 : 2),
    miter_limit: layer.miterLimit
  }
}

// A clipped double-width dash cuts round caps in half. Trace the boundary
// of the expanded or inset silhouette and dash that path at the true width.
function dashAxis(kit:CanvasKit,path:Path,layer:Stroke,position:Position) {
  if (!layer.dash.length || position === "center") return
  const rim = path.makeStroked(skiaStyle(kit,layer,"center"))
  if (!rim) return
  const axis = kit.Path.MakeFromOp(path,rim,position === "inside" ? kit.PathOp.Difference : kit.PathOp.Union)
  rim.delete()
  if (!axis || axis.isEmpty()) {
    axis?.delete()
    return
  }
  return axis
}

function hasProfile(shape:Shape) {
  return shape.paths.some(p=>p.widths?.length)
}

export function profileOutline(kit:CanvasKit,shape:Shape,layer:Stroke) {
  if (!hasProfile(shape)) return
  const position=positionOf(layer,shape)
  const mask=position==="center" ? null : kit.Path.MakeFromSVGString(pathData(shape))
  if (shape.evenOdd) mask?.setFillType(kit.FillType.EvenOdd)
  // Place the complete cap on the painted side before clipping. Clipping
  // a centered dot alone would leave a semicircle on the contour.
  const keepLeft=mask && layer.dash.length ? (p:Point,normal:Point)=>{
    const test=p.add(normal.multiply(Math.max(.001,layer.width*.001)))
    return mask.contains(test.x,test.y)===(position==="inside")
  } : undefined
  const builder=new kit.PathBuilder()
  try {
    for (const path of shape.paths) {
      const rings=widthRings(path,layer.width*(position==="center" ? 1 : 2),layer.cap,layer.join,layer.miterLimit,
        layer.dash,layer.dashOffset,keepLeft)
      if (rings) {
        for (const points of rings) {
          builder.moveTo(points[0].x,points[0].y)
          for (let i=1;i<points.length;i++) builder.lineTo(points[i].x,points[i].y)
          builder.close()
        }
      } else {
        const axis=kit.Path.MakeFromSVGString(pathData({paths:[path]}))
        if (!axis) continue
        try {
          const outline=axis.makeStroked(skiaStyle(kit,layer,position))
          if (outline) {
            try {builder.addPath(outline)} finally {outline.delete()}
          }
        } finally {axis.delete()}
      }
    }
    const outline=builder.detach()
    if (!mask) return outline
    try {
      return kit.Path.MakeFromOp(outline,mask,position==="inside" ? kit.PathOp.Intersect : kit.PathOp.Difference)
    } finally {outline.delete()}
  } finally {builder.delete();mask?.delete()}
}

export function drawStroke(kit: CanvasKit, ctx: Canvas, paint: Paint, path: Path, shape: Shape, layer: Stroke, cached?:Path) {
  const outline=cached ?? profileOutline(kit,shape,layer)
  if (outline) {
    paint.setStyle(kit.PaintStyle.Fill)
    try {ctx.drawPath(outline,paint)} finally {if (!cached) outline.delete()}
    return
  }
  if (shape.paths.length === 1 && shape.paths[0].nodes.length === 1) {
    const {x,y} = shape.paths[0].nodes[0].p
    paint.setStyle(kit.PaintStyle.Fill)
    if (layer.cap === "square") ctx.drawRect(kit.XYWHRect(x-layer.width/2,y-layer.width/2,layer.width,layer.width),paint)
    else if (layer.cap === "round") ctx.drawCircle(x,y,layer.width/2,paint)
    return
  }
  const position = positionOf(layer,shape)
  const style = skiaStyle(kit,layer,position)
  paint.setStyle(kit.PaintStyle.Stroke)
  const axis = dashAxis(kit,path,layer,position)
  paint.setStrokeWidth(axis ? layer.width : style.width)
  paint.setStrokeCap(style.cap)
  paint.setStrokeJoin(style.join)
  paint.setStrokeMiter(style.miter_limit)
  const dash = layer.dash
  const effect = dash.length ? kit.PathEffect.MakeDash(dash.length%2 ? [...dash,...dash] : [...dash],layer.dashOffset) : null
  if (effect) paint.setPathEffect(effect)
  if (position !== "center") {
    ctx.save()
    ctx.clipPath(path,position === "inside" ? kit.ClipOp.Intersect : kit.ClipOp.Difference,true)
  }
  ctx.drawPath(axis ?? path,paint)
  axis?.delete()
  if (position !== "center") ctx.restore()
  if (effect) { paint.setPathEffect(null); effect.delete() }
  paint.setStrokeCap(kit.StrokeCap.Round)
  paint.setStrokeJoin(kit.StrokeJoin.Round)
}

// Include acute miters in the SVG viewBox without padding every edge by the miter limit.
export function strokePadding(kit:CanvasKit, layer:Stroke, shape:Shape, d:string) {
  if (hasProfile(shape)) {
    let extra=0
    for (const path of shape.paths) extra=Math.max(extra,profilePadding(path,layer.width))
    return extra*(positionOf(layer,shape)==="center" ? 1 : 2)*Math.max(layer.cap==="square" ? Math.SQRT2 : 1,layer.join==="miter" ? layer.miterLimit : 1)
  }
  const position = positionOf(layer,shape)
  if (position === "inside") return 0
  const style = skiaStyle(kit,layer,position)
  const pad = style.width/2 * (layer.cap === "square" ? Math.SQRT2 : 1)
  if (layer.join !== "miter") return pad
  const path = kit.Path.MakeFromSVGString(d)
  const outline = path?.makeStroked(style)
  path?.delete()
  if (!outline) return Math.max(pad,style.width*layer.miterLimit/2)
  const [l,t,r,b] = outline.computeTightBounds()
  outline.delete()
  const frame = gradientFrame(shape)
  return Math.max(pad,frame.x-l,frame.y-t,r-frame.x-frame.w,b-frame.y-frame.h)
}

let serial = 0
export function svgStroke(kit:CanvasKit, layer: Stroke, shape: Shape, d:string, rgb:string, pad:number) {
  const position = positionOf(layer,shape)
  const outline=profileOutline(kit,shape,layer)
  if (outline) {
    try {
      const fillRule=outline.getFillType()===kit.FillType.EvenOdd ? "evenodd" : "nonzero"
      return {attrs:`fill="${rgb}"`,def:"",geometry:outline.toSVGString(),fillRule}
    }
    finally {outline.delete()}
  }
  let geometry = d
  if (position !== "center" && layer.dash.length) {
    const source = kit.Path.MakeFromSVGString(d)
    if (source) {
      if (shape.evenOdd) source.setFillType(kit.FillType.EvenOdd)
      const axis = dashAxis(kit,source,layer,position)
      if (axis) { geometry = axis.toSVGString(); axis.delete() }
      source.delete()
    }
  }
  const width = layer.width*(position === "center" || geometry !== d ? 1 : 2)
  let attrs = `fill="none" stroke="${rgb}" stroke-width="${width}" stroke-linejoin="${layer.join}" stroke-linecap="${layer.cap}" stroke-miterlimit="${layer.miterLimit}"`
  if (layer.dash.length) attrs += ` stroke-dasharray="${layer.dash.join(" ")}" stroke-dashoffset="${layer.dashOffset}"`
  if (position === "center") return {attrs,def:"",geometry}
  const rule = shape.evenOdd ? "evenodd" : "nonzero"
  const id = "magenta-stroke-" + ++serial
  if (position === "inside") return {
    geometry,attrs:attrs+` clip-path="url(#${id})"`,
    def:`<defs><clipPath id="${id}"><path clip-rule="${rule}" d="${d}"/></clipPath></defs>`
  }
  const frame = gradientFrame(shape)
  const area = `x="${frame.x-pad}" y="${frame.y-pad}" width="${frame.w+2*pad}" height="${frame.h+2*pad}"`
  return {
    geometry,attrs:attrs+` mask="url(#${id})"`,
    def:`<defs><mask id="${id}" maskUnits="userSpaceOnUse" ${area}><rect ${area} fill="white"/><path fill-rule="${rule}" fill="black" d="${d}"/></mask></defs>`
  }
}

// Skia's short dash API supports just one on/off pair. Walk longer cycles
// by distance, keeping the cubic pieces as curves.
function dashedPath(kit:CanvasKit,path:Path,layer:Stroke) {
  const pattern=layer.dash.length%2 ? [...layer.dash,...layer.dash] : layer.dash
  if (pattern.length===2) return path.makeDashed(pattern[0],pattern[1],layer.dashOffset)
  const cycle=pattern.reduce((a,b)=>a+b,0)
  const iter=new kit.ContourMeasureIter(path,false,2)
  const builder=new kit.PathBuilder()
  let steps=0
  try {
    for (let contour=iter.next();contour;contour=iter.next()) {
      try {
        const length=contour.length()
        let position=-((layer.dashOffset%cycle+cycle)%cycle),i=0
        while (position<length) {
          if (++steps>100000) throw new Error("Too many dash segments")
          const end=position+pattern[i%pattern.length]
          if (!(i%2) && end>0) {
            const piece=contour.getSegment(Math.max(0,position),Math.min(length,end),true)
            if (piece) {builder.addPath(piece);piece.delete()}
          }
          position=end
          i++
        }
      } finally {contour.delete()}
    }
    return builder.detach()
  } finally {builder.delete();iter.delete()}
}

export function strokeOutline(kit:CanvasKit,path:Path,shape:Shape,layer:Stroke) {
  const profile=profileOutline(kit,shape,layer)
  if (profile) return profile
  const side=positionOf(layer,shape)
  const axis=dashAxis(kit,path,layer,side)
  let dashed:Path|null=null
  try {
    if (layer.dash.length) {
      dashed=dashedPath(kit,axis ?? path,layer)
      if (!dashed) return
    }
    const outline=(dashed ?? axis ?? path).makeStroked(skiaStyle(kit,layer,axis ? "center" : side))
    if (!outline || side==="center") return outline
    try {
      return kit.Path.MakeFromOp(outline,path,side==="inside" ? kit.PathOp.Intersect : kit.PathOp.Difference)
    } finally {outline.delete()}
  } finally {dashed?.delete();axis?.delete()}
}
