import { Effect } from "./effects"
import { textBounds } from "./copy_image"
import type { textLayout } from "./text"
import { profilePadding } from "./width_profile"
import { pathEffect } from "./vector_effects"
import { Stroke } from "@agasyanc/palka/appearance"
import { Point, Rectangle, SpatialIndex } from "@agasyanc/palka/geometry"
import type { CanvasKit, Path } from "canvaskit-wasm"
import type { VectorObject } from "./document"
import { roundedPath } from "./corners"
import { pathData } from "./geometry"
import { extent, type Item } from "./frames"
import { bounds } from "./selection"
import { appearance } from "./appearance"

// Keep dense geometry in Skia's native precision. Avoid building and
// parsing an SVG string on every intermediate point or tangent drag.
function commands(kit:CanvasKit,shape:VectorObject) {
  const paths=shape.paths.map(roundedPath)
  const data=new Float32Array(paths.reduce((size,path)=>size+4+7*path.nodes.length,0))
  let i=0
  for (const {nodes,closed} of paths) {
    if (!nodes.length) continue
    data[i++]=kit.MOVE_VERB
    data[i++]=nodes[0].p.x
    data[i++]=nodes[0].p.y
    for (let j=1;j<nodes.length+Number(closed);j++) {
      const a=nodes[j-1],b=nodes[j%nodes.length]
      if (a.right || b.left) {
        data[i++]=kit.CUBIC_VERB
        data[i++]=a.p.x+(a.right?.x ?? 0)
        data[i++]=a.p.y+(a.right?.y ?? 0)
        data[i++]=b.p.x+(b.left?.x ?? 0)
        data[i++]=b.p.y+(b.left?.y ?? 0)
      } else data[i++]=kit.LINE_VERB
      data[i++]=b.p.x
      data[i++]=b.p.y
    }
    if (closed) data[i++]=kit.CLOSE_VERB
  }
  return data.subarray(0,i)
}

function sameGeometry(a:string|Float32Array,b:string|Float32Array) {
  if (typeof a==="string" || typeof b==="string") return a===b
  if (a.length!==b.length) return false
  for (let i=0;i<a.length;i++) if (a[i]!==b[i]) return false
  return true
}

// Shared by hit testing and rendering. The source path is mutable during a
// gesture, so only a committed document version permits a constant-time hit.
export function pathCache(kit:CanvasKit,native=false) {
  type Profiles={stack:ReturnType<typeof appearance>,widths:number[],outlines:Map<Stroke,Path>}
  type Entry={geometry:VectorObject["paths"],version?:object,d:string|Float32Array,evenOdd:boolean,path:Path,profiles?:Profiles}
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
    const d=native || shape.paths.some(path=>path.nodes.length>=256) ? commands(kit,shape) : pathData(shape)
    const evenOdd=!!shape.evenOdd
    if (old && sameGeometry(old.d,d) && old.evenOdd===evenOdd) {
      if (old.profiles && !matches(shape,old.profiles)) clearProfiles(old)
      old.version=version
      old.geometry=shape.paths
      return old.path
    }
    const path=typeof d==="string" ? kit.Path.MakeFromSVGString(d) : kit.Path.MakeFromCmds(d)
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
  let tiles:SpatialIndex<Entry>|undefined
  // Freeze paint extents before interactive tools mutate the source objects.
  let boxes:Rectangle[]|undefined
  function paintBounds(typography?:ReturnType<typeof textLayout>|null) {
    return boxes ??= entries.map(e=>{
      if (e.item.type==="text" && typography) return controlBounds(textBounds(e.item,typography))
      if (Number.isFinite(e.padding)) return e.box.expanded(e.padding)
      let stroke=0,fx=0
      if (e.item.type==="vector") for (const layer of appearance(e.item).items) {
        if (layer instanceof Stroke) stroke=Math.max(stroke,layer.width*(layer.join==="miter" ? Math.max(2,layer.miterLimit) : 2))
        if (layer instanceof Effect && layer.visible)
          fx+=Math.ceil(2*layer.blur)+Math.max(Math.abs(layer.x),Math.abs(layer.y))
      }
      return e.box.expanded(Math.max(stroke,e.profile)+fx)
    })
  }
  const dependent=items.some(i=>i.type==="group" && (i.maskId || i.operation || i.vectorEffect || i.instanceOf))
  const parents=items.map(i=>i.parentId)
  let first=true
  // Frames must always participate in ancestor clipping and label hits.
  const containers=entries.filter(e=>e.item.type==="frame")
  const uncullable=entries.filter(e=>!Number.isFinite(e.padding) || e.item.type==="text" || e.item.type==="frame")
  return {
    paintBounds,
    damage(ids:Set<string>) {
      if (dependent || !boxes) return
      // Scene order places parents before their descendants. Include
      // children outside the container when a clip or visibility changes.
      const affected=new Set(ids)
      const result:Rectangle[]=[]
      for (const {item,order} of entries) {
        const parent=parents[order]
        if (parent && affected.has(parent)) affected.add(item.id)
        if (affected.has(item.id)) result.push(boxes[order])
      }
      return result
    },
    query(area:Rectangle) {
      index ??= new SpatialIndex(entries,e=>e.profile ? e.box.expanded(e.profile) : e.box)
      const hits=index.query(area)
      if (!containers.length) return hits.map(e=>e.item)
      return [...hits.filter(e=>e.item.type!=="frame"),...containers].sort((a,b)=>a.order-b.order).map(e=>e.item)
    },
    // Tile queries use finite paint bounds. Keep containers in the
    // traversal for clips and children extending beyond their frames.
    tile(area:Rectangle,typography?:ReturnType<typeof textLayout>|null) {
      const boxes=paintBounds(typography)
      tiles ??= new SpatialIndex(entries,e=>boxes[e.order])
      return new Set([...tiles.query(area),...containers].map(e=>e.item))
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
