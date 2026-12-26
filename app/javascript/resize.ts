import { Matrix, Point, scaleFromDrag, type Rectangle, type SnapResolver } from "@agasyanc/palka/geometry"
import type { Spacing, Measure } from "./spacing"
import type { Guides } from "./movement"
import type { Modifiers } from "./selection"

export type ResizeSnap = {
  gaps?: Spacing
  resolver: SnapResolver
  zoom: number
  show: (guides: Guides) => void
  axes?: Matrix
}

// Resolve the actual grip in canvas coordinates. A side or a proportional
// corner has just one degree of freedom, even under a transformed parent.
function correction(snap: ResizeSnap, origin: Point, base: Point, span: Point, direction: Point | undefined, centered: boolean) {
  const { resolver, zoom, axes = new Matrix() } = snap
  const fixed = axes.transformPoint(origin)
  const grip = axes.transformPoint(origin.add(span))
  const tolerance = 6 / zoom
  const ray = direction && axes.transformPoint(origin.add(direction)).subtract(fixed)
  if (ray && ray.length() < 1e-9) return
  const unit = ray?.normalize()
  const guides: Guides = {}
  let adjustment = Point.zero()
  let best = Infinity
  let lineMatch:{line:NonNullable<Guides["line"]>,offset:Point}|undefined
  const initial = axes.transformPoint(origin.add(base))
  const measures:Partial<Record<"x"|"y",Measure>> = {}
  for (const sign of centered ? [1,-1] : [1]) {
    const point = sign === 1 ? grip : fixed.multiply(2).subtract(grip)
    const result = resolver.snapPoint(point,tolerance)
    if (result.line) {
      // A side or proportional resize can reach an oblique grid line
      // only at the intersection with its permitted direction.
      const {unit:line}=result.line
      const normal=new Point(-line.y,line.x)
      const ray=unit ?? normal
      const divisor=normal.x*ray.x+normal.y*ray.y
      if (Math.abs(divisor)>1e-8) {
        const offset=ray.multiply(sign*(normal.x*result.delta.x+normal.y*result.delta.y)/divisor)
        if (offset.length()<=tolerance && (!lineMatch || offset.length()<lineMatch.offset.length()))
          lineMatch={line:result.line,offset}
      }
    }
    for (const axis of ["x","y"] as const) {
      const match = result[axis]
      // Only a grip that starts on a world-space bound drives that edge.
      const box = snap.gaps?.box
      const low = axis==="x" ? box?.left : box?.top
      const high = axis==="x" ? box?.right : box?.bottom
      const edge = low!==undefined && Math.abs(initial[axis]-low)<1e-7 ? -1 :
        high!==undefined && Math.abs(initial[axis]-high)<1e-7 ? 1 : 0
      const gap = sign===1 && edge && Math.abs(initial[axis]-fixed[axis])>1e-7 ?
        snap.gaps?.match(axis,grip.subtract(initial),tolerance,edge,centered) : undefined
      const spacing = gap && (!match || Math.abs(gap.offset)<=Math.abs(result.delta[axis])) ? gap : undefined
      if (!match && !spacing) continue
      const distance = spacing ? spacing.offset : result.delta[axis] * sign
      if (unit) {
        if (Math.abs(unit[axis]) < 1e-8) continue
        const along = distance / unit[axis]
        if (Math.abs(along) > tolerance || Math.abs(along) >= best) continue
        best = Math.abs(along)
        adjustment = unit.multiply(along)
        delete measures.x
        delete measures.y
        delete guides.x
        delete guides.y
      } else {
        if ((measures[axis] || guides[axis] !== undefined) && Math.abs(distance) >= Math.abs(adjustment[axis])) continue
        adjustment = axis === "x" ? new Point(distance,adjustment.y) : new Point(adjustment.x,distance)
      }
      measures[axis] = spacing?.measure
      guides[axis] = spacing ? undefined : match?.target[axis]
    }
  }
  if (measures.x || measures.y) guides.measures = Object.values(measures).filter((m):m is Measure=>!!m)
  const matched=guides.measures || guides.x!==undefined || guides.y!==undefined
  if (lineMatch && (!matched || lineMatch.offset.length()<adjustment.length())) {
    snap.show({line:lineMatch.line})
    return axes.inverted().transformPoint(grip.add(lineMatch.offset)).subtract(origin)
  }
  if (!matched) return
  snap.show(guides)
  return axes.inverted().transformPoint(grip.add(adjustment)).subtract(origin)
}

export function resizeScale(bounds: Rectangle, pivot: Point, delta: Point, keys: Modifiers, tolerance: number, snap?: ResizeSnap) {
  const options = {bounds,pivot,delta,centered:keys.altKey,uniform:keys.shiftKey}
  snap?.show({})
  if (keys.ctrlKey || keys.metaKey) return scaleFromDrag(options)
  if (snap && !delta.is_zero) {
    const {origin,factor} = scaleFromDrag(options)
    const base = bounds.position_at_magnet(pivot.multiply(-1)).subtract(origin)
    const span = base.multiply(factor)
    const direction = keys.shiftKey ? span : base.x && base.y ? undefined : base
    const next = correction(snap,origin,base,span,direction,keys.altKey)
    if (next) {
      if (keys.shiftKey) {
        const ratio = Math.abs(span.x) > Math.abs(span.y) ? next.x/span.x : next.y/span.y
        return {origin,factor:factor.multiply(ratio)}
      }
      return {origin,factor:new Point(base.x ? next.x/base.x : factor.x,base.y ? next.y/base.y : factor.y)}
    }
  }
  return scaleFromDrag({...options,tolerance})
}

// Text box edges change layout dimensions instead of scaling glyphs.
export function textResizeDelta(width:number,height:number,sx:number,sy:number,delta:Point,keys:Modifiers,snap?:ResizeSnap) {
  const multiplier = keys.altKey ? 2 : 1
  const raw = new Point(sx ? delta.x : 0,sy ? delta.y : 0)
  snap?.show({})
  if (!snap || keys.ctrlKey || keys.metaKey || raw.is_zero) return raw.multiply(multiplier)
  const half = new Point(sx*width/2,sy*height/2)
  const origin = keys.altKey ? Point.zero() : half.multiply(-1)
  const base = half.subtract(origin)
  const next = correction(snap,origin,base,base.add(raw),sx && sy ? undefined : base,keys.altKey)
  const result = (next?.subtract(base) ?? raw).multiply(multiplier)
  if (width+sx*result.x < 1 || height+sy*result.y < 1) {
    snap.show({})
    return raw.multiply(multiplier)
  }
  return result
}
