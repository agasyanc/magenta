import { Appearance, Fill } from "@agasyanc/palka/appearance"
import { SolidPaint } from "@agasyanc/palka/paint"
import { deflateSync, inflateSync } from "fflate"
import { readColor } from "./appearance"
import { scenes, type MagentaDocument, type VectorObject } from "./document"
import { sameValue } from "./workspace_styles"
import { editStyles, type StyleAction } from "./styles"

// The library and resolved colors vary. All other JSON, including coordinates,
// belongs to one shared template. A literal NUL cannot occur in JSON.
export type ColorSnapshot={layout:{data:string|Uint8Array},offset:number,library:string,colors:Map<string,string>}
export type ColorCheckpoint={base:ColorSnapshot,next:ColorSnapshot,content:string}

// Drafts outlive a document switch while its session remains reachable in
// Undo. Find the exact immutable revision without keeping evicted edits alive.
const revisions=new WeakMap<object,WeakRef<ColorSnapshot>>()
export function trackColors(before:object,after:object,pair:ColorCheckpoint) {
  revisions.set(before,new WeakRef(pair.base))
  revisions.set(after,new WeakRef(pair.next))
}

export function compactDraft<T extends {version:object,content:string}>(state:T):T {
  const snapshot=revisions.get(state.version)?.deref()
  if (!snapshot) return state
  const copy={...state}
  Object.defineProperty(copy,"content",{enumerable:true,get:()=>colorContent(snapshot)})
  return copy
}

// All endpoints share this cell. Keep active replay free of compression.
export function archiveColors({layout}:ColorSnapshot) {
  if (typeof layout.data!=="string" || layout.data.length<262144) return
  const bytes=deflateSync(new TextEncoder().encode(layout.data),{level:1})
  if (bytes.length<layout.data.length) layout.data=bytes
}

export function colorContent(s:ColorSnapshot) {
  const layout=s.layout
  if (typeof layout.data!=="string") layout.data=new TextDecoder().decode(inflateSync(layout.data))
  const body=layout.data.slice(s.offset)
  const painted=s.colors.size===1 ? body.replaceAll("\0",s.colors.values().next().value!) :
    body.replace(/\0([a-zA-Z0-9_-]+)\0/g,(_,id)=>s.colors.get(id)!)
  return layout.data.slice(0,s.offset)+s.library+painted
}

// Prepare every replacement before touching live objects. Only single solid
// fills are eligible. Other links may depend on compound style ordering.
function replacements(doc:MagentaDocument,from:Map<string,string>,to:Map<string,string>,source?:string,offset=0,end=0) {
  const marker='"appearance":['
  const items:VectorObject[]=[],paints:Appearance[]=[]
  const cache=new Map<string,Appearance>()
  const palette=new Map([...to].map(([id,value])=>[id,readColor(value)]))
  const parts:string[]=[]
  let last:Fill|undefined,lastId:string|undefined,lastPaint:Appearance|undefined
  let prefix=""
  let cursor=end,start=end
  if (source!==undefined) parts.push(source.slice(0,offset))
  for (const page of scenes(doc)) for (const item of page.objects) {
    const linked=item.links?.find(link=>from.has(link.styleId))
    if (item.type!=="vector" || !item.appearance) {
      if (linked) return
      continue
    }
    if (source!==undefined) {
      cursor=source.indexOf(marker,cursor)
      if (cursor<0) return
      cursor+=marker.length
    }
    if (!linked) continue
    const id=linked.styleId,rgba=from.get(id)!
    const layer=item.appearance.items[0]
    const path=linked.path
    if (item.links!.length!==1 || item.appearance.items.length!==1 ||
        !(layer instanceof Fill) || !(layer.paint instanceof SolidPaint) ||
        path.length!==3 || path[0]!=="layer" || path[1]!==layer.id || path[2]!=="color" ||
        layer.paint.color.toRgbaString()!==rgba) return
    if (!last || lastId!==id || layer.id!==last.id || layer.visible!==last.visible ||
        layer.blendMode!==last.blendMode || layer.opacity!==last.opacity || layer.rule!==last.rule) {
      const key=JSON.stringify([id,layer.id,layer.visible,layer.blendMode,layer.opacity,layer.rule])
      lastPaint=cache.get(key)
      if (!lastPaint) {
        lastPaint=new Appearance([layer.with({paint:palette.get(id)!})])
        cache.set(key,lastPaint)
      }
      last=layer
      lastId=id
      prefix='{"id":'+JSON.stringify(layer.id)+',"kind":"fill","visible":'+layer.visible+',"color":"'
    }
    if (source!==undefined) {
      // Only patch the encoded fill field, never an equal color in a
      // label, keyframe, override, or unlinked appearance.
      if (!source.startsWith(prefix+rgba+'"',cursor)) return
      parts.push(source.slice(start,cursor+prefix.length))
      parts.push(from.size===1?"\0":"\0"+id+"\0")
      start=cursor+prefix.length+rgba.length
    }
    items.push(item)
    paints.push(lastPaint!)
  }
  if (items.length<200) return
  if (source!==undefined) {
    if (source.includes(marker,cursor)) return
    parts.push(source.slice(start))
  }
  return {layout:parts.join(""),apply(){
    for (let i=0;i<items.length;i++) items[i].appearance=paints[i]
  }}
}

export function changeColors(doc:MagentaDocument,cmd:StyleAction,content:string,previous?:ColorSnapshot) {
  if (!doc.library || content.length<65536 || cmd.action!=="value" && cmd.action!=="connect" && cmd.action!=="theme") return
  // Use the ordinary publication and value checks on a detached library.
  const draft:MagentaDocument={format:"magenta",version:20,id:doc.id,name:doc.name,objects:[],assets:[],
    library:structuredClone(doc.library)}
  editStyles(draft,[],cmd)
  const library=draft.library!
  const old=doc.library
  const from=new Map<string,string>(),to=new Map<string,string>()
  for (const [i,before] of old.entries.entries()) {
    const after=library.entries[i]
    if (after?.id!==before.id || after.kind!==before.kind) return
    if (before.kind!=="color") {
      // Numeric bounds on a binding apply even to the inactive theme.
      if (!sameValue(before.light,after.light) || !sameValue(before.dark,after.dark) ||
          !sameValue(before[old.theme],after[library.theme])) return
      continue
    }
    const a=before[old.theme],b=after[library.theme]
    if (a===b) continue
    from.set(before.id,readColor(String(a)).toRgbaString())
    to.set(before.id,readColor(String(b)).toRgbaString())
  }
  if (!from.size) return
  const original=JSON.stringify(old)
  const marker=',"library":'
  const index=content.indexOf(marker)
  const offset=index+marker.length
  if (index<0 || !content.startsWith(original,offset) || content.includes("\0")) return
  const reuse=previous?.library===original && previous.colors.size===from.size &&
    [...from].every(([id,value])=>previous.colors.get(id)===value)
  const patch=replacements(doc,from,to,reuse?undefined:content,offset,offset+original.length)
  if (!patch) return
  const base=reuse?previous:{layout:{data:patch.layout},offset,library:original,colors:from}
  const next={...base,library:JSON.stringify(library),colors:to}
  const pair={base,next,content:colorContent(next)}
  patch.apply()
  doc.library=library
  return pair
}

export function replayColors(doc:MagentaDocument,from:ColorSnapshot,to:ColorSnapshot) {
  if (from.layout!==to.layout || JSON.stringify(doc.library)!==from.library) return false
  const patch=replacements(doc,from.colors,to.colors)
  if (!patch) return false
  patch.apply()
  doc.library=JSON.parse(to.library)
  return true
}
