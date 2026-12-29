import { stopEncoder } from "./gradients"
import { validGuides, validGrids, type Grid, type Guide } from "./grid"
import { validateLibrary, type Library } from "./styles"
import { validLayout, validSizing, type Layout } from "./auto_layout"
import { modes } from "./constraints"
import type { Variant } from "./variants"
import { imageField, type Override } from "./overrides"
import { validateComponents } from "./components"
import type { LayerFlags } from "./layers"
import { axes, type Axis } from "./type_style"
import { readPlayback, readTimeline, type Timeline, type FramePlayback } from "./timing"
import { blendDefaults, validEffect, type VectorEffect } from "./vector_effects"
import { validEffectSources, operations, isOperand, type PathOperation } from "./path_operations"
import { validPrimitive } from "./primitives"
import { childrenOf, fitGroups, orderFrames } from "./frames"
import { readPaintKey, validateTracks, type Animated } from "./animation"
import { isTexture } from "./texture"
import { Appearance } from "@agasyanc/palka/appearance"
import { layers, decodeAppearance, encodeAppearance, readColor } from "./appearance"
import { Point } from "@agasyanc/palka/geometry"
import type { Anchor, Contour, Shape } from "./geometry"

// Objects are stored in paint order. Geometry has no dependency on document IDs.
export type VectorObject = Shape & LayerFlags & { id: string, parentId?:string, type: "vector" }
export type ImageAsset = Readonly<{ id: string, data: string }>
export type ImageObject = BlockGeometry & { type: "image", assetId: string }
export type CharacterStyle = {
  color?: string
  weight?: number, opticalSize?: number, fontWidth?: number, italic?: boolean, kerning?: boolean, ligatures?: boolean
  family: "Inter" | "NotoSerif", bold: boolean
  size: number, leading: number, tracking: number
}
export type TextRun = CharacterStyle & { id?: string, end: number }
export type TextObject = BlockGeometry & CharacterStyle & {
  type: "text", text: string, runs?: TextRun[], align: "Left" | "Center" | "Right"
  column?: number, fixedHeight?: number, vertical?: "Top" | "Middle" | "Bottom"
}
export type FrameObject = BlockGeometry & { type:"frame", grids?:Grid[], layout?:Layout, timeline?:Timeline, playback?:FramePlayback, remapMuted?:boolean, name:string, color:string, clip:boolean }
export type GroupObject = BlockGeometry & { type:"group", name:string, vectorEffect?:VectorEffect, operation?:PathOperation, maskId?:string, maskInverted?:true, component?:true, instanceOf?:string, overrides?:Override[], variant?:Variant }
export type Block = ImageObject | TextObject | FrameObject | GroupObject
type BlockGeometry = Animated & LayerFlags & {
  parentId?:string
  id: string
  center: Point, width: number, height: number, rotation: number, flipY?: boolean, shear?: number
}
// Scene roots share one asset table and object ID namespace. Components
// live on a page and are addressable from every scene in the document.
export type Scene = {
  guides?:Guide[]
  id:string
  name:string
  objects:(VectorObject | Block)[]
  timeline?:Timeline
}
export const firstPage = "page-1"

export type MagentaDocument = {
  library?:Library
  book?: { pages:Scene[], current:Scene }
  timeline?: Timeline
  format: "magenta"
  version: 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31 | 32 | 33 | 34 | 35
  id: string
  name: string
  objects: (VectorObject | Block)[]
  assets: ImageAsset[]
}

export function activePage(doc:MagentaDocument) { return doc.book?.current.id ?? firstPage }

export function scenes(doc:MagentaDocument):Scene[] {
  return doc.book?.pages ?? [{id:firstPage,name:"Page 1",objects:doc.objects,timeline:doc.timeline}]
}

