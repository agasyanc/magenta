import { Effect } from "./effects"
import { textBounds } from "./copy_image"
import type { textLayout } from "./text"
import { profilePadding } from "./width_profile"
import { pathEffect } from "./vector_effects"
import { Stroke } from "@agasyanc/palka/appearance"
import { Point, Rectangle, SpatialIndex } from "@agasyanc/palka/geometry"
import type { Canvas, CanvasKit, Paint, Path } from "canvaskit-wasm"
import type { VectorObject } from "./document"
import { roundedPath } from "./corners"
import { pathData } from "./geometry"
import { childrenOf, extent, type Item } from "./frames"
import { bounds } from "./selection"
import { appearance } from "./appearance"

// Keep dense geometry in Skia's native precision. Avoid building and
// parsing an SVG string on every intermediate point or tangent drag.
function commands(kit:CanvasKit,shape:VectorObject,dx=0,dy=0) {
  const paths=shape.paths.map(roundedPath)
  const data=new Float32Array(paths.reduce((size,path)=>size+4+7*path.nodes.length,0))
  let i=0
  for (const {nodes,closed} of paths) {
    if (!nodes.length) continue
    data[i++]=kit.MOVE_VERB
    data[i++]=nodes[0].p.x+dx
    data[i++]=nodes[0].p.y+dy
    for (let j=1;j<nodes.length+Number(closed);j++) {
      const a=nodes[j-1],b=nodes[j%nodes.length]
      if (a.right || b.left) {
        data[i++]=kit.CUBIC_VERB
        data[i++]=a.p.x+dx+(a.right?.x ?? 0)
        data[i++]=a.p.y+dy+(a.right?.y ?? 0)
        data[i++]=b.p.x+dx+(b.left?.x ?? 0)
        data[i++]=b.p.y+dy+(b.left?.y ?? 0)
      } else data[i++]=kit.LINE_VERB
      data[i++]=b.p.x+dx
      data[i++]=b.p.y+dy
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
  function get(shape:VectorObject, version?:object,store=paths,useCommands=native) {
    const old = store.get(shape.id)
    if (version && old?.version===version && old.geometry===shape.paths && old.evenOdd===!!shape.evenOdd) return old.path
    const d=store!==paths || useCommands || shape.paths.some(path=>path.nodes.length>=256) ? commands(kit,shape) : pathData(shape)
    const evenOdd=!!shape.evenOdd
    if (old && sameGeometry(old.d,d) && old.evenOdd===evenOdd) {
      if (old.profiles && !matches(shape,old.profiles)) clearProfiles(old)
      old.version=version
      old.geometry=shape.paths
      return old.path
    }
    const path=typeof d==="string" ? kit.Path.MakeFromSVGString(d) : kit.Path.MakeFromCmds(d)
    if (old) { clearProfiles(old); old.path.delete(); store.delete(shape.id) }
    if (!path) return
    if (evenOdd) path.setFillType(kit.FillType.EvenOdd)
    store.set(shape.id,{geometry:shape.paths,version,d,evenOdd,path})
    return path
  }
  // Pending paths have fresh import IDs and are never visible to live
  // drawing or hit tests. Transfer ownership only after the atomic commit.
  function stage(){
    const pending=new Map<string,Entry>()
    const early=new Map<string,Entry>()
    let template:VectorObject|undefined
    let built=0
    return {
      // SVG viewport placement is a translation. Add it before narrowing
      // coordinates to Float32, exactly as with post-placement construction.
      preload(shape:VectorObject,delta:Point,view:Rectangle){
        if(shape.hidden || plainRect(shape)) return
        if(solidContour(shape) && template && template.parentId===shape.parentId && translated(template,shape)) return
        template=solidContour(shape) && shape.parentId ? shape : undefined
        if(!view.intersects(controlBounds(shape))) return
        const d=commands(kit,shape,delta.x,delta.y)
        const path=kit.Path.MakeFromCmds(d)
        if(!path) return
        const evenOdd=!!shape.evenOdd
        if(evenOdd) path.setFillType(kit.FillType.EvenOdd)
        early.set(shape.id,{path,d,geometry:shape.paths,evenOdd})
        return path
      },
      get reused(){return built},
      add(shape:VectorObject){
        const ready=early.get(shape.id)
        if(!ready) return get(shape,undefined,pending)
        early.delete(shape.id)
        pending.set(shape.id,ready)
        built++
        return ready.path
      },
      publish(version?:object){
        for(const [id,entry] of pending){
          if(paths.has(id)) entry.path.delete()
          else {
            entry.version=version
            paths.set(id,entry)
          }
        }
        pending.clear()
      },
      dispose(){
        for(const entry of early.values()) entry.path.delete()
        early.clear()
        for(const entry of pending.values()) entry.path.delete()
        pending.clear()
      }
    }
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
  // A solid fill edit leaves path geometry and object membership intact.
  function recolor(from:object,to:object) {
    for (const entry of paths.values()) if (entry.version===from && !entry.profiles) entry.version=to
  }
  return {get,retain,profile,stage,recolor,
    nativePath:(shape:VectorObject,version:object)=>get(shape,version,paths,true)}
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

function sceneEntry(item:Item,order:number,box=controlBounds(item)){
  let padding=0,profile=0
  if (item.type==="vector" && (!item.fill || item.appearance)) for (const layer of appearance(item).items) {
    if (layer instanceof Stroke) {
      for (const path of item.paths) if (path.widths) profile=Math.max(profile,profilePadding(path,layer.width)*2*Math.max(Math.SQRT2,layer.join==="miter" ? layer.miterLimit : 1))
      padding=Math.max(padding,profile,layer.width*Math.max(2,layer.miterLimit))
    }
    if (layer.kind==="effect") padding=Infinity
  }
  return {item,order,box,padding,profile}
}

type PreparedEntry=ReturnType<typeof sceneEntry>
export async function prepareFrame(items:Item[],view:Rectangle,stage:ReturnType<ReturnType<typeof pathCache>["stage"]>,
    signal:AbortSignal,progress:(done:number)=>void,offset=0,encode?:(end:number)=>void,
    shaders?:ReturnType<typeof import("./import_shaders").importShaders>){
  const masks=shaders && new Set<string>()
  const entries:PreparedEntry[]=[]
  // Yield between bounded batches, sooner when path construction is costly.
  // Never leave a GPU paint or a canvas save/restore across an await.
  const scheduler=(globalThis as {scheduler?:{yield?:()=>Promise<void>,postTask?:(fn:()=>void)=>Promise<void>}}).scheduler
  let slices=0,maxMs=0,staged=0,lastTimer=performance.now()
  let template:VectorObject|undefined
  for(let i=0;i<items.length;){
    const start=performance.now()
    let encoded=i
    const end=Math.min(items.length,i+1024)
    while(i<end){
      const item=items[i]
      if(masks && item.type==="group" && item.maskId) masks.add(item.maskId)
      const rect=item.type==="vector" && plainRect(item)
      const entry=sceneEntry(item,offset+i++,rect ?
        new Rectangle(rect[0],rect[1],rect[2]-rect[0],rect[3]-rect[1]) : undefined)
      entries.push(entry)
      if(item.type==="vector" && !item.hidden && !rect &&
        (!Number.isFinite(entry.padding) || view.intersects(entry.padding ? entry.box.expanded(entry.padding) : entry.box))){
        // Repeated silhouettes can share one seed. A different zoom or a
        // mixed group still builds any missing paths through the live cache.
        if(!template || !solidContour(item) || item.parentId!==template.parentId || !translated(template,item)){
          const path=stage.add(item)
          if(shaders && path) shaders.sample(item,path,masks!.has(item.id))
          staged++
          template=items.length>=512 && item.parentId && solidContour(item) ? item : undefined
        }
      }
      // Split paint-heavy JSON before a single encode dominates a slice.
      const chunk=shaders && item.type==="vector" && item.appearance ? 128 : 256
      if(i-encoded>=chunk){encode?.(i);encoded=i}
      if(i%32===0 && performance.now()-start>=5) break
    }
    if(i>encoded) encode?.(i)
    maxMs=Math.max(maxMs,performance.now()-start)
    slices++
    progress(i)
    // Boosted scheduler continuations can starve timer tasks. Give queued
    // callbacks a regular turn before the synchronous commit and paint.
    if(i===items.length || !scheduler?.yield || performance.now()-lastTimer>=14){
      // Normal-priority tasks let input and timers run without the
      // minimum delay imposed on a chain of nested timeouts.
      if(scheduler?.postTask && i<items.length) await scheduler.postTask(()=>{})
      else await new Promise(resolve=>setTimeout(resolve,0))
      lastTimer=performance.now()
    }else await scheduler.yield()
    signal.throwIfAborted()
  }
  return {entries,slices,maxMs,staged,preloaded:stage.reused}
}

export function sceneIndex(items:Item[],prepared?:PreparedEntry[]) {
  // Commit can reorder siblings or refit group bounds. Only reuse vectors
  // whose identity and paint order survived in an unmodified import.
  const offset=prepared?.[0]?.order ?? 0
  const entries=items.map((item,order)=>{
    const cached=prepared?.[order-offset]
    return cached?.item===item && item.type==="vector" ? cached : sceneEntry(item,order)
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
      if (Number.isFinite(e.padding)) return e.padding ? e.box.expanded(e.padding) : e.box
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
    tile(area:Rectangle,typography?:ReturnType<typeof textLayout>|null,ordered=false) {
      const boxes=paintBounds(typography)
      tiles ??= new SpatialIndex(entries,e=>boxes[e.order])
      const hits=[...tiles.query(area),...containers]
      if (ordered) hits.sort((a,b)=>a.order-b.order)
      return new Set(hits.map(e=>e.item))
    },
    visible(area:Rectangle,scan=false) {
      if (first || scan) {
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

// Validate the whole group before painting so a mixed group can fall back
// without compositing an already drawn prefix twice.
export function paintRectangles(ctx:Canvas,items:Item[],visible:Set<Item>,paint:Paint){
  const rects=[]
  for(const item of items){
    if(item.type!=="vector" || item.hidden || item.compositeOpacity!==undefined) return false
    const rect=plainRect(item)
    if(!rect) return false
    if(visible.has(item)) rects.push(rect)
  }
  for(const rect of rects) ctx.drawRect(rect,paint)
  return rects.length
}

// A translated silhouette at native scale has the same coverage at every
// integral device offset. Keep the individual paths editable, but send short
// runs of identical shapes as a single texture to the GPU for the first snapshot.
function solidContour(item:Item):item is VectorObject {
  return item.type==="vector" && !!item.fill && !item.hidden && !item.appearance &&
    item.compositeOpacity===undefined && item.paths.length===1 && item.paths[0].closed &&
    item.paths[0].nodes.length>=3 && item.paths[0].nodes.length<=32
}

function translated(first:VectorObject,item:VectorObject){
  const a=first.paths[0].nodes,b=item.paths[0].nodes
  if(a.length!==b.length || first.evenOdd!==item.evenOdd) return false
  const dx=b[0].p.x-a[0].p.x,dy=b[0].p.y-a[0].p.y
  if(!Number.isInteger(dx) || !Number.isInteger(dy) || Math.abs(dx)>32768 || Math.abs(dy)>32768) return false
  for(let i=0;i<a.length;i++){
    const u=a[i],v=b[i]
    if(u.radius || v.radius || v.p.x-u.p.x!==dx || v.p.y-u.p.y!==dy ||
       u.left?.x!==v.left?.x || u.left?.y!==v.left?.y ||
       u.right?.x!==v.right?.x || u.right?.y!==v.right?.y) return false
  }
  return true
}

export function paintCopies(kit:CanvasKit,ctx:Canvas,items:Item[],visible:Set<Item>,paint:Paint){
  const first=items[0]
  if(!first || !solidContour(first) || !ctx.getTotalMatrix) return false
  // Fractional control points can round differently after a large
  // translation to float32. Leave these paths to the ordinary renderer.
  for(const node of first.paths[0].nodes){
    for(const p of [node.p,node.left,node.right]){
      if(p && (!Number.isInteger(p.x) || !Number.isInteger(p.y))) return false
    }
  }
  const [a,c,x,b,d,y]=ctx.getTotalMatrix()
  if(a!==1 || d!==1 || b || c || !Number.isInteger(x) || !Number.isInteger(y)) return false
  const box=controlBounds(first)
  const left=Math.floor(box.left),top=Math.floor(box.top)
  const width=Math.ceil(box.right)-left,height=Math.ceil(box.bottom)-top
  if(width<=0 || height<=0 || width>96 || height>96 || Math.abs(left)>32768 || Math.abs(top)>32768) return false
  const origin=first.paths[0].nodes[0].p
  const second=items[1]
  if(!second || !solidContour(second)) return false
  const step=second.paths[0].nodes[0].p.x-origin.x
  if(step<width || step>128 || !Number.isInteger(step)) return false
  let count=0
  const runs:{x:number,y:number,n:number}[]=[]
  let last:typeof runs[number]|undefined
  for(const item of items){
    if(!solidContour(item) || !translated(first,item)) return false
    if(!visible.has(item)) continue
    const p=item.paths[0].nodes[0].p
    const px=left+(p.x-origin.x),py=top+(p.y-origin.y)
    if(last && last.y===py && last.x+last.n*step===px && last.n<32) last.n++
    else runs.push(last={x:px,y:py,n:1})
    count++
  }
  if(count<512 || runs.length*4>count) return false
  const span=(n:number)=>(n-1)*step+width
  const surface=ctx.makeSurface({width:span(32),height,colorType:kit.ColorType.RGBA_8888,
    alphaType:kit.AlphaType.Premul,colorSpace:kit.ColorSpace.SRGB})
  if(!surface) return false
  try{
    const target=surface.getCanvas()
    target.clear(kit.TRANSPARENT)
    target.translate(-left,-top)
    const rect=plainRect(first)
    const path=rect ? null : kit.Path.MakeFromCmds(commands(kit,first))
    if(!path && !rect) return false
    try{
      if(first.evenOdd) path?.setFillType(kit.FillType.EvenOdd)
      for(let i=0;i<32;i++){
        if(rect) target.drawRect(rect,paint)
        else target.drawPath(path!,paint)
        target.translate(step,0)
      }
    }finally{path?.delete()}
    const image=surface.makeImageSnapshot()
    try{
      for(const run of runs){
        const w=span(run.n)
        ctx.drawImageRectOptions(image,kit.XYWHRect(0,0,w,height),
          kit.XYWHRect(run.x,run.y,w,height),kit.FilterMode.Nearest,kit.MipmapMode.None)
      }
    }finally{image.delete()}
    return {count,runs:runs.length}
  }finally{surface.dispose()}
}

// A pass contains only the children it will paint. Ordinary groups and
// transparent SVG viewports can be reopened between passes. Keep masks,
// effects, opaque frames and composite opacity atomic to preserve blending.
export function importPasses(items:Item[],budget=112){
  const tree=childrenOf(items)
  const passes:ReturnType<typeof childrenOf>[]=[]
  const parents:Item[]=[]
  let pass:ReturnType<typeof childrenOf>|undefined
  let used=0
  function add(item:Item){
    const siblings=pass!.get(item.parentId)
    if(!siblings) pass!.set(item.parentId,[item])
    else if(siblings.at(-1)!==item) siblings.push(item)
  }
  function cost(item:Item):number {
    // A small solid contour needs neither a per-path shader nor a stroke.
    let count=solidContour(item) ? 0.25 : 1
    for(const child of tree.get(item.id) ?? []) count+=cost(child)
    return count
  }
  function visit(item:Item){
    if(item.hidden) return
    if(item.compositeOpacity===undefined && (
      item.type==="group" && !item.maskId && !item.operation && !item.vectorEffect && !item.instanceOf ||
      item.type==="frame" && item.color==="#00000000" && !item.grids)){
      parents.push(item)
      for(const child of tree.get(item.id) ?? []) visit(child)
      parents.pop()
      return
    }
    const size=cost(item)
    if(!pass || used+size>budget){
      pass=new Map()
      passes.push(pass)
      used=0
    }
    for(const parent of parents) add(parent)
    add(item)
    used+=size
  }
  for(const item of tree.get(undefined) ?? []) visit(item)
  // The scene stays immutable for the duration of a progressive capture.
  // Cache the expanded capture separately. Otherwise a single offscreen
  // item forces another full-scene scan for each batch in the same frame.
  const views:({area:Rectangle,hits:Set<Item>}|undefined)[]=[]
  function visible(area:Rectangle,index:ReturnType<typeof sceneIndex>,overscan=false){
    const slot=Number(overscan)
    const previous=views[slot],old=previous?.area
    if(previous && old && old.x===area.x && old.y===area.y && old.width===area.width && old.height===area.height)
      return previous.hits
    const hits=index.visible(area,true)
    views[slot]={area,hits}
    return hits
  }
  return passes.length>1 ? {passes,tree,visible,pacing:importPacing()} : undefined
}

// A batch is an ordered, compositing-safe unit. The CPU deadline catches
// sudden complexity changes. Full submission time includes the GPU flush.
export function importPacing(){
  let allowance=1,used=0,first=true
  return {
    get used(){return used},
    begin(){used=0},
    more(elapsed:number){return ++used<allowance && elapsed<20},
    submitted(ms:number){
      if(!used) return
      if(first){
        first=false
        // Cold shaders can leave queued GPU work behind the first flush.
        allowance=ms>80 ? 3 : 5
      }else{
        const target=Math.max(1,Math.min(12,used*33/Math.max(1,ms)))
        // Avoid getting stuck at one or two batches after a stall.
        // Cut back immediately on a missed budget, grow gradually.
        const next=ms>=50 ? target : ms<26 ? Math.ceil((target+used)/2) : Math.round((target+used)/2)
        allowance=Math.max(1,Math.min(used+2,Math.round(next)))
      }
      used=0
    }
  }
}
