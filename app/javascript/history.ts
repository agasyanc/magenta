import { Point } from "@agasyanc/palka/geometry"
import type { MagentaDocument, ImageAsset } from "./document"
import type { Drawing } from "./files/merge"

// Repeated moves keep most of the serialized document identical. Share
// the JSON around coordinate pairs and keep exact IEEE-754 values per step.
// A raw NUL cannot occur in JSON, including escaped user text.
type Packed={layout:string,values:Float64Array,verticesOnly:boolean}
type Content=string|Packed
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
    const shared=packed && typeof packed!=="string" && packed.layout===layout ? packed.layout : layout
    return packed={layout:shared,values:new Float64Array(values),verticesOnly}
  }
  function decode(content:Content):string {
    if (typeof content==="string") return content
    if (content===packed && recent!==undefined) return recent
    let i=0
    return content.layout.replace(/\0/g,()=>'"x":'+content.values[i++]+',"y":'+content.values[i++])
  }
  // Plain polygon transforms and whole-scene translations change only
  // coordinates. Match each serialized slot to its original owner before
  // applying the gesture. An unsupported layout uses normal serialization.
  function vertices(doc:MagentaDocument,source:string,translateAll=false):(()=>VertexCheckpoint|undefined)|undefined {
    if (doc.library || source.length<65536 || doc.book && (!translateAll || doc.book.pages.length!==1)) return
    const previous=encode(source)
    if (typeof previous==="string" || !previous.verticesOnly && !translateAll) return
    const base=previous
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
    return ()=>{
      const values=base.values.slice()
      const changed:number[]=[]
      let j=0,dirty=false,valid=true
      function put(p:Point) {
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
    pair?:VertexCheckpoint):Stored<T> {
    const {content,expected,...state}=snapshot
    return {...state,content:pair?.base ?? encode(content),assets:snapshot.assets,
      expected:expected && {assets:expected.assets,content:pair?.next ?? encode(expected.content)}}
  }
  function read(content:Content) {
    recent=decode(content)
    packed=content
    return recent
  }
  return {store,read,decode,encode,vertices}
}

// Only replay coordinates directly when both snapshots have the same
// structure and every pair maps, in order, to an unmodified polygon vertex.
// More complex documents and collaborative merges use normal deserialization.
export function restoreVertices(doc:MagentaDocument,from:Content,to:Content) {
  if (typeof from==="string" || typeof to==="string" || !from.verticesOnly || !to.verticesOnly || from.layout!==to.layout || doc.book || doc.library) return false
  let i=0
  for (const shape of doc.objects) {
    if (shape.type!=="vector" || shape.appearance || shape.tracks || shape.primitive) return false
    for (const path of shape.paths) for (const n of path.nodes) {
      if (n.left || n.right || n.p.x!==from.values[i++] || n.p.y!==from.values[i++]) return false
    }
  }
  if (i!==from.values.length || i!==to.values.length) return false
  i=0
  for (const shape of doc.objects) if (shape.type==="vector") {
    for (const path of shape.paths) for (const n of path.nodes) n.p=new Point(to.values[i++],to.values[i++])
  }
  return true
}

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
  const arrays=new Set<Float64Array>()
  function charge(snapshot:StoredDrawing) {
    const {content,assets}=snapshot
    const text=typeof content==="string" ? content : content.layout
    if (!strings.has(text)) { strings.add(text); budget-=text.length*2 }
    if (typeof content!=="string" && !arrays.has(content.values)) {
      arrays.add(content.values)
      budget-=content.values.byteLength
    }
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
