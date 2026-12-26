import { arcSegments, ArcLengthTable, cubicTangent, splitCubic } from "@agasyanc/palka/bezier"
import { Point } from "@agasyanc/palka/geometry"
import type { Anchor, Contour, Shape } from "./geometry"
import { edgeKnots, knots, owner } from "./knots"
import type { Drag } from "./selection"

type Arc = { vertex: Anchor, radius: number, tension: number }
const cross = (a: Point, b: Point) => a.x*b.y - a.y*b.x
const angle = (u: Point, v: Point) => Math.acos(Math.max(-1, Math.min(1, u.dot(v)))) / 2
const controlLength = (radius: number, half: number) => 4 * radius * Math.tan((Math.PI - 2*half) / 4) / 3

// Intersect the two tangent rays to recover a circular corner, including
// corners imported from SVG. Reject asymmetric cubics and open ends.
function arc(path: Contour, i: number, selected: Set<Anchor>): Arc | undefined {
  const list = path.nodes, count = list.length
  if (!path.closed && (i === 0 || i + 2 >= count)) return
  const a = list[i], b = list[(i+1)%count]
  if (!a.right || !b.left || !edgeKnots(a,b).every(n => selected.has(n))) return
  const u = a.right.normalize(), v = b.left.normalize()
  const determinant = cross(u,v)
  if (Math.abs(determinant) < 0.02) return
  const chord = b.p.subtract(a.p)
  const d = cross(chord,v) / determinant, e = cross(chord,u) / determinant
  if (Math.min(d,e) <= 0 || Math.abs(d-e) > 1 + 0.03*d) return
  if (Math.abs(a.right.length()-b.left.length()) > 1 + 0.03*a.right.length()) return
  const before = a.left ?? list[(i+count-1)%count].p.subtract(a.p)
  const after = b.right ?? list[(i+2)%count].p.subtract(b.p)
  if (before.normalize().dot(u) > -0.98 || after.normalize().dot(v) > -0.98) return
  const half = angle(u,v), radius = (d+e)/2 * Math.tan(half)
  const tension = (a.right.length()+b.left.length()) / (2 * controlLength(radius, half))
  return { vertex: { p: a.p.add(u.multiply(d)) }, radius, tension }
}

function edge(a: Anchor, b: Anchor) {
  if (!a.right && !b.left) return
  return new ArcLengthTable({ p0: a.p, p1: a.right ? a.p.add(a.right) : a.p,
    p2: b.left ? b.p.add(b.left) : b.p, p3: b.p })
}

// Trim both ends of a cubic in its original parameter space. Keeping this
// separate from the inserted arc prevents neighbouring trims from drifting.
function trimEdges(path: Contour, list: Anchor[], cuts: Map<Anchor, number>, replacements: Map<Anchor, Anchor[]>) {
  for (const [i,a] of list.entries()) {
    const b = list[i+1] ?? (path.closed ? list[0] : undefined)
    if (!b || !(cuts.has(a) || cuts.has(b))) continue
    const table = edge(a,b)
    if (!table) continue
    const start = table.parameterAt(cuts.get(a) ?? 0)
    const end = table.parameterAt(table.length - (cuts.get(b) ?? 0))
    const [left] = splitCubic(table.curve, end)
    const [, middle] = splitCubic(left, end > 0 ? Math.min(start/end, 1) : 0)
    if (!replacements.has(a)) replacements.set(a, [{ ...a }])
    if (!replacements.has(b)) replacements.set(b, [{ ...b }])
    const from = replacements.get(a)!.at(-1)!, to = replacements.get(b)![0]
    from.p = middle.p0
    from.right = middle.p1.subtract(middle.p0)
    to.p = middle.p3
    to.left = middle.p2.subtract(middle.p3)
  }
}