function usesSpineOptions(group:GroupObject) {
  return group.vectorEffect?.kind==="blend" && (group.vectorEffect.reverseSpine!==undefined ||
    group.vectorEffect.rotationOffset!==undefined ||
    group.tracks?.some(t=>t.path[0]==="vectorEffect" && (t.path[1]==="reverseSpine" || t.path[1]==="rotationOffset")))
}
function usesDistribution(group:GroupObject) {
  return group.vectorEffect?.kind==="blend" && (Object.keys(group.vectorEffect).some(k=>Object.hasOwn(blendDefaults,k)) ||
    group.tracks?.some(t=>t.path[0]==="vectorEffect" && Object.hasOwn(blendDefaults,t.path[1])))
}
function usesAlignment(group:GroupObject) {
  return group.vectorEffect?.alignToPath!==undefined ||
    group.tracks?.some(t=>t.path[0]==="vectorEffect" && t.path[1]==="alignToPath")
}
function usesPreset(group:GroupObject) {
  return group.vectorEffect?.preset!==undefined ||
    group.tracks?.some(t=>t.path[0]==="vectorEffect" && (t.path[1]==="preset" || t.path[1]==="intensity"))
}
function advancedMesh(group:GroupObject) {
  const mesh=group.vectorEffect
  return mesh && (mesh.rows!==undefined || Object.keys(mesh).some(k=>/^[xy][LRUD]/.test(k)) ||
    group.tracks?.some(t=>t.path[0]==="vectorEffect" && /^[xy][LRUD]/.test(t.path[1])))
}
function bookVersion(pages:Scene[],library?:Library):Exclude<MagentaDocument["version"],12> {
  // Common imported drawings only use page membership and clipping.
  // Avoid running every feature probe over thousands of simple vectors.
  if(!library && pages.every(page=>!page.guides && page.objects.every(item=>
    !item.constraints && !item.sizing && (item.type==="vector" ? !hasGeometry(item) :
      item.type==="group" ? !item.component && !item.variant && !item.instanceOf && !item.overrides &&
        !item.maskId && !item.operation && !item.vectorEffect :
      item.type!=="frame" || !item.grids && !item.layout)))) return 13
  if (pages.some(page=>page.objects.some(hasWidths))) return 35
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && usesSpineOptions(i)))) return 34
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && usesDistribution(i)))) return 33
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && usesAlignment(i)))) return 32
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && i.vectorEffect?.kind==="blend"))) return 31
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && usesPreset(i)))) return 30
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && i.vectorEffect && advancedMesh(i)))) return 29
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && i.vectorEffect?.kind==="surfaceEnvelope"))) return 28
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && i.vectorEffect?.kind==="envelope"))) return 27
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && i.vectorEffect))) return 26
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && i.operation))) return 25
  if (pages.some(page=>page.objects.some(i=>i.type==="vector" && i.primitive))) return 24
  if (pages.some(page=>page.objects.some(hasCorners))) return 23
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && i.maskId))) return 22
  if (pages.some(page=>page.guides || page.objects.some(i=>i.type==="frame" && i.grids))) return 21
  if (library) return 20
  if (pages.some(page=>page.objects.some(i=>i.sizing || i.type==="frame" && i.layout))) return 19
  if (pages.some(page=>page.objects.some(i=>i.constraints))) return 18
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && i.variant))) return 17
  const inside=new Set<string>()
  for (const page of pages) for (const item of page.objects) {
    if (item.parentId && inside.has(item.parentId)) {
      if (item.type==="group" && item.instanceOf) return 16
      inside.add(item.id)
    }
    if (item.type==="group" && item.component) inside.add(item.id)
  }
  if (pages.some(page=>page.objects.some(i=>i.type==="group" && i.overrides?.length))) return 15
  return pages.some(page=>page.objects.some(i=>i.type==="group" && (i.component || i.instanceOf))) ? 14 : 13
}

// The editor operates on a single scene. Keep one source of truth when it
// replaces the object array or changes the root timeline.
export function pageDocument(doc:Pick<MagentaDocument,"name"|"id"|"assets"|"library">,pages:Scene[],id:string):MagentaDocument {
  const current = pages.find(page=>page.id===id) ?? pages[0]
  return {format:"magenta",library:doc.library,get version(){return bookVersion(pages,this.library)},id:doc.id,name:doc.name,assets:doc.assets,book:{pages,current},
    get objects(){return current.objects},
    set objects(value){current.objects=value},
    get timeline(){return current.timeline},
    set timeline(value){current.timeline=value}}
}

