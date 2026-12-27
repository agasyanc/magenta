import { parseDocument, snapshotContent, type MagentaDocument, type ImageAsset } from "../document"
import type { Checkpoint } from "../editor"
import { same, type Drawing } from "./merge"

type Entry = {id:string}
type Collection<T extends Entry> = {put?:T[],remove?:string[],order?:string[]}
export type DrawingDelta = {
  version?:MagentaDocument["version"]
  pages?:Collection<Entry>
  objects?:Collection<Entry>
  assets?:Collection<ImageAsset>
  library?:import("../styles").Library|null
  timeline?:unknown
}

function diff<T extends Entry>(before:T[],after:T[]):Collection<T>|undefined {
  if (before===after) return
  // Most gestures leave every collection in the same order.
  if (before.length===after.length && before.every((item,i)=>item.id===after[i].id)) {
    const put=after.filter((item,i)=>!same(before[i],item))
    return put.length ? {put} : undefined
  }
  const previous = new Map(before.map(item=>[item.id,item]))
  const ids = new Set(after.map(item=>item.id))
  const remove = before.filter(item=>!ids.has(item.id)).map(item=>item.id)
  const put = after.filter(item=>!same(previous.get(item.id),item))
  const natural = before.filter(item=>ids.has(item.id)).concat(put.filter(item=>!previous.has(item.id)))
  const result:Collection<T> = {}
  if (remove.length) result.remove=remove
  if (put.length) result.put=put
  if (natural.some((item,i)=>item.id!==after[i].id)) result.order=after.map(item=>item.id)
  return Object.keys(result).length ? result : undefined
}

type Revision=Drawing & Partial<Pick<Checkpoint,"session"|"version"|"vertices">>
export function drawingDelta(base:Revision,next:Revision):DrawingDelta {
  // A geometry checkpoint knows exactly which rows changed relative to its
  // immediate predecessor. Never trust that list across a merge or skipped
  // revision. Read the immutable checkpoint, not a later in-flight gesture.
  if (next.vertices && next.vertices.from===base.version && base.session && base.session===next.session &&
      base.assets===next.assets) {
    const objects=JSON.parse(next.content).objects as Entry[]
    return {objects:{put:next.vertices.indices.map(i=>objects[i])}}
  }
  const before = JSON.parse(base.content), after = JSON.parse(next.content)
  if (before.id!==after.id) throw new Error("Document changed")
  const delta:DrawingDelta = {}
  if (before.version!==after.version) delta.version=after.version
  const pages = diff<Entry>(before.pages ?? [],after.pages ?? [])
  if (pages) delta.pages=pages
  const objects = diff(before.objects,after.objects)
  const assets = diff(base.assets,next.assets)
  if (objects) delta.objects=objects
  if (assets) delta.assets=assets
  if (!same(before.library,after.library)) delta.library=after.library ?? null
  if (!same(before.timeline,after.timeline)) delta.timeline=after.timeline ?? null
  return delta
}

function apply<T extends Entry>(items:T[],change?:Collection<T>) {
  if (!change) return items
  const index = new Map(items.map(item=>[item.id,item]))
  for (const id of change.remove ?? []) if (!index.delete(id)) throw new Error("Missing item")
  for (const item of change.put ?? []) index.set(item.id,item)
  if (!change.order) return [...index.values()]
  if (change.order.length!==index.size || new Set(change.order).size!==index.size) throw new Error("Invalid order")
  return change.order.map(id=>{
    const item = index.get(id)
    if (!item) throw new Error("Missing item")
    return item
  })
}

// Keep existing image objects by reference so CanvasKit can reuse decoded
// bitmaps. Only new payloads need base64 validation.
export function applyDelta(base:Drawing,delta:DrawingDelta,name:string):Drawing {
  const data = JSON.parse(base.content)
  data.name=name
  if (delta.pages) {
    const pages = apply(data.pages ?? [],delta.pages)
    if (pages.length) data.pages = pages
    else delete data.pages
  }
  data.version = delta.version ?? data.version
  data.objects=apply(data.objects,delta.objects)
  if (delta.library===null) delete data.library
  else if (delta.library!==undefined) data.library=delta.library
  if (delta.timeline===null) delete data.timeline
  else if (delta.timeline!==undefined) data.timeline=delta.timeline
  const assets=apply(base.assets,delta.assets)
  for (const asset of delta.assets?.put ?? []) {
    if (typeof asset.data!=="string" || !/^[a-zA-Z0-9+/]+={0,2}$/.test(asset.data)) throw new Error("Invalid image")
  }
  const doc = parseDocument(JSON.stringify(data),assets)
  return {content:snapshotContent(doc),assets}
}

export { diff as collectionDelta, apply as applyCollectionDelta }