export function corners(shapes: Shape[], selected: Set<Anchor>, zoom: number, recover=true, minScreenRadius=0) {
  const handles = []
  if (zoom < 1) return []
  for (const shape of shapes) for (const path of shape.paths) {
    if (path.nodes.length < 3) continue
    const arcs = new Map<Anchor, Arc>()
    const folded = new Set<Anchor>()
    if (recover && path.nodes.some(n=>n.right) && !path.nodes.some(n=>n.radius || n.smoothing)) for (const [i,n] of path.nodes.entries()) {
      const match = arc(path, i, selected)
      if (!match) continue
      arcs.set(n, match)
      folded.add(path.nodes[(i+1)%path.nodes.length])
    }
    const list = !arcs.size ? path.nodes : path.nodes.flatMap(n => {
      const match = arcs.get(n)
      return match ? [match.vertex] : folded.has(n) ? [] : [n]
    })
    const existing = new Map([...arcs.values()].map(item => [item.vertex, item]))
    const wanted = (node: Anchor) => existing.has(node) || selected.has(node)
    for (const [i, node] of list.entries()) {
      if (!wanted(node) || !(node.free ?? (!node.left && !node.right))) continue
      const prev = list[i-1] ?? (path.closed ? list.at(-1) : null)
      const next = list[i+1] ?? (path.closed ? list[0] : null)
      if (!prev || !next) continue
      const a = prev.p.subtract(node.p), b = next.p.subtract(node.p)
      const incoming = edge(prev,node), outgoing = edge(node,next)
      const u = incoming ? cubicTangent(incoming.curve, 1)?.multiply(-1) : a.normalize()
      const v = outgoing ? cubicTangent(outgoing.curve, 0) : b.normalize()
      if (!u || !v || u.is_zero || v.is_zero) continue
      const half = angle(u,v)
      if (half < 0.01 || half > Math.PI / 2 - 0.01) continue
      const axis = u.add(v).normalize()
      const old = existing.get(node)
      const radius=old?.radius ?? node.radius
      const space=Math.min(incoming?.length ?? a.length(),outgoing?.length ?? b.length())
      const gripLimit=space/Math.cos(half)/(1+(node.smoothing ?? 0))
      const shown=Math.min(radius ? radius/Math.sin(half) : 20/zoom,gripLimit)
      const center=node.p.add(axis.multiply(Math.max(shown,8/zoom)))
      const limit = Math.min((incoming?.length ?? a.length()) / (wanted(prev) ? 2 : 1), (outgoing?.length ?? b.length()) / (wanted(next) ? 2 : 1)) * Math.tan(half)
      if (!old && !node.radius && limit*zoom<minScreenRadius) continue
      handles.push({ path, list, node, axis, center, half, u, v, limit, old, prev, next, incoming, outgoing })
    }
  }
  return handles
}