export function viewPage(doc:MagentaDocument,id:string) {
  return !doc.book || activePage(doc)===id ? doc : pageDocument(doc,doc.book.pages,id)
}

export function newId() {
  // randomUUID is unavailable on some self-hosted HTTP origins.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("")
}

export function newDocument(name = "Untitled"): MagentaDocument {
  return { format: "magenta", version: 12, id: newId(), name, objects: [], assets: [] }
}

export function vector(shape: Shape): VectorObject {
  const result:VectorObject = { ...shape, type: "vector", id: newId() }
  identifyParts(result)
  return result
}

// Nested identities are local to the object. Copies keep their track paths.
export function identifyParts(item: VectorObject | Block, strict = false) {
  const ids = new Set<string>()
  function identify(part:{id?:string}) {
    if (strict && part.id !== undefined) check(typeof part.id==="string" && part.id.trim() && !ids.has(part.id))
    if (!part.id || ids.has(part.id)) part.id = newId()
    ids.add(part.id)
  }
  if (item.type==="vector") for (const path of item.paths) {
    identify(path)
    path.nodes.forEach(identify)
    path.widths?.forEach(identify)
  }
  if (item.type==="text") item.runs?.forEach(identify)
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error("Invalid Magenta document")
}

export function readStyle(style: CharacterStyle): CharacterStyle {
  const { family, bold, size, leading, tracking } = style
  check(["Inter","NotoSerif"].includes(family) && typeof bold === "boolean")
  check(Number.isFinite(size) && size > 0 && Number.isFinite(leading) && leading > 0)
  check(Number.isFinite(tracking))
  if (style.color !== undefined) {
    check(typeof style.color === "string")
    readColor(style.color)
  }
  for (const key of Object.keys(axes) as Axis[]) {
    const n = style[key]
    check(n === undefined || Number.isFinite(n) && n >= axes[key].min && n <= axes[key].max)
  }
  for (const flag of [style.italic,style.kerning,style.ligatures]) check(flag === undefined || typeof flag === "boolean")
  const {weight, opticalSize, fontWidth, italic, kerning, ligatures} = style
  return { family, bold, size, leading, tracking, color: style.color, weight, opticalSize, fontWidth, italic, kerning, ligatures }
}

function point(p: Point) {
  check(p && Number.isFinite(p.x) && Number.isFinite(p.y))
  return new Point(p.x, p.y)
}

function anchor(n: Anchor): Anchor {
  check(n && (n.free === undefined || typeof n.free === "boolean"))
  check(n.radius===undefined || Number.isFinite(n.radius) && n.radius>=0 && n.radius<=1e6)
  check(n.smoothing===undefined || Number.isFinite(n.smoothing) && n.smoothing>=0 && n.smoothing<=1)
  return { id:n.id, radius:n.radius,smoothing:n.smoothing,p: point(n.p), left: n.left === undefined ? undefined : point(n.left),
    right: n.right === undefined ? undefined : point(n.right), free: n.free }
}

function contour(path: Contour): Contour {
  check(path && typeof path.closed === "boolean" && Array.isArray(path.nodes) && path.nodes.length)
  const result:Contour={id:path.id,closed:path.closed,nodes:path.nodes.map(anchor)}
  if (path.widths!==undefined) {
    check(Array.isArray(path.widths) && path.widths.length>0 && path.widths.length<=1024)
    result.widths=path.widths.map((w,i)=>{
      check(w && typeof w.id==="string" && w.id.trim() && Number.isFinite(w.at) && w.at>=0 && w.at<=1 &&
        (!i || path.widths![i-1].at<w.at) && [w.left,w.right].every(n=>Number.isFinite(n) && n>=0 && n<=1000))
      return {id:w.id,at:w.at,left:w.left,right:w.right}
    })
  }
  return result
}

export function duplicateVector(shape: Shape) {
  return vector({ ...shape, paths: shape.paths.map(contour) })
}

export function textureAssets(stack?: Appearance): string[] {
  return stack ? layers(stack).flatMap(({paint}) => isTexture(paint) ? [paint.asset] : []) : []
}

