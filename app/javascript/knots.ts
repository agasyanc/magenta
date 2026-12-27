import { Point } from "@agasyanc/palka/geometry"
import { translateHandle } from "@agasyanc/palka/path"
import type { Anchor, Contour, Shape } from "./geometry"

export type Side = "left" | "right"

// Handles have stable selection identities and expose absolute coordinates.
// The document only stores the anchor-relative offset.
export class Handle implements Anchor {
  constructor(readonly owner: Anchor, readonly side: Side) {}
  get p() { return this.owner.p.add(this.owner[this.side] ?? Point.zero()) }
  set p(value: Point) { this.owner[this.side] = value.subtract(this.owner.p) }
}

const cache = new WeakMap<Anchor, Partial<Record<Side, Handle>>>()
export function handle(n: Anchor, side: Side) {
  let pair = cache.get(n)
  if (!pair) { pair = {}; cache.set(n, pair) }
  return pair[side] ??= new Handle(n, side)
}

export function owner(n: Anchor) { return n instanceof Handle ? n.owner : n }

export function edgeKnots(a: Anchor, b: Anchor): Anchor[] {
  const result = [a]
  if (a.right) result.push(handle(a, "right"))
  if (b.left) result.push(handle(b, "left"))
  result.push(b)
  return result
}

export function knots(path: Contour) {
  const result: Anchor[] = []
  for (const n of path.nodes) {
    if (n.left) result.push(handle(n, "left"))
    result.push(n)
    if (n.right) result.push(handle(n, "right"))
  }
  return result
}
export function shapeKnots(shape:Shape) {
  return shape.paths.length===1 ? knots(shape.paths[0]) : shape.paths.flatMap(knots)
}

export function hasSelection(shape:Shape,selected:Set<Anchor>) {
  if (!selected.size) return false
  for (const path of shape.paths) for (const n of path.nodes) {
    if (selected.has(n)) return true
    if (!n.left && !n.right) continue
    const pair=cache.get(n)
    if (n.left && pair?.left && selected.has(pair.left) || n.right && pair?.right && selected.has(pair.right)) return true
  }
  return false
}
export function markerAt(items: Anchor[], p: Point, tolerance: number, project?: (p:Point)=>Point) {
  // Thin glyphs often have several anchors inside one hit area. Prefer
  // the closest point, with anchors and then paint order breaking ties.
  let best: Anchor | undefined
  let nearest = Infinity
  for (const n of items) {
    const point = project ? project(n.p) : n.p
    const dx = point.x - p.x, dy = point.y - p.y
    if (Math.max(Math.abs(dx),Math.abs(dy)) > tolerance) continue
    const distance = dx*dx + dy*dy
    if (distance > nearest || (distance === nearest && n instanceof Handle && !(best instanceof Handle))) continue
    best = n
    nearest = distance
  }
  return best
}

// Same traversal and tie order as shapeKnots + markerAt. Keep the hit
// test independent of display density and materialize only the winning handle.
export function shapeMarkerAt(shapes:Shape[],p:Point,tolerance:number) {
  let nearest=tolerance*tolerance,node:Anchor|undefined,side:Side|undefined
  function consider(n:Anchor,x:number,y:number,part?:Side) {
    const dx=x-p.x,dy=y-p.y
    const distance=dx*dx+dy*dy
    if (distance<nearest || distance===nearest && (!node || side && !part)) {
      nearest=distance
      node=n
      side=part
    }
  }
  for (const shape of shapes) for (const path of shape.paths) for (const n of path.nodes) {
    const {x,y}=n.p
    if (n.left) consider(n,x+n.left.x,y+n.left.y,"left")
    consider(n,x,y)
    if (n.right) consider(n,x+n.right.x,y+n.right.y,"right")
  }
  return node && side ? handle(node,side) : node
}

