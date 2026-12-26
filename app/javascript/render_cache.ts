import { pathEffect } from "./vector_effects"
import { Stroke } from "@agasyanc/palka/appearance"
import { Point, Rectangle, SpatialIndex } from "@agasyanc/palka/geometry"
import type { CanvasKit, Path } from "canvaskit-wasm"
import type { VectorObject } from "./document"
import { pathData } from "./geometry"
import { extent, type Item } from "./frames"
import { bounds } from "./selection"
import { appearance } from "./appearance"

// Shared by hit testing and rendering. The source path is mutable during a
// gesture, so only a committed document version permits a constant-time hit.
export function pathCache(kit:CanvasKit) {
  const paths = new Map<string,{geometry:VectorObject["paths"],version?:object,d:string,evenOdd:boolean,path:Path}>()
  function get(shape:VectorObject, version?:object) {
    const old = paths.get(shape.id)
    if (version && old?.version===version && old.geometry===shape.paths && old.evenOdd===!!shape.evenOdd) return old.path
    const d = pathData(shape), evenOdd = !!shape.evenOdd
    if (old && old.d===d && old.evenOdd===evenOdd) {
      old.version=version
      old.geometry=shape.paths
      return old.path
    }
    const path = kit.Path.MakeFromSVGString(d)
    if (old) { old.path.delete(); paths.delete(shape.id) }
    if (!path) return
    if (evenOdd) path.setFillType(kit.FillType.EvenOdd)
    paths.set(shape.id,{geometry:shape.paths,version,d,evenOdd,path})
    return path
  }
  function retain(items:Item[]) {
    if (!paths.size) return
    const live=new Set(items.filter(item=>item.type==="vector" || item.type==="group" && (item.operation || pathEffect(item.vectorEffect))).map(item=>item.id))
    for (const [id,entry] of paths) if (!live.has(id)) {
      entry.path.delete()
      paths.delete(id)
    }
  }
  return {get,retain}
}

export function around(p:Point,r:number) {
  return new Rectangle(p.x-r,p.y-r,2*r,2*r)
}

// Include Bézier control points: the control hull bounds the entire curve.
// Frames must always participate in ancestor clipping and label hits.
export function sceneIndex(items:Item[]) {
  const entries = items.map((item,order)=>{
    const points=extent(item)
    const box=points.length ? bounds(points) : Rectangle.ZERO
    let padding=0
    if (item.type==="vector") for (const layer of appearance(item).items) {
      if (layer instanceof Stroke) padding=Math.max(padding,layer.width*Math.max(2,layer.miterLimit))
      if (layer.kind==="effect") padding=Infinity
    }
    return {item,order,box,padding}
  })
  const index=new SpatialIndex(entries,e=>e.box)
  const containers=entries.filter(e=>e.item.type==="frame")
  const uncullable=entries.filter(e=>!Number.isFinite(e.padding) || e.item.type==="text" || e.item.type==="frame")
  const paint=new SpatialIndex(entries.filter(e=>Number.isFinite(e.padding)),e=>e.box.expanded(e.padding))
  return {
    query(area:Rectangle) {
      const hits=index.query(area)
      if (!containers.length) return hits.map(e=>e.item)
      return [...hits.filter(e=>e.item.type!=="frame"),...containers].sort((a,b)=>a.order-b.order).map(e=>e.item)
    },
    visible(area:Rectangle) {
      return new Set([...paint.query(area),...uncullable].map(e=>e.item))
    }
  }
}
