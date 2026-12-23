import { Point, type Rectangle } from "@agasyanc/palka/geometry"
import { extent, subtree, type Item } from "./frames"
import type { Anchor } from "./geometry"
import { spacing, type Measure } from "./spacing"
import { Handle, shapeKnots } from "./knots"
import { bounds, references, type Modifiers } from "./selection"

export type Guides = { measures?:Measure[], x?: number, y?: number, line?: { origin: Point, unit: Point } }

// Build a single resolver from the geometry at pointer-down. Frame children
// travel with the frame but contribute neither sources nor stationary targets.
export function movementSnap(items:Item[],roots:Iterable<Item>,selected:Set<Anchor>,view:Rectangle,
  project:(item:Item,p:Point)=>Point = (_,p)=>p,partial?:Point[],candidates?:Item[]) {
  const moving = new Set(roots)
  const included = subtree(items,moving)
  // Keep partially selected contours outside the viewport for axis constraints.
  const visible=candidates && new Set(candidates)
  const stationary = items.filter(item=>!included.has(item) && (!visible || visible.has(item) ||
    selected.size && item.type==="vector" && shapeKnots(item).some(n=>selected.has(n))))
  const vectors = stationary.filter(item=>item.type==="vector")
  const resolver = references(vectors,selected,view,{project})
  const sources = partial?.slice() ?? [...selected].map(n=>n.p)
  function magnets(item:Item) {
    const points = extent(item).map(p=>project(item,p))
    if (item.type==="vector") return points
    const mids = points.map((p,i)=>p.add(points[(i+1)%4]).multiply(.5))
    return [...points,...mids,project(item,item.center)]
  }
  if (!partial) for (const item of moving) for (const p of magnets(item)) sources.push(p)
  const neighbors:Rectangle[] = []
  const parents = new Set([...moving].map(item=>item.parentId))
  let whole = !partial
  const boxes = new Map<Item,Rectangle>()
  for (const item of stationary) {
    if (item.type==="vector") {
      const knots=shapeKnots(item)
      if (knots.some(n=>selected.has(n))) {
        if (!knots.every(n=>selected.has(n))) whole=false
        parents.add(item.parentId)
        continue
      }
    }
    const points=magnets(item)
    if (item.type!=="vector") for (const p of points) if (view.contains(p)) resolver.addPoint(p)
    if (!points.length) continue
    const box=bounds(points)
    if (box.right>view.left && box.left<view.right && box.bottom>view.top && box.top<view.bottom)
      boxes.set(item,box)
  }
  const box=sources.length>1 ? bounds(sources) : undefined
  if (box) sources.push(box.center)
  for (const [item,rect] of boxes) if (parents.has(item.parentId)) neighbors.push(rect)
  const gaps=whole && box && parents.size===1 && neighbors.length>=2 ? spacing(box,neighbors) : undefined
  const handlesOnly = !moving.size && [...selected].every(n=>n instanceof Handle)

  function snap(delta:Point,keys:Modifiers,zoom:number):{delta:Point,guides:Guides} {
    if (keys.ctrlKey || keys.metaKey || delta.is_zero) return {delta,guides:{}}
    const result = resolver.snapDelta(sources,delta,6/zoom)
    const guides:Guides = {x:result.x?.target.x,y:result.y?.target.y,line:result.line}
    const target=result.delta.copy()
    const matches:Measure[]=[]
    if (gaps && !result.line) for (const axis of ["x","y"] as const) {
      const match=gaps.match(axis,delta,6/zoom)
      if (!match || (result[axis] && Math.abs(match.offset)>Math.abs(target[axis]-delta[axis])+1e-8)) continue
      target[axis]=delta[axis]+match.offset
      delete guides[axis]
      matches.push(match.measure)
    }
    function finish(next:Point) {
      for (const {axis} of matches) {
        if (Math.abs(next[axis]-target[axis])>1e-8) continue
        const match=gaps!.match(axis,next,1e-7)
        if (match) (guides.measures??=[]).push(match.measure)
      }
      return {delta:next,guides}
    }
    if (!keys.shiftKey || handlesOnly) return finish(target)

    // Shift fixes the direction. Snap along that line, keeping both axes
    // coupled on diagonals and suppressing guides we did not actually use.
    const unit = delta.normalize()
    let amount = Infinity
    if ((result.x || target.x!==delta.x) && Math.abs(unit.x)>1e-8) amount = (target.x-delta.x)/unit.x
    if ((result.y || target.y!==delta.y) && Math.abs(unit.y)>1e-8) {
      const along = (target.y-delta.y)/unit.y
      if (Math.abs(along)<Math.abs(amount)) amount=along
    }
    const constrained = Math.abs(amount)<=Math.SQRT2*6/zoom ? delta.add(unit.multiply(amount)) : delta
    const next = new Point(Math.abs(unit.x)<1e-8 ? 0 : constrained.x, Math.abs(unit.y)<1e-8 ? 0 : constrained.y)
    if (Math.abs(next.x-target.x)>1e-8) delete guides.x
    if (Math.abs(next.y-target.y)>1e-8) delete guides.y
    if (result.line && next.distance(result.delta)>1e-8) delete guides.line
    return finish(next)
  }
  return {included,snap,handlesOnly,resolver,gaps}
}
