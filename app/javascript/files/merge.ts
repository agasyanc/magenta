import { parseDocument, pruneImages, snapshotContent, type ImageAsset } from "../document"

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
  const merged = merge(read(base),read(local),read(incoming),undo) as RecordValue
  const assets = merged.assets as ImageAsset[]
  merged.assets = []
  const doc = parseDocument(JSON.stringify(merged),assets)
  pruneImages(doc)
  return {content:snapshotContent(doc),assets:doc.assets}
}
