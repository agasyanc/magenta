import { archiveColors, colorContent, type ColorSnapshot, type ColorCheckpoint } from "./color_history"
import { assetPayload } from "./binary_asset"
import { Point } from "@agasyanc/palka/geometry"
import type { MagentaDocument, ImageAsset } from "./document"
import type { Drawing } from "./files/merge"

// Repeated moves keep most of the serialized document identical. Share
// the JSON around coordinate pairs and keep exact IEEE-754 values per step.
// A raw NUL cannot occur in JSON, including escaped user text.
type Packed={layout:string,values:Float64Array,verticesOnly:boolean}
type Content=string|Packed|ColorSnapshot
export type VertexCheckpoint={base:Packed,next:Packed,changed:number[],content:string}
type StoredDrawing={content:Content,assets:ImageAsset[]}
type Entry=StoredDrawing & {expected?:StoredDrawing,selected?:string[],blocks?:string[],whole?:string[]}
export type Stored<T extends Drawing>=Omit<T,"content"|"expected"> & Entry

export function historyCodec() {
  let recent:string|undefined,packed:Content|undefined
  function encode(content:string):Content {
    if (content.length<65536 || content.includes("\0")) {
      recent=packed=undefined
      return content
    }
    if (content===recent && packed) return packed
    const values:number[]=[]
    let verticesOnly=true
    const layout=content.replace(/"x":(-?[\d.eE+-]+),"y":(-?[\d.eE+-]+)/g,(pair,x,y,offset)=>{
      const a=Number(x),b=Number(y)
      if (!Number.isFinite(a) || !Number.isFinite(b) || String(a)!==x || String(b)!==y) return pair
      if (!content.startsWith('"p":{',offset-5) || content[offset+pair.length]!=="}") verticesOnly=false
      values.push(a,b)
      return "\0"
    })
    recent=content
    if (values.length<1024) return packed=content
    const shared=packed && typeof packed!=="string" && !("colors" in packed) && packed.layout===layout ? packed.layout : layout
    return packed={layout:shared,values:new Float64Array(values),verticesOnly}
  }
  function decode(content:Content):string {
    if (typeof content==="string") return content
    if (content===packed && recent!==undefined) return recent
    let i=0
    if ("colors" in content) return colorContent(content)
    return content.layout.replace(/\0/g,()=>'"x":'+content.values[i++]+',"y":'+content.values[i++])
  }
  // Plain polygon transforms and whole-scene translations change only
  // coordinates. Match each serialized slot to its original owner before
  // applying the gesture. An unsupported layout uses normal serialization.
  function vertices(doc:MagentaDocument,source:string,translateAll=false):(()=>VertexCheckpoint|undefined)|undefined {
    if (doc.library || source.length<65536 || doc.book && (!translateAll || doc.book.pages.length!==1)) return
    // Resizing blocks changes dimensions as well as coordinates. Avoid
    // packing a large checkpoint only to reject it in coordinateSlots.
    if (!translateAll && doc.objects.some(item=>item.type!=="vector" || item.appearance)) return
    const previous=encode(source)
    if (typeof previous==="string" || "colors" in previous || !previous.verticesOnly && !translateAll) return
    const base=previous
    const slots=coordinateSlots(doc,base,translateAll)
    if (!slots) return
    return ()=>{
      const values=base.values.slice()
      const changed:number[]=[]
      let j=0,dirty=false,valid=true
      const put=(p:Point)=>{
        const k=base.verticesOnly ? j*2 : slots[j]
        j++
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) valid=false
        if (p.x!==values[k] || p.y!==values[k+1]) dirty=true
        values[k]=p.x
        values[k+1]=p.y
      }
      for (const [index,shape] of doc.objects.entries()) {
        dirty=false
        if (shape.type==="vector") {
          for (const path of shape.paths) for (const n of path.nodes) put(n.p)
        } else if (shape.type!=="group") put(shape.center)
        if (dirty) changed.push(index)
      }
      if (!valid || j!==(base.verticesOnly ? values.length/2 : slots.length)) return
      const next=changed.length ? {...base,values} : base
      return {base,next,changed,content:read(next)}
    }
  }
  function store<T extends Drawing & {expected?:Drawing}>(snapshot:T,
    pair?:VertexCheckpoint|ColorCheckpoint,structural=false):Stored<T> {
    const {content,expected,...state}=snapshot
    if (pair && "colors" in pair.next) {
      recent=pair.content
      packed=pair.next
    }
    // Import changes membership and mixed transforms change dimensions.
    // Coordinates alone cannot replay either edit. Keep the immutable JSON.
    if(structural){
      const base=content===recent && packed ? packed : content
      recent=packed=undefined
      return {...state,content:base,assets:snapshot.assets,expected}
    }
    return {...state,content:pair?.base ?? encode(content),assets:snapshot.assets,
      expected:expected && {assets:expected.assets,content:pair?.next ?? encode(expected.content)}}
  }
  function read(content:Content) {
    recent=decode(content)
    packed=typeof content==="string" ? undefined : content
    return recent
  }
  function colors(content:string) {
    return content===recent && packed && typeof packed!=="string" && "colors" in packed ? packed : undefined
  }
  function leaveDocument() {
    if (packed && typeof packed!=="string" && "colors" in packed) archiveColors(packed)
    recent=packed=undefined
  }
  return {store,read,decode,encode,vertices,colors,leaveDocument}
}

