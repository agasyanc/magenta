import type { Style } from "./styles"

export type LibrarySource={libraryId:string,entryId:string,version:number,libraryName:string,publishedName?:string,partial?:true}
export type LibrarySummary={
  id:string,number:number,server_file_id:number,source_version:number,name:string,description:string,created_at:string
}
export type Publication=LibrarySummary & {entries:(Omit<Style,"source"> & {style_id:string})[]}
export type PublishRequest={name:string,description:string,lock_version:number,base_version:number,style_ids:string[]}

export function libraryKey(source:LibrarySource) {
  const {libraryId,entryId,version,libraryName}=source
  if (typeof libraryId!=="string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(libraryId) ||
      typeof entryId!=="string" || !/^[a-f0-9]{64}$/.test(entryId) ||
      !Number.isSafeInteger(version) || version<1 ||
      (source.partial!==undefined && source.partial!==true) ||
      (source.publishedName!==undefined && (typeof source.publishedName!=="string" || source.publishedName.length>120)) ||
      typeof libraryName!=="string" || !libraryName.trim() || libraryName.length>120)
    throw Error("Invalid library reference.")
  return libraryId+"/"+entryId
}

export function connected(entries:Style[],id:string) {
  return entries.filter((s):s is Style & {source:LibrarySource}=>
    !!s.source && "libraryId" in s.source && s.source.libraryId===id)
}

export function availableUpdates(entries:Style[],rows:LibrarySummary[],fileId?:number) {
  const pins=new Map<string,number>()
  for (const {source} of entries) if (source && "libraryId" in source)
    pins.set(source.libraryId,Math.min(pins.get(source.libraryId) ?? Infinity,source.version-(source.partial?1:0)))
  return rows.filter(row=>row.server_file_id!==fileId && row.number>(pins.get(row.id) ?? Infinity))
}

// Object key order can change during a server round trip.
function valueKey(value:Style["light"]) {
  return JSON.stringify(value,(_,v)=>v && typeof v==="object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v)
}

export function sameValue(a:Style["light"],b:Style["light"]) {
  return valueKey(a)===valueKey(b)
}

type Pinned=ReturnType<typeof connected>[number]
export type LibraryChange={id:string,old?:Pinned,next?:Publication["entries"][number],kind:"Added"|"Removed"|"Changed"|"Renamed"}

export function libraryChanges(entries:Style[],publication:Publication) {
  const previous=new Map(connected(entries,publication.id).map(s=>[s.source.entryId,s]))
  const changes:LibraryChange[]=[]
  for (const next of publication.entries) {
    const id=next.id,old=previous.get(id)
    previous.delete(id)
    if (!old) changes.push({id,next,kind:"Added"})
    else if (!sameValue(old.light,next.light) || !sameValue(old.dark,next.dark))
      changes.push({id,old,next,kind:"Changed"})
    else if ((old.source.publishedName ?? old.name)!==next.name) changes.push({id,old,next,kind:"Renamed"})
  }
  for (const [id,old] of previous) changes.push({id,old,kind:"Removed"})
  return changes
}

// Keep skipped values on their own revisions. If only additions remain,
// remember that this version is incomplete even when all pins are current.
export function connectStyles(entries:Style[],publication:Publication,selected?:string[],theme:"light"|"dark"="light") {
  const previous=connected(entries,publication.id)
  const byId=new Map<string,Style>(previous.map(s=>[s.source.entryId,s]))
  const incoming=new Set(publication.entries.map(s=>s.id))
  if (!incoming.size || incoming.size!==publication.entries.length) throw Error("Invalid published styles.")
  const skipped=new Set<string>()
  const selectedIds=new Set(selected)
  if (selected) {
    const changes=libraryChanges(entries,publication)
    const chosen=new Set(selectedIds)
    for (const change of changes) if (!chosen.delete(change.id)) skipped.add(change.id)
    if (!previous.length || chosen.size || changes.length && !selected.length ||
        previous.some(s=>s.source.version>publication.number)) throw Error("Review library updates again.")
  }
  const partial=publication.entries.some(item=>skipped.has(item.id))
  const replacing=new Set<Style>()
  const retained=new Set<string>()
  for (const [id,style] of byId) {
    if (skipped.has(id)) continue
    if (!incoming.has(id)) delete style.source
    else if (selected && !selectedIds.has(id)) retained.add(id)
    else replacing.add(style)
  }
  const names=new Set(entries.filter(s=>!replacing.has(s)).map(s=>s.kind+"/"+s.name.trim()))
  // Collaborative insertions must agree on the local key before either
  // editor saves. A detached copy may already own the original key.
  const used=new Set(entries.map(s=>s.id))
  function localId(entryId:string) {
    const base="library_"+entryId
    let id=base
    for (let i=2;used.has(id);i++) id=base+"_"+i
    used.add(id)
    return id
  }
  const changed=new Set<string>()
  for (const item of publication.entries) {
    if (skipped.has(item.id)) continue
    const old=byId.get(item.id)
    if (old && old.kind!==item.kind) throw Error("The shared style type changed.")
    const source:LibrarySource={libraryId:publication.id,entryId:item.id,version:publication.number,libraryName:publication.name}
    if (partial) source.partial=true
    libraryKey(source)
    if (old && retained.has(item.id)) {
      if (old.name!==item.name) source.publishedName=item.name
      old.source=source
      continue
    }
    let name=item.name
    for (let i=2;names.has(item.kind+"/"+name);i++) {
      const suffix=" ("+i+")"
      name=item.name.slice(0,120-suffix.length).trimEnd()+suffix
    }
    if (name!==item.name) source.publishedName=item.name
    names.add(item.kind+"/"+name)
    const style={id:old?.id ?? localId(item.id),name,kind:item.kind,light:structuredClone(item.light),
      dark:structuredClone(item.dark),source}
    if (old) {
      if (!sameValue(old[theme],style[theme])) changed.add(old.id)
      Object.assign(old,style)
    } else entries.push(style)
  }
  if (partial && !connected(entries,publication.id).length) throw Error("Select at least one new style before removing the last connection.")
  return changed
}
