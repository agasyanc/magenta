import { firstPage, parseDocument, pruneImages, snapshotContent, type ImageAsset } from "../document"

export type Drawing = {content:string,assets:ImageAsset[]}
type RecordValue = Record<string,unknown>
const record = (v:unknown):v is RecordValue=>!!v && typeof v==="object" && !Array.isArray(v)
export function same(a:unknown,b:unknown):boolean {
  if (a===b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length===b.length && a.every((v,i)=>same(v,b[i]))
  if (!record(a) || !record(b)) return false
  const keys = Object.keys(a)
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && same(a[k],b[k]))
}

export class EditConflict extends Error {}

// Lists of objects, paths, nodes and layers use durable identities. Never
// match by array index: an insertion would redirect edits to another node.
function keyed(items:unknown[]) {
  const values = new Map<string,RecordValue>()
  for (const item of items) {
    if (!record(item) || typeof item.id!=="string" || values.has(item.id)) return
    values.set(item.id,item)
  }
  return values
}

function merge(base:unknown,local:unknown,incoming:unknown,undo:boolean):unknown {
  if (same(local,base)) return incoming
  if (same(incoming,base) || same(local,incoming)) return local
  if (record(base) && record(local) && record(incoming)) {
    const result = Object.create(null) as RecordValue
    for (const key of new Set([...Object.keys(local),...Object.keys(incoming)])) {
      const own = (value:RecordValue)=>Object.hasOwn(value,key) ? value[key] : undefined
      const next = merge(own(base),own(local),own(incoming),undo)
      if (next!==undefined) result[key]=next
    }
    return result
  }
  if (Array.isArray(base) && Array.isArray(local) && Array.isArray(incoming)) {
    const a=keyed(base), b=keyed(local), c=keyed(incoming)
    if (a && b && c) {
      const common = (list:Map<string,RecordValue>)=>[...list.keys()].filter(k=>a.has(k)&&b.has(k)&&c.has(k))
      const original=common(a), left=common(b), right=common(c)
      if (!undo && !same(left,original) && !same(right,original) && !same(left,right)) throw new EditConflict()
      // Keep server order for concurrent insertions, then add local siblings
      // before their next surviving neighbor.
      const [primary,secondary] = same(left,original) ? [c,b] : [b,c]
      const order:string[] = []
      const insert = new Map<string,string[]>()
      let pending:string[] = []
      for (const id of secondary.keys()) {
        if (!primary.has(id)) pending.push(id)
        else if (pending.length) {insert.set(id,pending); pending=[]}
      }
      for (const id of primary.keys()) {
        for (const extra of insert.get(id) ?? []) order.push(extra)
        order.push(id)
      }
      return order.concat(pending).map(id=>merge(a.get(id),b.get(id),c.get(id),undo)).filter(v=>v!==undefined)
    }
  }
  // An inverse operation must never overwrite a later collaborator's edit.
  if (undo) return local
  throw new EditConflict()
}

export function mergeDrawing(base:Drawing,local:Drawing,incoming:Drawing,undo=false):Drawing {
  const read = (d:Drawing)=>({...JSON.parse(d.content),assets:d.assets})
  const values = [base,local,incoming].map(read)
  // Promote the implicit first page on all sides. Group by scene before
  // merging so reordering pages never competes with an object reorder.
  const paged = values.some(value=>value.pages)
  if (paged) for (const value of values) {
    value.pages ??= [{id:firstPage,name:"Page 1",...(value.timeline ? {timeline:value.timeline} : {})}]
    value.version = Math.max(13,...values.map(v=>v.version))
    delete value.timeline
    const index = new Map<string,RecordValue[]>()
    for (const page of value.pages) index.set(page.id,page.objects=[])
    for (const item of value.objects) {
      const {pageId,...content} = item
      if (content.instanceOf) content.overrides=(content.overrides ?? []).map((o:RecordValue)=>({...o,id:JSON.stringify([o.target,o.path])}))
      index.get(pageId ?? firstPage)!.push(content)
    }
    delete value.objects
  }
  const merged = merge(values[0],values[1],values[2],undo) as RecordValue
  if (paged) {
    const objects:RecordValue[] = []
    for (const page of merged.pages as RecordValue[]) {
      for (const item of page.objects as RecordValue[]) {
        if (Array.isArray(item.overrides)) {
          if (item.overrides.length) item.overrides=item.overrides.map(({id,...change})=>change)
          else delete item.overrides
        }
        objects.push({...item,pageId:page.id})
      }
      delete page.objects
    }
    merged.objects = objects
  }
  // An inverse edit can remove the first library while retaining the
  // collaborator's scene edits. The codec picks the minimal scene version.
  if (merged.version===20 && !merged.library) merged.version=19
  const assets = merged.assets as ImageAsset[]
  merged.assets = []
  const doc = parseDocument(JSON.stringify(merged),assets)
  pruneImages(doc)
  return {content:snapshotContent(doc),assets:doc.assets}
}