// Match structured coordinates in the same order for capture and replay.
function coordinateSlots(doc:MagentaDocument,base:Packed,translateAll:boolean) {
  const slots:number[]=[]
  let cursor=0,offset=0
  function slot(key:"p"|"center"|"any") {
    if (base.verticesOnly) {
      const index=offset
      offset+=2
      return key==="p" ? index : -1
    }
    while (offset<base.values.length) {
      const pos=base.layout.indexOf("\0",cursor)
      cursor=pos+1
      const index=offset
      offset+=2
      // Other pairs, such as a shadow offset or relative tangent,
      // stay in the snapshot at their original values.
      const kind=base.layout.startsWith('"p":{',pos-5) ? "p" :
        base.layout.startsWith('"center":{',pos-10) ? "center" : undefined
      if (kind) return kind===key || key==="any" ? index : -1
    }
    return -1
  }
  function match(p:Point,key:"p"|"center") {
    const i=slot(key)
    if (i<0 || p.x!==base.values[i] || p.y!==base.values[i+1]) return false
    if (!base.verticesOnly) slots.push(i)
    return true
  }
  for (const shape of doc.objects) {
    if (shape.tracks || shape.parentId && !translateAll) return
    if (shape.type==="group") {
      if (!translateAll || shape.instanceOf || shape.component || shape.vectorEffect || shape.operation) return
    } else if (shape.type!=="vector") {
      if (!translateAll || shape.type==="frame" && shape.layout || !match(shape.center,"center")) return
    } else {
      if (shape.primitive || !translateAll && shape.appearance) return
      for (const path of shape.paths) for (const n of path.nodes) {
        if (!translateAll && (n.left || n.right) || !match(n.p,"p")) return
      }
    }
  }
  if (!base.verticesOnly && slot("any")>=0) return
  if (offset!==base.values.length) return
  return slots
}

// Only local whole-scene keyboard translations may use the mixed layout.
// Verify untouched pairs before writing anything, including relative handles
// and filter offsets. Read saved doubles to avoid accumulating rounding error.
export function restoreVertices(doc:MagentaDocument,from:Content,to:Content,changed?:number[],translation=false) {
  if (typeof from==="string" || typeof to==="string" || "colors" in from || "colors" in to || from.layout!==to.layout ||
      from.values.length!==to.values.length || doc.library ||
      doc.book && (!translation || doc.book.pages.length!==1) ||
      !translation && (!from.verticesOnly || !to.verticesOnly)) return false
  const slots=coordinateSlots(doc,from,translation)
  if (!slots) return false
  if (!from.verticesOnly) {
    let j=0
    for (let i=0;i<from.values.length;i+=2) {
      if (slots[j]===i) { j++; continue }
      if (from.values[i]!==to.values[i] || from.values[i+1]!==to.values[i+1]) return false
    }
  }
  let cursor=0,dirty=false
  const read=(p:Point)=>{
    const k=from.verticesOnly ? cursor*2 : slots[cursor]
    cursor++
    const x=to.values[k],y=to.values[k+1]
    if (p.x===x && p.y===y) return p
    dirty=true
    return new Point(x,y)
  }
  for (const [index,item] of doc.objects.entries()) {
    dirty=false
    if (item.type==="vector") {
      for (const path of item.paths) for (const node of path.nodes) node.p=read(node.p)
    } else if (item.type!=="group") item.center=read(item.center)
    if (dirty) changed?.push(index)
  }
  return true
}

// Keep immutable encoded data shared even across independently opened files.
// IDs belong to each document and must never be reassigned during interning.
export function shareAssets(assets:ImageAsset[], sources:Iterable<ImageAsset[]>) {
  if (!assets.length) return
  const pool=new Map<string,string>()
  for (const list of sources) for (const asset of list) {
    const data=assetPayload(asset)
    if (typeof data==="string") pool.set(data,data)
  }
  for (const [i,asset] of assets.entries()) {
    const key=assetPayload(asset)
    if (typeof key!=="string") continue
    const data=pool.get(key)
    if (data!==undefined) assets[i]={id:asset.id,data}
    else pool.set(key,key)
  }
}

// Charge each distinct payload once across both sides of collaborative
// checkpoints. Base64 uses one byte per character. Budget UTF-16 for JSON.
export function trimHistory(undo:Entry[],redo:Entry[],budget=64*1024*1024) {
  const strings=new Set<string | Uint8Array>()
  const lists=new Set<ImageAsset[]>()
  const arrays=new Set<Float64Array>()
  const palettes=new Set<ColorSnapshot["colors"]>()
  function charge(snapshot:StoredDrawing) {
    const {content,assets}=snapshot
    const text=typeof content==="string" ? content : "colors" in content ? content.layout.data : content.layout
    if (!strings.has(text)) { strings.add(text); budget-=typeof text==="string" ? text.length*2 : text.byteLength }
    if (typeof content!=="string" && "colors" in content) {
      if (!palettes.has(content.colors)) {
        palettes.add(content.colors)
        for (const [id,value] of content.colors) budget-=2*(id.length+value.length)
      }
      if (!strings.has(content.library)) { strings.add(content.library); budget-=content.library.length*2 }
    } else if (typeof content!=="string" && !arrays.has(content.values)) {
      arrays.add(content.values)
      budget-=content.values.byteLength
    }
    if (lists.has(assets)) return
    lists.add(assets)
    for (const asset of assets) {
      const data=assetPayload(asset)
      if (strings.has(data)) continue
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
      budget-=8*((entry.blocks?.length ?? 0)+(entry.whole?.length ?? 0))
      if (entry.selected) for (const key of entry.selected) budget-=8+key.length*2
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