export function pruneImages(doc: MagentaDocument) {
  if (!doc.assets.length) return
  const objects = doc.book ? doc.book.pages.flatMap(page=>page.objects) : doc.objects
  const used = new Set(objects.flatMap(obj => obj.type === "image" ? [obj.assetId] :
    obj.type === "vector" ? textureAssets(obj.appearance) : []))
  for (const item of objects) if (item.type==="group") {
    for (const change of item.overrides ?? []) if (imageField(change.path)) used.add(String(change.value))
  }
  for (const item of objects) for (const track of item.tracks ?? []) {
    if (track.path[0]==="appearance") {
      for (const key of track.keys) for (const id of textureAssets(readPaintKey(key.value))) used.add(id)
    }
    if (track.path.at(-1)==="asset" || track.path.at(-1)==="assetId") {
      for (const key of track.keys) used.add(String(key.value))
    }
  }
  const kept = doc.assets.filter(asset => used.has(asset.id))
  if (kept.length !== doc.assets.length) doc.assets = kept
}

export function hasCorners(item:VectorObject|Block) {
  return item.type==="vector" && (item.paths.some(path=>path.nodes.some(n=>n.radius!==undefined || n.smoothing!==undefined)) ||
    item.tracks?.some(t=>t.path[0]==="node" && (t.path[2]==="radius" || t.path[2]==="smoothing")))
}

function hasWidths(item:VectorObject|Block) {
  return item.type==="vector" && item.paths.some(path=>path.widths?.length)
}

export function hasGeometry(item:VectorObject|Block) {
  return item.type==="vector" && (!!item.primitive || hasCorners(item) || hasWidths(item))
}

export function serializeDocument(doc: MagentaDocument) {
  return serialize(doc,doc.assets)
}

type Item=Scene["objects"][number]
function wireItem(item:Item,pageId:string,bulk:boolean){
  if (bulk && item.type==="vector"){
    const paths=item.paths.map(path=>({...path,nodes:path.nodes.map(node=>{
      const result={...node,p:{x:node.p.x,y:node.p.y}}
      if(node.left) Object.assign(result,{left:{x:node.left.x,y:node.left.y}})
      if(node.right) Object.assign(result,{right:{x:node.right.x,y:node.right.y}})
      return result
    })}))
    return Object.assign({},item,{paths,pageId})
  }
  if (bulk && item.type!=="vector" && item.type!=="group") return {...item,center:{x:item.center.x,y:item.center.y},pageId}
  if (item.type!=="group" || item.instanceOf) return {...item,pageId}
  // Derived bounds must not conflict when peers move different children.
  const {center,width,height,...group} = item
  return {...group,pageId}
}

function checkedJSON(wire:unknown){
  return JSON.stringify(wire, (_, value) => {
    if (value instanceof Appearance) return encodeAppearance(value)
    if (typeof value === "number") check(Number.isFinite(value))
    return value
  })
}

// Encode detached SVG vectors while the import can still be cancelled.
// Parents may change during placement, and commit may reorder or drop
// children. Reuse a run only at its final page, order and parent IDs.
export function vectorChunks(items:Item[],pageId:string){
  const encodeStops=stopEncoder()
  const runs=new Map<Item,{items:Item[],parents:(string|undefined)[],json:string}>()
  function encodeItems(batch:Item[],id:string){
    // Encode typed paints once, then let native JSON walk plain records.
    const wire=batch.map(item=>{
      const record=wireItem(item,id,true)
      if(item.type==="vector" && item.appearance)
        return Object.assign(record,{appearance:encodeAppearance(item.appearance,encodeStops)})
      return record
    })
    const fast=JSON.stringify(wire)
    const json=fast && !fast.includes("null") ? fast : checkedJSON(wire)
    return json.slice(1,-1)
  }
  let cursor=0,ms=0
  function encode(end:number){
    const start=performance.now()
    while(cursor<end){
      const first=cursor
      while(cursor<end && cursor-first<512 && items[cursor].type==="vector") cursor++
      if(first===cursor){cursor++;continue}
      const batch=items.slice(first,cursor)
      runs.set(batch[0],{items:batch,parents:batch.map(i=>i.parentId),json:encodeItems(batch,pageId)})
    }
    ms+=performance.now()-start
  }
  function content(page:Scene){
    const parts:string[]=[]
    let pending:Item[]=[]
    function flush(){
      if(!pending.length) return
      parts.push(encodeItems(pending,page.id))
      pending=[]
    }
    for(let i=0;i<page.objects.length;){
      const item=page.objects[i]
      const run=page.id===pageId && runs.get(item)
      if(run && run.items.every((v,n)=>page.objects[i+n]===v && v.parentId===run.parents[n])){
        flush()
        parts.push(run.json)
        i+=run.items.length
      }else{
        pending.push(item)
        i++
      }
    }
    flush()
    return parts.join(",")
  }
  return {encode,content,get ms(){return ms}}
}