export function roundDrag(handles: ReturnType<typeof corners>, start: Point, selected: Set<Anchor>, zoom: number): Drag | undefined {
  const hit = handles.filter(h => h.center.distance(start)*zoom <= 6)
    .sort((a,b) => a.center.distance(start)-b.center.distance(start))[0]
  if (!hit) return
  const original = new Set(selected)
  const paths = new Map(handles.map(h => [h.path, { initial: h.path.nodes, list: h.list }]))
  const commonLimit = Math.min(...handles.map(h => h.limit))
  const shared = handles.some(h => h !== hit && h.center.distance(hit.center)*zoom < 3)
  const base = hit.old?.radius ?? 20 / zoom * Math.sin(hit.half)
  let radius = base, tension = hit.old?.tension ?? 1, tensionStart: number | undefined, initial = tension
  return (point, keys) => {
    const delta = point.subtract(start)
    const distance = delta.dot(hit.axis)
    selected.clear()
    original.forEach(n => selected.add(n))
    if (delta.length()*zoom <= 3) {
      for (const [path, { initial }] of paths) path.nodes = initial
      return
    }
    if (keys.altKey) {
      if (tensionStart === undefined) { tensionStart = distance; initial = tension }
      tension = Math.min(2.5, Math.max(0, initial + (tensionStart - distance) / 200))
      if (keys.shiftKey) tension = Math.round(tension * 20) / 20
    } else {
      tensionStart = undefined
      radius = Math.max(0, base + (shared ? -delta.length() : distance)*Math.sin(hit.half))
      if (keys.shiftKey) radius = Math.round(radius / 10) * 10
    }
    const replacements = new Map<Anchor, Anchor[]>()
    const cuts = new Map<Anchor, number>()
    for (const { node, half, u, v, limit } of handles) {
      const r = Math.min(radius, keys.ctrlKey || keys.metaKey ? limit : commonLimit)
      const d = r / Math.tan(half)
      if (d > 1e-6) cuts.set(node,d)
      replacements.set(node, d < 1e-6 ? [node] : [
        { p: node.p.add(u.multiply(d)), free: !tension },
        { p: node.p.add(v.multiply(d)), free: !tension }
      ])
    }
    for (const [path, { list }] of paths) trimEdges(path, list, cuts, replacements)
    for (const { node, u, v } of handles) {
      const pair = replacements.get(node)!
      if (pair.length !== 2 || !tension) continue
      const [a,b] = pair
      const before = a.left?.length() ? a.left.normalize() : u
      const after = b.right?.length() ? b.right.normalize() : v
      const half = angle(before,after)
      const length = tension * controlLength(cuts.get(node)! * Math.tan(half),half)
      a.right = before.multiply(-length)
      b.left = after.multiply(-length)
    }
    for (const [path, { list, initial }] of paths) {
      const result: Anchor[] = []
      const changed = new Set<Anchor>()
      for (const n of list) {
        const pair = replacements.get(n)
        if (!pair || !cuts.has(n)) { result.push(pair?.[0] ?? n); if (pair && (original.has(n) || !initial.includes(n))) changed.add(pair[0]); continue }
        for (const item of pair) {
          const last = result.at(-1)
          if (last && changed.has(last) && item.p.distance(last.p) < 1e-6) last.right = item.right
          else { result.push(item); changed.add(item) }
        }
      }
      if (path.closed && result.length > 1 && changed.has(result[0]) && changed.has(result.at(-1)!) &&
          result[0].p.distance(result.at(-1)!.p) < 1e-6) result[0].left = result.pop()!.left
      for (const n of knots({ nodes: initial, closed: path.closed })) selected.delete(n)
      path.nodes = result
      for (const n of knots(path)) if (original.has(n) || changed.has(owner(n))) selected.add(n)
    }
  }
}

type Corner=ReturnType<typeof corners>[number]
export type CornerField="radius"|"smoothing"

export function setCorner(n:Anchor,key:CornerField,value:number) {
  const x=Math.min(key==="radius" ? 1e6 : 1,Math.max(0,value))
  if (x) n[key]=x
  else delete n[key]
}

// A straight edge transitions into the circular part with zero initial
// curvature. The two transition handles meet on the arc tangent.
function smoothArc(h:Corner,d:number,s:number) {
  const {node,u,v,half,axis}=h
  const r=d*Math.tan(half)/(1+s)
  const center=node.p.add(axis.multiply(r/Math.sin(half)))
  const turn=Math.PI-2*half
  const sign=-Math.sign(cross(u,v))
  const offset=turn*s/2
  const radial=node.p.add(u.multiply(r/Math.tan(half))).subtract(center)
  const start=Math.atan2(radial.y,radial.x)+sign*offset
  const sweep=sign*turn*(1-s)
  const segments=arcSegments(center,r,start,sweep)
  const first:Anchor={p:segments[0]?.p0 ?? center.add(axis.multiply(-r))}
  const result=[first]
  for (const seg of segments) {
    result.at(-1)!.right=seg.p1.subtract(seg.p0)
    result.push({p:seg.p3,left:seg.p2.subtract(seg.p3)})
  }
  if (s>0) {
    function transition(dir:Point,anchor:Anchor,side:"left"|"right") {
      const p=node.p.add(dir.multiply(d))
      const q=node.p.add(dir.multiply(r/Math.tan(half)-r*Math.tan(offset/2)))
      anchor[side]=q.subtract(anchor.p)
      return {p,[side==="left"?"right":"left"]:q.subtract(p).multiply(2/3)}
    }
    result.unshift(transition(u,first,"left"))
    result.push(transition(v,result.at(-1)!,"right"))
  }
  return result
}

