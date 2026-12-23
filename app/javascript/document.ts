import { axes, type Axis } from "./type_style"
import { readPlayback, readTimeline, type Timeline, type FramePlayback } from "./timing"
import { orderFrames } from "./frames"
import { readPaintKey, validateTracks, type Animated } from "./animation"
import { isTexture } from "./texture"
import { Appearance } from "@agasyanc/palka/appearance"
import { layers, decodeAppearance, encodeAppearance, readColor } from "./appearance"
import { Point } from "@agasyanc/palka/geometry"
import type { Anchor, Contour, Shape } from "./geometry"

// Objects are stored in paint order. Geometry has no dependency on document IDs.
export type VectorObject = Shape & { id: string, parentId?:string, type: "vector" }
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
export type FrameObject = BlockGeometry & { type:"frame", timeline?:Timeline, playback?:FramePlayback, remapMuted?:boolean, name:string, color:string, clip:boolean }
export type Block = ImageObject | TextObject | FrameObject
type BlockGeometry = Animated & {
  parentId?:string
  id: string
  center: Point, width: number, height: number, rotation: number, flipY?: boolean, shear?: number
}
export type MagentaDocument = {
  timeline?: Timeline
  format: "magenta"
  version: 12
  id: string
  name: string
  objects: (VectorObject | Block)[]
  assets: ImageAsset[]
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
  }
  if (item.type==="text") item.runs?.forEach(identify)
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error("Invalid Magenta document")
}

function readStyle(style: CharacterStyle): CharacterStyle {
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
  return { id:n.id, p: point(n.p), left: n.left === undefined ? undefined : point(n.left),
    right: n.right === undefined ? undefined : point(n.right), free: n.free }
}

function contour(path: Contour): Contour {
  check(path && typeof path.closed === "boolean" && Array.isArray(path.nodes) && path.nodes.length)
  return { id:path.id, closed: path.closed, nodes: path.nodes.map(anchor) }
}

export function duplicateVector(shape: Shape) {
  return vector({ ...shape, paths: shape.paths.map(contour) })
}

export function textureAssets(stack?: Appearance): string[] {
  return stack ? layers(stack).flatMap(({paint}) => isTexture(paint) ? [paint.asset] : []) : []
}

export function pruneImages(doc: MagentaDocument) {
  if (!doc.assets.length) return
  const used = new Set(doc.objects.flatMap(obj => obj.type === "image" ? [obj.assetId] :
    obj.type === "vector" ? textureAssets(obj.appearance) : []))
  for (const item of doc.objects) for (const track of item.tracks ?? []) {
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

export function serializeDocument(doc: MagentaDocument) {
  return JSON.stringify(doc, (_, value) => {
    if (value instanceof Appearance) return encodeAppearance(value)
    if (typeof value === "number") check(Number.isFinite(value))
    return value
  })
}

// History shares immutable encoded resources between revisions.
export function snapshotContent(doc: MagentaDocument) {
  return serializeDocument({ ...doc, assets: [] })
}

export function parseDocument(text: string, shared?: ImageAsset[]): MagentaDocument {
  const doc: Omit<MagentaDocument, "version"> & { version: number } = JSON.parse(text)
  check(doc?.format === "magenta")
  const legacy = doc.version === 1
  if (![1,2,3,4,5,6,7,8,9,10,11,12].includes(doc.version)) throw new Error("Unsupported Magenta document version")
  check(typeof doc.id === "string" && doc.id && typeof doc.name === "string")
  check(Array.isArray(doc.assets) && (!legacy || !doc.assets.length) && Array.isArray(doc.objects))
  const ids = new Set([doc.id])
  const assets = shared ?? doc.assets.map(asset => {
    check(asset && typeof asset.id === "string" && asset.id && !ids.has(asset.id))
    check(typeof asset.data === "string" && asset.data.length && /^[a-zA-Z0-9+/]+={0,2}$/.test(asset.data))
    ids.add(asset.id)
    return { id: asset.id, data: asset.data }
  })
  const resources = new Set(assets.map(a => a.id))
  const objects = doc.objects.map((obj):VectorObject|Block => {
    check(obj && typeof obj.id === "string" && obj.id && !ids.has(obj.id))
    ids.add(obj.id)
    if ("remapMuted" in obj) check(obj.type==="frame" && typeof obj.remapMuted==="boolean")
    if ("playback" in obj) check(obj.type==="frame" && obj.timeline!==undefined)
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
    return { type: obj.type, id: obj.id, paths: obj.paths.map(contour), fill: obj.fill,
      appearance,
      evenOdd: obj.evenOdd, width: obj.width, lastWidth: obj.lastWidth }
  })
  const assetIds = [...resources]
  objects.forEach((item:VectorObject|Block,i)=>{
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
  return { format: "magenta", version: 12, id: doc.id, name: doc.name,
    ...(doc.timeline === undefined ? {} : { timeline: readTimeline(doc.timeline) }), objects:orderFrames(objects), assets }
}