function serialize(doc: MagentaDocument,assets:ImageAsset[],chunks?:ReturnType<typeof vectorChunks>) {
  const pages = doc.book?.pages ?? (doc.library || doc.objects.some(item=>hasGeometry(item) || item.type==="group" || item.hidden || item.locked || item.layerName || item.constraints || item.sizing || item.type==="frame" && (item.layout || item.grids)) ? scenes(doc) : undefined)
  // Project Points to their plain wire representation in bulk. This keeps
  // JSON.stringify from calling Point.toJSON for every anchor.
  const bulk=pages && !assets.length && !doc.library && pages.some(page=>page.objects.length>=500) &&
    pages.every(page=>!page.objects.some(item=>item.type==="vector" && item.appearance))
  const header = pages && {
    format:doc.format,version:bookVersion(pages,doc.library),library:doc.library,id:doc.id,name:doc.name,
    pages:pages.map(({id,name,timeline,guides})=>({id,name,timeline,guides})),
  }
  if(chunks && pages && header && !assets.length){
    const objects=pages.map(chunks.content).filter(Boolean).join(",")
    return checkedJSON(header).slice(0,-1)+',"objects":['+objects+'],"assets":[]}'
  }
  const wire = pages ? {
    ...header,
    objects:pages.flatMap(page=>page.objects.map(item=>wireItem(item,page.id,!!bulk))),
    assets
  } : assets===doc.assets ? doc : {...doc,assets}
  // Flat painted scenes can encode appearances once per object instead
  // of running a replacer on every property of every anchor.
  if (!pages && !assets.length && wire.objects.length>=500 &&
      wire.objects.some(item=>item.type==="vector" && item.appearance) &&
      wire.objects.every(item=>!item.tracks && item.type!=="group")) {
    const objects=wire.objects.map(item=>item.type==="vector" && item.appearance ?
      {...item,appearance:encodeAppearance(item.appearance)} : item)
    const json=JSON.stringify({...wire,objects})
    if (!json.includes("null")) return json
  }
  // Plain geometry has no custom paint encoding. Native JSON converts
  // non-finite numbers to null, so retry with the checked serializer on
  // any possible null (including a harmless occurrence in a layer name).
  if(bulk || !assets.length && !doc.library && wire.objects.length>=500 &&
      !wire.objects.some(item=>item.type==="vector" && item.appearance)){
    const json=JSON.stringify(wire)
    if(!json.includes("null")) return json
  }
  return checkedJSON(wire)
}

// History shares immutable encoded resources between revisions.
export function snapshotContent(doc: MagentaDocument,chunks?:ReturnType<typeof vectorChunks>) {
  // Spreading a page document evaluates its computed version before serialization.
  return serialize(doc,[],chunks)
}