// Resolve radii against both neighbours without changing the saved values.
// The rendering path is transient. Selection and animation keep original IDs.
export function roundedPath(path:Contour):Contour {
  if (!path.nodes.some(n=>n.radius)) return path
  const handles=corners([{paths:[path]}],new Set(path.nodes.filter(n=>n.radius)),1,false)
  const wanted=new Map(handles.map(h=>[h.node,h.node.radius!*(1+(h.node.smoothing ?? 0))/Math.tan(h.half)]))
  const cuts=new Map<Anchor,number>(), replacements=new Map<Anchor,Anchor[]>()
  for (const h of handles) {
    const {node,prev,next,incoming,outgoing,u,v}=h
    const amount=wanted.get(node)!
    const d=amount*Math.min(1,
      (incoming?.length ?? node.p.distance(prev.p))/(amount+(wanted.get(prev) ?? 0)),
      (outgoing?.length ?? node.p.distance(next.p))/(amount+(wanted.get(next) ?? 0)))
    if (d<1e-6) continue
    cuts.set(node,d)
    replacements.set(node,[{p:node.p.add(u.multiply(d))},{p:node.p.add(v.multiply(d))}])
  }
  trimEdges(path,path.nodes,cuts,replacements)
  for (const h of handles) {
    const d=cuts.get(h.node)
    if (!d) continue
    const s=h.node.smoothing ?? 0
    if (!h.incoming && !h.outgoing) {
      replacements.set(h.node,smoothArc(h,d,s))
      continue
    }
    const [a,b]=replacements.get(h.node)!
    const u=a.left?.length() ? a.left.normalize() : h.u
    const v=b.right?.length() ? b.right.normalize() : h.v
    const half=angle(u,v)
    const length=Math.min(d,controlLength(d*Math.tan(half),half)*(1+s*.25))
    a.right=u.multiply(-length)
    b.left=v.multiply(-length)
  }
  return {...path,nodes:path.nodes.flatMap(n=>replacements.get(n) ?? [n])}
}

export function liveRoundDrag(handles:Corner[],start:Point,selected:Set<Anchor>,zoom:number):Drag|undefined {
  const hit=handles.filter(h=>h.center.distance(start)*zoom<=6)
    .sort((a,b)=>a.center.distance(start)-b.center.distance(start))[0]
  if (!hit) return
  if (hit.old) return roundDrag(handles.filter(h=>h.old),start,selected,zoom)
  const live=handles.filter(h=>!h.old)
  const initial=live.map(({node})=>({node,radius:node.radius ?? 0,smoothing:node.smoothing ?? 0}))
  const base=hit.center.distance(hit.node.p)*Math.sin(hit.half)
  const smoothing=hit.node.smoothing ?? 0
  const shared=live.some(h=>h!==hit && h.center.distance(hit.center)*zoom<3)
  return (point,keys)=>{
    const delta=point.subtract(start)
    const distance=shared ? -delta.length() : delta.dot(hit.axis)
    for (const item of initial) {
      const {node}=item
      setCorner(node,"radius",item.radius)
      setCorner(node,"smoothing",item.smoothing)
      if (delta.length()*zoom<=3 || (keys.ctrlKey || keys.metaKey) && node!==hit.node) continue
      if (keys.altKey) {
        const value=smoothing+distance*zoom/100
        setCorner(node,"smoothing",keys.shiftKey ? Math.round(value*20)/20 : value)
      } else {
        const value=base+distance*Math.sin(hit.half)
        setCorner(node,"radius",keys.shiftKey ? Math.round(value/10)*10 : value)
      }
    }
  }
}
