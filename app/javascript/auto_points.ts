import { Matrix, Point, snapDirection } from "@agasyanc/palka/geometry"
import type { Canvas, CanvasKit, Paint } from "canvaskit-wasm"
import type { VectorObject } from "./document"
import { nodes, type Anchor } from "./geometry"
import { curvePull, type Segment } from "./curves"
import { Handle, edgeKnots, handle, markerAt, owner, shapeKnots, translation } from "./knots"
import type { Modifiers } from "./selection"

export type RecordedChange = { path: string[], initial: number | boolean | string, value: number | boolean | string }
const part = (point: Anchor) => point instanceof Handle ? point.side : "p"
const address = (point: Anchor) => ["node", owner(point).id!, part(point)]
const identity = (point: Anchor) => JSON.stringify(address(point))

// Distances stay in screen space, including for nonuniformly scaled or nested art.
export function pointHit(shape: VectorObject, matrix: Matrix, p: Point, zoom: number) {
  if (!matrix.isInvertible) return
  return markerAt(shapeKnots(shape).filter(n=>owner(n).id),p,6/zoom,point=>matrix.transformPoint(point))
}

export function selectedPoints(shape:VectorObject,selected:Set<string>) {
  return shapeKnots(shape).filter(n=>selected.has(identity(n))).map(n=>n.p)
}

export function drawPoints(kit:CanvasKit, ctx:Canvas, paint:Paint, shape:VectorObject, matrix:Matrix,
  zoom:number, selected:Set<string>) {
  const anchors = nodes(shape).filter(n=>n.id)
  const pink = kit.Color(237,0,124)
  paint.setStrokeWidth(1/zoom)
  function marker(point: Anchor, center: Point, round: boolean) {
    const radius = (point instanceof Handle ? 3.5 : 4)/zoom
    for (const fill of [true,false]) {
      paint.setStyle(fill ? kit.PaintStyle.Fill : kit.PaintStyle.Stroke)
      paint.setColor(fill && !selected.has(identity(point)) ? kit.WHITE : pink)
      if (round) ctx.drawCircle(center.x,center.y,radius,paint)
      else ctx.drawRect(kit.XYWHRect(center.x-radius,center.y-radius,radius*2,radius*2),paint)
    }
  }
  for (const node of anchors) {
    const a = matrix.transformPoint(node.p)
    for (const side of ["left","right"] as const) {
      if (!node[side] || node[side].is_zero) continue
      const control = handle(node,side)
      const b = matrix.transformPoint(control.p)
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setColor(pink)
      ctx.drawLine(a.x,a.y,b.x,b.y,paint)
      marker(control,b,true)
    }
  }
  for (const node of anchors) marker(node,matrix.transformPoint(node.p),!node.free && !!(node.left || node.right))
}

export function pointGesture(source:VectorObject, matrix:Matrix, target:Anchor | Segment, start:Point,
  selected:Set<string>, keys:Modifiers, zoom:number) {
  const edge = "curve" in target ? target : undefined
  const hit = "curve" in target ? target.a : target
  const ids = (edge ? edgeKnots(edge.a,edge.b) : [hit]).map(identity)
  const included = ids.every(id=>selected.has(id))
  const group = new Set(included || keys.shiftKey ? selected : [])
  ids.forEach(id=>group.add(id))
  // Only mutate copies. Some sampled nodes are shared with the base document.
  const shape = {...source, paths:source.paths.map(path=>({...path,nodes:path.nodes.map(n=>({...n}))}))}
  const picked = shapeKnots(shape).filter(n=>group.has(identity(n)))
  const slide = translation(picked,[shape])
  function segmentDrag(segment:Segment) {
    const path = shape.paths[source.paths.indexOf(segment.path)]
    const a = path.nodes[segment.i], b = path.nodes[(segment.i+1)%path.nodes.length]
    if (segment.curved && (!keys.shiftKey || !included)) {
      const curve = curvePull([shape],new Set(picked),{...segment,path,a,b})
      if (curve) return (delta:Point, shift:boolean) => curve.apply(
        shift && curve.count === 1 ? snapDirection(delta,Math.PI/4) : delta,shift)
    }
    if (!segment.curved && keys.altKey) {
      a.right = b.p.subtract(a.p).multiply(1/3)
      b.left = a.right.multiply(-1)
      a.free = b.free = true
      return () => {}
    }
  }
  const originals = new Map([...new Set(picked.map(owner))].map(n=>[n,{...n}]))
  const segment = edge && segmentDrag(edge)
  const inverse = matrix.inverted()
  const origin = inverse.transformPoint(start)
  const handlesOnly = picked.every(p=>p instanceof Handle)
  const pull = !edge && keys.altKey && picked.length===1 && !(hit instanceof Handle) &&
    (!hit.left || hit.left.is_zero) && (!hit.right || hit.right.is_zero)
  let moved = false

  function move(cursor:Point, modifiers:Modifiers, align:(delta:Point,keys:Modifiers)=>Point) {
    if (!moved && cursor.distance(start)*zoom <= 3) return
    moved = true
    const raw = inverse.transformPoint(cursor).subtract(origin)
    const delta = modifiers.shiftKey && !handlesOnly ? snapDirection(raw,Math.PI/4) : raw
    if (raw.is_zero) {
      for (const [node,base] of originals) {
        node.p = base.p
        node.left = base.left
        node.right = base.right
        node.free = base.free
      }
    } else if (segment) {
      segment(raw,modifiers.shiftKey)
    } else if (pull) {
      picked[0].left = delta.multiply(-1)
      picked[0].right = delta
      picked[0].free = false
    } else slide(align(delta,modifiers),modifiers.altKey,modifiers.shiftKey)
  }
  function changes() {
    const result:RecordedChange[] = []
    for (const [node,base] of originals) {
      for (const name of ["p","left","right"] as const) for (const axis of ["x","y"] as const) {
        const initial = base[name]?.[axis] ?? 0
        const value = node[name]?.[axis] ?? 0
        if (Math.abs(value-initial) > 1e-9) result.push({path:["node",node.id!,name,axis],initial,value})
      }
      if (!!base.free !== !!node.free) result.push({path:["node",node.id!,"free"],initial:!!base.free,value:!!node.free})
    }
    const prefix = JSON.stringify(address(hit))
    const primary = result.find(c=>JSON.stringify(c.path.slice(0,3))===prefix)
    return {result, path:primary?.path ?? result[0]?.path ?? [...address(hit),"x"]}
  }
  function finish() {
    if (!moved && keys.shiftKey && included) ids.forEach(id=>group.delete(id))
    else if (!moved && !keys.shiftKey) return new Set(ids)
    return group
  }
  const sources = picked.map(n=>matrix.transformPoint(n.p))
  return {shape,group,move,changes,finish,sources}
}
