import { profilePadding } from "./width_profile"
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
  type Profiles={stack:ReturnType<typeof appearance>,widths:number[],outlines:Map<Stroke,Path>}
  type Entry={geometry:VectorObject["paths"],version?:object,d:string,evenOdd:boolean,path:Path,profiles?:Profiles}
  function matches(shape:VectorObject,profiles:Profiles) {
    if (appearance(shape)!==profiles.stack) return false
    const values=profiles.widths
    let i=0
    for (const path of shape.paths) {
      if ((path.widths?.length ?? 0)!==values[i++]) return false
      if (path.widths) for (const p of path.widths)
        if (p.at!==values[i++] || p.left!==values[i++] || p.right!==values[i++]) return false
    }
    return i===values.length
  }
  const paths = new Map<string,Entry>()
  function clearProfiles(entry:Entry) {
    if (!entry.profiles) return
    for (const outline of entry.profiles.outlines.values()) outline.delete()
    entry.profiles=undefined
  }
  // The cache owns the Skia paths. Call get before borrowing an outline.
  // A drag can change widths without changing the SVG centerline.
  function profile(shape:VectorObject,layer:Stroke,build:typeof import("./strokes").profileOutline) {
    const entry=paths.get(shape.id)
    if (!entry || entry.geometry!==shape.paths) return
    const saved=entry.profiles?.outlines.get(layer)
    if (saved) return saved
    const outline=build(kit,shape,layer)
    if (!outline) return
    if (!entry.profiles) {
      const widths:number[]=[]
      for (const path of shape.paths) {
        widths.push(path.widths?.length ?? 0)
        if (path.widths) for (const p of path.widths) widths.push(p.at,p.left,p.right)
      }
      entry.profiles={stack:appearance(shape),widths,outlines:new Map()}
    }
    entry.profiles.outlines.set(layer,outline)
    return outline
  }
  function get(shape:VectorObject, version?:object) {
    const old = paths.get(shape.id)
    if (version && old?.version===version && old.geometry===shape.paths && old.evenOdd===!!shape.evenOdd) return old.path
    const d = pathData(shape), evenOdd = !!shape.evenOdd
    if (old && old.d===d && old.evenOdd===evenOdd) {
      if (old.profiles && !matches(shape,old.profiles)) clearProfiles(old)
      old.version=version
      old.geometry=shape.paths
      return old.path
    }
    const path = kit.Path.MakeFromSVGString(d)
    if (old) { clearProfiles(old); old.path.delete(); paths.delete(shape.id) }
    if (!path) return
    if (evenOdd) path.setFillType(kit.FillType.EvenOdd)
    paths.set(shape.id,{geometry:shape.paths,version,d,evenOdd,path})
    return path
  }
  function retain(items:Item[]) {
    if (!paths.size) return
    const live=new Set(items.filter(item=>item.type==="vector" || item.type==="group" && (item.operation || pathEffect(item.vectorEffect))).map(item=>item.id))
    for (const [id,entry] of paths) if (!live.has(id)) {
      clearProfiles(entry)
      entry.path.delete()
      paths.delete(id)
    }
  }
  return {get,retain,profile}
}

// Axis-aligned rectangles can be painted without encoding and parsing an
// SVG path on every pointer event. Other contours keep the general renderer.
export function plainRect(shape:VectorObject) {
  if (!shape.fill || shape.appearance || shape.paths.length!==1) return
  const path=shape.paths[0]
  if (!path.closed || path.nodes.length!==4 || path.nodes.some(n=>n.left || n.right || n.radius)) return
  const [a,b,c,d]=path.nodes
  if (!(a.p.x===b.p.x && b.p.y===c.p.y && c.p.x===d.p.x && d.p.y===a.p.y ||
        a.p.y===b.p.y && b.p.x===c.p.x && c.p.y===d.p.y && d.p.x===a.p.x)) return
  if (a.p.x===c.p.x || a.p.y===c.p.y) return
  return [Math.min(a.p.x,c.p.x),Math.min(a.p.y,c.p.y),Math.max(a.p.x,c.p.x),Math.max(a.p.y,c.p.y)]
}

export function around(p:Point,r:number) {
  return new Rectangle(p.x-r,p.y-r,2*r,2*r)
}

// Include the full Bézier control hull without allocating a Handle and an
// absolute Point for every tangent in the document.
function controlBounds(item:Item) {
  if (item.type!=="vector") return bounds(extent(item))
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
  function include(x:number,y:number) {
    l=Math.min(l,x); t=Math.min(t,y)
    r=Math.max(r,x); b=Math.max(b,y)
  }
  for (const path of item.paths) for (const {p,left,right} of path.nodes) {
    include(p.x,p.y)
    if (left) include(p.x+left.x,p.y+left.y)
    if (right) include(p.x+right.x,p.y+right.y)
  }
  return l===Infinity ? Rectangle.ZERO : new Rectangle(l,t,r-l,b-t)
}

export function sceneIndex(items:Item[]) {
  const entries = items.map((item,order)=>{
    const box=controlBounds(item)
    let padding=0,profile=0
    if (item.type==="vector") for (const layer of appearance(item).items) {
      if (layer instanceof Stroke) {
        for (const path of item.paths) if (path.widths) profile=Math.max(profile,profilePadding(path,layer.width)*2*Math.max(Math.SQRT2,layer.join==="miter" ? layer.miterLimit : 1))
        padding=Math.max(padding,profile,layer.width*Math.max(2,layer.miterLimit))
      }
      if (layer.kind==="effect") padding=Infinity
    }
    return {item,order,box,padding,profile}
  })
  type Entry=typeof entries[number]
  // A commit invalidates both trees. The first draw only needs a linear
  // visibility pass. Build each index when subsequent queries need it.
  let index:SpatialIndex<Entry>|undefined,paint:SpatialIndex<Entry>|undefined
  let first=true
  // Frames must always participate in ancestor clipping and label hits.
  const containers=entries.filter(e=>e.item.type==="frame")
  const uncullable=entries.filter(e=>!Number.isFinite(e.padding) || e.item.type==="text" || e.item.type==="frame")
  return {
    query(area:Rectangle) {
      index ??= new SpatialIndex(entries,e=>e.profile ? e.box.expanded(e.profile) : e.box)
      const hits=index.query(area)
      if (!containers.length) return hits.map(e=>e.item)
      return [...hits.filter(e=>e.item.type!=="frame"),...containers].sort((a,b)=>a.order-b.order).map(e=>e.item)
    },
    visible(area:Rectangle) {
      if (first) {
        first=false
        const hits=new Set(uncullable.map(e=>e.item))
        for (const {box,item,padding} of entries) {
          if (box.left-padding<=area.right && box.right+padding>=area.left &&
              box.top-padding<=area.bottom && box.bottom+padding>=area.top) hits.add(item)
        }
        return hits
      }
      paint ??= new SpatialIndex(entries.filter(e=>Number.isFinite(e.padding)),e=>e.box.expanded(e.padding))
      return new Set([...paint.query(area),...uncullable].map(e=>e.item))
    }
  }
}