// Resolve from a snapshot on every sample so changing Alt or Shift is reversible.
export function translation(items: Anchor[], shapes: Shape[] = []) {
  const single = items.length === 1
  let neighbour: Point | undefined
  if (single) {
    const n = owner(items[0])
    if (!n.free && (!!n.left !== !!n.right)) {
      for (const shape of shapes) for (const path of shape.paths) {
        const i = path.nodes.indexOf(n)
        if (i < 0) continue
        const adjacent = path.nodes[i + (n.left ? 1 : -1)] ??
          (path.closed ? (n.left ? path.nodes[0] : path.nodes.at(-1)) : undefined)
        if (adjacent && !(n.left ? adjacent.left : adjacent.right)) neighbour = adjacent.p
      }
    }
  }
  const picked = new Set(items)
  const records = [...new Set(items.map(owner))].map(n => ({
    n, p: n.p, left: n.left, right: n.right, free: n.free,
    anchor: picked.has(n), l: !!n.left && picked.has(handle(n, "left")), r: !!n.right && picked.has(handle(n, "right"))
  }))
  return (delta: Point, detach = false, restrict = false) => {
    for (const { n, p, left, right, free, anchor, l, r } of records) {
      n.free = free
      if (anchor) {
        n.p = p.add(delta)
        if (left) n.left = detach && !l ? left.subtract(delta) : left
        if (right) n.right = detach && !r ? right.subtract(delta) : right
        if (neighbour && !detach && !delta.is_zero && !neighbour.equals(n.p)) {
          const direction = n.p.subtract(neighbour).normalize()
          if (left) n.left = direction.multiply(left.length())
          if (right) n.right = direction.multiply(right.length())
        }
        if (detach && (left || right)) n.free = true
      } else if (l && r) {
        n.left = left!.add(delta)
        n.right = right!.add(delta)
      } else {
        const partner = l ? right : left
        const short = partner && partner.length() < 1
        const mode = !single || free || detach ? "free" : short ? "mirrored" : "aligned"
        const result = translateHandle({ incoming: left ?? null, outgoing: right ?? null, mode },
          l ? "incoming" : "outgoing", delta, { mode, angleStep: restrict ? Math.PI / 4 : undefined })
        n.left = delta.is_zero ? left : result.incoming ?? undefined
        n.right = delta.is_zero ? right : result.outgoing ?? undefined
        if (neighbour) {
          const side = l ? "left" : "right"
          const target = p.add(n[side]!)
          n.p = detach || delta.is_zero || neighbour.equals(target) ? p :
            neighbour.add(target.subtract(neighbour).normalize().multiply(p.distance(neighbour)))
          n[side] = target.subtract(n.p)
        }
        if (detach) n.free = true
      }
    }
  }
}

export function affine(items: Anchor[], rigid = false) {
  const selected = new Set(items)
  const initial = [...new Set(items.map(owner))].map(n => ({
    n, p: n.p, left: n.left, right: n.right,
    anchor: selected.has(n), l: !!n.left && selected.has(handle(n, "left")), r: !!n.right && selected.has(handle(n, "right"))
  }))
  return (origin: Point, vector: (v: Point) => Point) => {
    const project = (p: Point) => origin.add(vector(p.subtract(origin)))
    for (const { n, p, left, right, anchor, l, r } of initial) {
      if (anchor) n.p = project(p)
      if (left && (l || (rigid && anchor))) n.left = project(p.add(left)).subtract(n.p)
      if (right && (r || (rigid && anchor))) n.right = project(p.add(right)).subtract(n.p)
    }
  }
}

export function selectedParts<T extends Shape>(shapes: T[], selected: Set<Anchor>) {
  const result: T[] = []
  const owners = new Set([...selected].map(owner))
  for (const shape of shapes) {
    const paths = []
    for (const path of shape.paths) {
      const gap = path.nodes.findIndex(n => !owners.has(n))
      if (gap < 0) { paths.push(path); continue }
      // Start after a gap so a run crossing the closing edge stays contiguous.
      const list = path.closed ? path.nodes.slice(gap+1).concat(path.nodes.slice(0,gap+1)) : path.nodes
      let run: Anchor[] = []
      for (const node of list) {
        if (!owners.has(node)) { run = []; continue }
        if (!run.length) paths.push({ nodes: run, closed: false })
        run.push(node)
      }
    }
    if (paths.length) result.push({ ...shape, paths, fill: shape.fill && paths.some(path => path.closed) })
  }
  return result
}
