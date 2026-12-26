import { closeWidths, divideWidths, joinWidths, openWidths, widthAxis } from "./width_profile"
import { newId } from "./document"
import { reverse, type Anchor, type Contour, type Shape } from "./geometry"
import { edgeKnots, Handle } from "./knots"

function endpoint(path: Contour, n: Anchor) {
  return !path.closed && (path.nodes[0] === n || path.nodes.at(-1) === n)
}

export function connect(shapes: Shape[], selected: Set<Anchor>, merge: boolean, zoom?: number) {
  if (selected.size !== 2) return false
  const [a, b] = selected
  if (merge && zoom!==undefined && a.p.distance(b.p) * zoom > 6) return false
  const paths = shapes.flatMap(s => s.paths)
  const first = paths.find(p => p.nodes.includes(a))
  const second = paths.find(p => p.nodes.includes(b))
  if (!first || !second) return false
  const ends = endpoint(first, a) && endpoint(second, b)
  const list = first.nodes
  const destination = shapes.find(s=>s.paths.includes(first))!
  if (first !== second) {
    if (!ends || (first.widths?.length ?? 0)+(second.widths?.length ?? 0)>1024) return false
    const source = shapes.find(s=>s.paths.includes(second))!
    if (list[0] === a) reverse(first,destination)
    if (second.nodes[0] !== b) reverse(second,source)
    if (source!==destination) {
      const widthIds=new Set(destination.paths.flatMap(path=>path.widths?.map(p=>p.id) ?? []))
      for (const point of second.widths ?? []) if (widthIds.has(point.id)) point.id=newId()
      const ids = new Set(destination.paths.flatMap(p=>p.nodes.map(n=>n.id)))
      const moved = new Map<string,string>()
      for (const node of second.nodes) if (node.id) {
        const old = node.id
        if (ids.has(old)) node.id = newId()
        moved.set(old,node.id)
      }
      for (const track of source.tracks ?? []) {
        const [kind,id,...rest] = track.path
        if (kind==="node" && moved.has(id)) {
          destination.tracks ??= []
          destination.tracks = [...destination.tracks,{...track,path:[kind,moved.get(id)!,...rest]}]
        }
      }
    }
    a.right = b.left = undefined
    a.free = b.free = true
    joinWidths(first,second,merge ? 0 : a.p.distance(b.p),newId)
    list.push(...second.nodes)
    for (const shape of shapes) shape.paths = shape.paths.filter(p => p !== second)
  } else {
    if (!merge) {
      if (!ends || list.length<2) return false
      first.closed=true
      closeWidths(first)
      return true
    }
    if (first.closed && list.length <= 2) return false
    const gap = Math.abs(list.indexOf(a) - list.indexOf(b))
    if (gap !== 1 && gap !== list.length - 1) return false
    if (gap !== 1 && ends) {first.closed=true;closeWidths(first)}
  }
  if (merge) {
    const index = list.indexOf(a)
    const side=list[index+1]===b || first.closed && index===list.length-1 && list[0]===b ? "right" : "left"
    a[side]=b[side]
    if (destination.tracks && a.id && b.id) {
      const kept=a.id
      destination.tracks=destination.tracks.flatMap(track=>{
        const [kind,id,field,...rest]=track.path
        if (kind!=="node") return [track]
        if (id===kept && field===side) return []
        if (id!==b.id) return [track]
        return field===side ? [{...track,path:[kind,kept,field,...rest]}] : []
      })
    }
    list.splice(list.indexOf(b), 1)
    a.free = !(a.left && a.right && a.left.normalize().dot(a.right.normalize()) < -0.995)
    selected.delete(b)
  }
  return true
}

export function breakEdge(shape: Shape, selected: Set<Anchor>) {
  if (selected.size < 2) return false
  const matches = []
  for (const path of shape.paths) {
    for (const [i, a] of path.nodes.entries()) {
      const b = path.nodes[i+1] ?? (path.closed ? path.nodes[0] : undefined)
      if (!b) continue
      const points = edgeKnots(a,b)
      if (points.length === selected.size && points.every(n => selected.has(n))) matches.push({ a, b, path, i })
    }
  }
  if (matches.length !== 1) return false
  const { a, b, path, i } = matches[0]
  if (path.closed && path.widths) {
    const total=widthAxis(path)?.length
    const prefix=widthAxis({nodes:path.nodes.slice(0,i+2),closed:false})?.length ?? 0
    openWidths(path,total && i+1<path.nodes.length ? Math.min(1,prefix/total) : 0,newId)
  }
  const removed={nodes:[{...a},{...b}],closed:false}
  a.right = b.left = undefined
  a.free = b.free = true
  const tail = path.nodes.splice(i+1)
  if (path.closed) {
    path.nodes.unshift(...tail)
    path.closed = false
    if (path.widths) divideWidths(path.widths,[path,removed],newId)
  } else {
    const next={nodes:tail,closed:false}
    if (path.widths) divideWidths(path.widths,[path,removed,next],newId)
    shape.paths.push(next)
  }
  selected.clear()
  selected.add(a).add(b)
  return true
}

export function removePoints(path: Contour, targets: Set<Anchor>) {
  const list = path.nodes
  for (const target of targets) {
    const n = target instanceof Handle ? target.owner : target
    const index = list.indexOf(n)
    if (index < 0) continue
    const prev = list[index-1] ?? (path.closed ? list.at(-1) : undefined)
    const next = list[index+1] ?? (path.closed ? list[0] : undefined)
    if (target instanceof Handle) {
      if (!n[target.side]) continue
      n[target.side] = undefined
      n.free = true
      if (target.side === "left" && prev) { prev.right = undefined; prev.free = true }
      if (target.side === "right" && next) { next.left = undefined; next.free = true }
      continue
    }
    // Invert the de Casteljau split using the ratio of the two tangent lengths.
    if (prev?.right && next?.left && n.left?.length() && n.right?.length() && prev !== next) {
      const ratio = n.right.length() / n.left.length()
      prev.right = prev.right.multiply(1 + ratio)
      next.left = next.left.multiply(1 + 1 / ratio)
    } else {
      if (prev?.right) { prev.right = undefined; prev.free = true }
      if (next?.left) { next.left = undefined; next.free = true }
    }
    list.splice(index, 1)
    if (list.length < 2) path.closed = false
  }
}
