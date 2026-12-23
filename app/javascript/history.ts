import type { ImageAsset } from "./document"
import type { Drawing } from "./files/merge"

type Entry = Drawing & {expected?:Drawing}

// Keep immutable encoded data shared even across independently opened files.
// IDs belong to each document and must never be reassigned during interning.
export function shareAssets(assets:ImageAsset[], sources:Iterable<ImageAsset[]>) {
  if (!assets.length) return
  const pool=new Map<string,string>()
  for (const list of sources) for (const asset of list) pool.set(asset.data,asset.data)
  for (const [i,asset] of assets.entries()) {
    const data=pool.get(asset.data)
    if (data!==undefined) assets[i]={id:asset.id,data}
    else pool.set(asset.data,asset.data)
  }
}

// Charge each distinct string once across both sides of collaborative
// checkpoints. Base64 uses one byte per character. Budget UTF-16 for JSON.
export function trimHistory(undo:Entry[],redo:Entry[],budget=64*1024*1024) {
  const strings=new Set<string>()
  const lists=new Set<ImageAsset[]>()
  function charge(snapshot:Drawing) {
    const {content,assets}=snapshot
    if (!strings.has(content)) { strings.add(content); budget-=content.length*2 }
    if (lists.has(assets)) return
    lists.add(assets)
    for (const {data} of assets) if (!strings.has(data)) {
      strings.add(data)
      budget-=data.length
    }
  }
  // Start at the current position and keep contiguous undo/redo chains.
  for (let distance=1;distance<=100;distance++) {
    const back=undo.at(-distance), forward=redo.at(-distance)
    if (!back && !forward) return
    for (const entry of [back,forward]) if (entry) {
      charge(entry)
      if (entry.expected) charge(entry.expected)
    }
    if (budget<0) {
      const keep=Math.max(1,distance-1)
      undo.splice(0,Math.max(0,undo.length-keep))
      redo.splice(0,Math.max(0,redo.length-keep))
      return
    }
  }
  if (undo.length>100) undo.splice(0,undo.length-100)
  if (redo.length>100) redo.splice(0,redo.length-100)
}