export function parseDocument(text: string, shared?: ImageAsset[]): MagentaDocument {
  const doc: Omit<MagentaDocument, "version" | "objects"> & { version:number, pages?:Scene[], objects:(Scene["objects"][number] & {pageId?:string})[] } = JSON.parse(text)
  check(doc?.format === "magenta")
  check(doc.version>=21 || (doc.version===20 ? !!doc.library : doc.library===undefined))
  const legacy = doc.version === 1
  if (![1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35].includes(doc.version)) throw new Error("Unsupported Magenta document version")
  check(typeof doc.id === "string" && doc.id && typeof doc.name === "string")
  check(Array.isArray(doc.assets) && (!legacy || !doc.assets.length) && Array.isArray(doc.objects))
  const pages = new Map<string,Scene>()
  if (doc.version>=13) {
    check(Array.isArray(doc.pages) && doc.pages.length && doc.timeline===undefined)
    for (const page of doc.pages!) {
      check(page && typeof page.id==="string" && /^[a-zA-Z0-9_-]{1,128}$/.test(page.id) && !pages.has(page.id))
      check(typeof page.name==="string" && page.name.trim() && page.name.length<=120)
      if (page.guides!==undefined) check(doc.version>=21 && validGuides(page.guides))
      pages.set(page.id,{id:page.id,name:page.name,objects:[],guides:page.guides,
        timeline:page.timeline===undefined ? undefined : readTimeline(page.timeline)})
    }
  } else check(doc.pages===undefined)
  const ids = new Set([doc.id])
  const assets = shared ?? doc.assets.map(asset => {
    check(asset && typeof asset.id === "string" && asset.id && !ids.has(asset.id))
    check(typeof asset.data === "string" && asset.data.length && /^[a-zA-Z0-9+/]+={0,2}$/.test(asset.data))
    ids.add(asset.id)
    return { id: asset.id, data: asset.data }
  })
  const resources = new Set(assets.map(a => a.id))
  if (shared) for (const asset of shared) ids.add(asset.id)
  const objects = doc.objects.map((obj):VectorObject|Block => {
    check(obj && typeof obj.id === "string" && obj.id && !ids.has(obj.id))
    ids.add(obj.id)
    if ("remapMuted" in obj) check(obj.type==="frame" && typeof obj.remapMuted==="boolean")
    if ("playback" in obj) check(obj.type==="frame" && obj.timeline!==undefined)
    if ("variant" in obj) check(doc.version>=17 && obj.type==="group" && obj.component===true)
    if ("vectorEffect" in obj) check(doc.version>=26 && obj.type==="group" && obj.vectorEffect && validEffect(obj.vectorEffect) &&
      (doc.version>=34 || !usesSpineOptions(obj)) &&
      (doc.version>=33 || !usesDistribution(obj)) &&
      (doc.version>=32 || !usesAlignment(obj)) &&
      (doc.version>=31 || obj.vectorEffect.kind!=="blend") &&
      (doc.version>=30 || !usesPreset(obj)) &&
      (doc.version>=29 || !advancedMesh(obj)) &&
      (obj.vectorEffect.kind!=="envelope" || doc.version>=27) &&
      (obj.vectorEffect.kind!=="surfaceEnvelope" || doc.version>=28) &&
      !obj.operation && !obj.maskId && !obj.component && !obj.instanceOf)
    if ("operation" in obj) check(doc.version>=25 && obj.type==="group" && !obj.instanceOf && !obj.maskId &&
      !obj.component && obj.operation && operations.includes(obj.operation))
    if ("primitive" in obj) check(doc.version>=24 && obj.type==="vector" && obj.primitive && validPrimitive(obj.primitive))
    if ("maskId" in obj || "maskInverted" in obj) {
      check(doc.version>=22 && obj.type==="group" && !obj.instanceOf && typeof obj.maskId==="string" && obj.maskId.trim())
      check(obj.maskInverted===undefined || obj.maskInverted===true)
    }
    if ("overrides" in obj) check(doc.version>=15 && obj.type==="group" && obj.instanceOf && Array.isArray(obj.overrides))
    if ("component" in obj || "instanceOf" in obj) {
      check(doc.version>=14 && obj.type==="group")
      check(obj.component===undefined || obj.component===true)
      check(obj.instanceOf===undefined || typeof obj.instanceOf==="string" && obj.instanceOf.trim())
    }
    if (obj.type==="group") {
      check(doc.version>=13 && typeof obj.name==="string" && obj.name.trim() && obj.name.length<=120)
      check(Number.isFinite(obj.rotation) && (obj.shear===undefined || Number.isFinite(obj.shear)))
      check(obj.flipY===undefined || typeof obj.flipY==="boolean")
      if (obj.instanceOf) check(!obj.component && Number.isFinite(obj.width) && obj.width>0 && Number.isFinite(obj.height) && obj.height>0)
      return {id:obj.id,type:"group",name:obj.name,rotation:obj.rotation,shear:obj.shear,flipY:obj.flipY,
        vectorEffect:obj.vectorEffect,operation:obj.operation,maskId:obj.maskId,maskInverted:obj.maskInverted,component:obj.component,variant:obj.variant,instanceOf:obj.instanceOf,overrides:obj.overrides,
        ...(obj.instanceOf ? {center:point(obj.center),width:obj.width,height:obj.height} : {center:new Point(),width:1,height:1})}
    }
    if (obj.type === "image" || obj.type === "text" || obj.type==="frame") {
      check(obj.shear === undefined || Number.isFinite(obj.shear))
      check(obj.flipY === undefined || typeof obj.flipY === "boolean")
      check(Number.isFinite(obj.rotation))
      check(Number.isFinite(obj.width) && obj.width > 0 && Number.isFinite(obj.height) && obj.height > 0)
      const geometry = { id: obj.id, center: point(obj.center),
        width: obj.width, height: obj.height, rotation: obj.rotation, flipY: obj.flipY, shear: obj.shear }
      if (obj.type==="frame") {
        check(doc.version>=12 && typeof obj.name==="string" && obj.name.trim() && typeof obj.clip==="boolean" && typeof obj.color==="string")
        readColor(obj.color)
        return {...geometry,type:"frame",name:obj.name,clip:obj.clip,color:obj.color,
          ...(obj.remapMuted ? {remapMuted:true} : {}),
          ...(obj.timeline === undefined ? {} : {timeline:readTimeline(obj.timeline)}),
          ...(obj.playback === undefined ? {} : {playback:readPlayback(obj.playback)})}
      }
      if (obj.type === "image") {
        check(resources.has(obj.assetId))
        return { ...geometry, type: obj.type, assetId: obj.assetId }
      }
      check(doc.version >= 3 && typeof obj.text === "string")
      check(["Left","Center","Right"].includes(obj.align))
      check(obj.vertical===undefined || ["Top","Middle","Bottom"].includes(obj.vertical))
      check(obj.column === undefined || Number.isFinite(obj.column) && obj.column > 0)
      check(obj.fixedHeight === undefined || (doc.version >= 5 && obj.column !== undefined &&
        Number.isFinite(obj.fixedHeight) && obj.fixedHeight > 0))
      let runs: TextRun[] | undefined
      if (obj.runs !== undefined) {
        check(doc.version >= 4 && Array.isArray(obj.runs))
        let previous = 0
        runs = obj.runs.map(run => {
          check(run && Number.isInteger(run.end) && run.end > previous && run.end <= obj.text.length)
          check(!/[\uD800-\uDBFF]/.test(obj.text[run.end-1]))
          previous = run.end
          return { ...readStyle(run), id:run.id, end: run.end }
        })
        check(previous === obj.text.length && runs.length > 0)
      }
      return { ...geometry, type: obj.type, text: obj.text, ...readStyle(obj), runs,
        align: obj.align, vertical:obj.vertical, column: obj.column, fixedHeight: obj.fixedHeight }
    }
    check(obj.type === "vector")
    check(Array.isArray(obj.paths) && obj.paths.length)
    for (const flag of [obj.fill, obj.evenOdd]) check(flag === undefined || typeof flag === "boolean")
    for (const width of [obj.width, obj.lastWidth]) check(width === undefined || Number.isFinite(width) && width > 0)
    const appearance = obj.appearance === undefined ? undefined : decodeAppearance(obj.appearance)
    for (const id of textureAssets(appearance)) check(resources.has(id))
    return { type: obj.type, id: obj.id, primitive:obj.primitive, paths: obj.paths.map(contour), fill: obj.fill,
      appearance,
      evenOdd: obj.evenOdd, width: obj.width, lastWidth: obj.lastWidth }
  })
  const assetIds = [...resources]
  objects.forEach((item:VectorObject|Block,i)=>{
    if (doc.version>=13) {
      const page = pages.get(doc.objects[i].pageId!)
      check(page)
      page.objects.push(item)
    } else check(doc.objects[i].pageId===undefined)
    const {hidden,locked,layerName} = doc.objects[i]
    if (hidden!==undefined || locked!==undefined || layerName!==undefined) {
      check(doc.version>=13)
      check(hidden===undefined || typeof hidden==="boolean")
      check(locked===undefined || typeof locked==="boolean")
      if (hidden) item.hidden = true
      if (locked) item.locked = true
      if (layerName!==undefined) {
        check(item.type!=="frame" && item.type!=="group" && typeof layerName==="string" && layerName.trim() && layerName.length<=120)
        item.layerName = layerName
      }
    }
    const raw=doc.objects[i]
    if(raw.compositeOpacity!==undefined){
      check(Number.isFinite(raw.compositeOpacity) && raw.compositeOpacity>=0 && raw.compositeOpacity<=1)
      item.compositeOpacity=raw.compositeOpacity
    }
    if (raw.links!==undefined) { check(doc.version>=20);item.links=raw.links }
    if ("grids" in raw) {
      check(doc.version>=21 && item.type==="frame" && raw.type==="frame" && raw.grids && validGrids(raw.grids))
      item.grids=raw.grids
    }
    if ("layout" in raw) {
      check(doc.version>=19 && item.type==="frame" && raw.type==="frame" && raw.layout && validLayout(raw.layout))
      item.layout=raw.layout
    }
    if (raw.sizing!==undefined) {
      check(doc.version>=19 && validSizing(raw.sizing,item))
      item.sizing=raw.sizing
    }
    const constraints=doc.objects[i].constraints
    if (constraints!==undefined) {
      check(doc.version>=18 && constraints && Object.keys(constraints).length===2 &&
        modes.includes(constraints.x) && modes.includes(constraints.y))
      item.constraints=constraints
    }
    const parent = doc.objects[i].parentId
    if (parent!==undefined) {
      check(doc.version>=12 && typeof parent==="string" && parent.length)
      item.parentId=parent
    }
    identifyParts(item,true)
    const orient = doc.objects[i].autoOrient
    if (orient!==undefined) {
      check(doc.version>=11 && typeof orient==="boolean")
      item.autoOrient = orient
    }
    const tracks = doc.objects[i].tracks
    if (tracks !== undefined) {
      check(doc.version >= 11)
      item.tracks = validateTracks(item,tracks,assetIds)
    }
  })
  for (const item of objects) if (item.type==="vector" && hasWidths(item)) {
    check(doc.version>=35)
    const ids=item.paths.flatMap(path=>path.widths?.map(point=>point.id) ?? [])
    check(new Set(ids).size===ids.length)
  }
  if (doc.version<23) check(!objects.some(hasCorners))
  if (pages.size) {
    const result=pageDocument({name:doc.name,id:doc.id,assets,library:doc.library},[...pages.values()],doc.pages![0].id)
    if (doc.version>=20) validateLibrary(result)
    for (const page of pages.values()) {
      page.objects=orderFrames(page.objects)
      if (doc.version>=26) {
        const children=childrenOf(page.objects)
        for (const i of page.objects) if (i.type==="group" && i.vectorEffect)
          check(validEffectSources(i.vectorEffect,children.get(i.id) ?? []))
      }
      if (doc.version>=25) {
        const owners=new Set(page.objects.flatMap(i=>i.type==="group" && i.operation ? [i.id] : []))
        const counts=new Map<string,number>()
        for (const item of page.objects) if (item.parentId && owners.has(item.parentId)) {
          check(isOperand(item))
          counts.set(item.parentId,(counts.get(item.parentId) ?? 0)+1)
        }
        for (const id of owners) check((counts.get(id) ?? 0)>=2)
      }
      if (doc.version>=22) {
        const parents=new Map(page.objects.map(item=>[item.id,item.parentId]))
        for (const item of page.objects) if (item.type==="group" && item.maskId) check(parents.get(item.maskId)===item.id)
      }
    }
    if (doc.version>=14) validateComponents(result,undefined,undefined,doc.version)
    for (const page of pages.values()) page.objects=fitGroups(page.objects)
    if (doc.version>=14) validateComponents(result,undefined,undefined,doc.version)
    return result
  }
  return { format: "magenta", version: 12, id: doc.id, name: doc.name,
    ...(doc.timeline === undefined ? {} : { timeline: readTimeline(doc.timeline) }), objects:orderFrames(objects), assets }
}
