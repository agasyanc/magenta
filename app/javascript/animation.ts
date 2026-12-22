import { Curve, EvaluationContext, Interpolator, PropertyAddress, Track } from "@agasyanc/palka/animation"
import { Property, ValueType } from "@agasyanc/palka/properties"
import { Color } from "@agasyanc/palka/color"
import { Point } from "@agasyanc/palka/geometry"
import { appearance, decodeAppearance, encodeAppearance, ink, modes, readColor } from "./appearance"
import type { MagentaDocument } from "./document"

type Item = MagentaDocument["objects"][number]
type Value = number | string | boolean
type Easing = "linear" | "hold" | "ease" | "easeIn" | "easeOut" | "easeInOut" | [number,number,number,number]
export type AnimationKey = { time:number, value:Value, easing?:Easing }
export type AnimationTrack = { path:string[], keys:AnimationKey[] }
export type Animated = { tracks?:AnimationTrack[] }

const unit = (n:number) => Math.min(1,Math.max(0,n))
const positive = (n:number) => Math.max(1e-6,n)
const natural = (n:number) => Math.max(0,n)
const rgba = new ValueType<string>("rgba", {mix:(from,to,t)=>{
  const a = readColor(from), b = readColor(to)
  const mix = (x:number,y:number) => x+(y-x)*unit(t)
  return new Color(Math.round(mix(a.r,b.r)),Math.round(mix(a.g,b.g)),Math.round(mix(a.b,b.b)),mix(a.alpha,b.alpha)).toRgbaString()
}})
type Field = {
  path:string[], value:Value, choices?:readonly string[],
  type:ValueType<Value>, normalize:(value:Value)=>Value, write:(v:Value)=>void
}

// Build bindings from the application's schema only. File paths are lookup keys,
// never property accessors. All setters target a private frame, including paints.
function bindings(source:Item, assets?:readonly string[], requested?:AnimationTrack[]) {
  const wants = (kind:string) => !requested || requested.some(t=>t.path[0]===kind)
  const nodes = requested && new Set(requested.filter(t=>t.path[0]==="node").map(t=>t.path[1]))
  const alphaOverrides:(()=>void)[] = []
  const fields = new Map<string,Field>()
  const pose = { x:0,y:0,pivotX:0,pivotY:0,rotation:0,scaleX:1,scaleY:1,shear:0,opacity:1,visible:true }
  function field(path:string[],value:Value,write:Field["write"],options?:readonly string[] | ((n:number)=>number) | "color") {
    const key = JSON.stringify(path)
    if (fields.has(key)) throw new Error("Duplicate animation target")
    const type = options==="color" ? rgba : typeof value==="number" ? ValueType.number :
      typeof value==="boolean" ? ValueType.boolean : ValueType.string
    const normalize = (v:Value) => {
      if (typeof v!==typeof value) throw new Error("Wrong keyframe type")
      if (typeof v==="number") {
        if (!Number.isFinite(v)) throw new Error("Invalid keyframe value")
        return typeof options==="function" ? options(v) : v
      }
      if (options==="color") readColor(String(v))
      if (Array.isArray(options) && !options.includes(v)) throw new Error("Invalid keyframe option")
      return v
    }
    fields.set(key,{path,value,write,normalize,type:type as ValueType<Value>,choices:Array.isArray(options)?options:undefined})
  }
  function props(target:object,path:string[]) {
    const data = target as Record<string,unknown>
    return (name:string,options?:Parameters<typeof field>[3],fallback?:Value)=>{
      const value = data[name] ?? fallback
      if (typeof value==="string" || typeof value==="number" || typeof value==="boolean")
        field([...path,name],value,v=>{ data[name]=v },options)
      if (options==="color" && typeof value==="string") {
        field([...path,"alpha"],readColor(value).alpha,v=>alphaOverrides.push(()=>{
          const c = readColor(String(data[name] ?? value))
          data[name] = new Color(c.r,c.g,c.b,Number(v)).toRgbaString()
        }),unit)
      }
    }
  }
  function point(path:string[],p:Point|undefined,write:(p:Point)=>void) {
    let current = p ?? new Point()
    for (const axis of ["x","y"] as const) field([...path,axis],current[axis],v=>{
      current = axis==="x" ? new Point(Number(v),current.y) : new Point(current.x,Number(v))
      write(current)
    })
  }
  const transform = props(pose,["transform"])
  for (const key of Object.keys(pose)) transform(key,key==="opacity" ? unit : undefined)
  const item = {...source}
  let finish = ()=>{}
  if (item.type==="vector") {
    if (wants("path") || wants("node")) item.paths = item.paths.map(path=>({...path,
      nodes:path.nodes.map(n=>nodes && !nodes.has(n.id!) ? n : {...n})}))
    props(item,[])("evenOdd",undefined,false)
    if (wants("path") || wants("node")) for (const path of item.paths) {
      if (path.id) props(path,["path",path.id])("closed")
      for (const node of path.nodes) {
        if (!node.id || (nodes && !nodes.has(node.id))) continue
        const base = ["node",node.id]
        for (const k of ["p","left","right"] as const) point([...base,k],node[k],p=>{ node[k]=p })
        props(node,base)("free",undefined,false)
      }
    }
    if (!wants("layer")) return {fields,item,pose,finish}
    const paints = structuredClone(encodeAppearance(appearance(item)))
    for (const layer of paints) {
      const base = ["layer",layer.id]
      const add = props(layer,base)
      add("visible")
      add("color","color")
      if ("blur" in layer) {
        add("x"); add("y"); add("blur",natural); add("type",["shadow","inner","blur"])
        continue
      }
      add("blendMode",modes)
      add("opacity",unit,1)
      if ("width" in layer) {
        add("width",positive); add("dashOffset"); add("miterLimit",n=>Math.max(1,n))
        add("cap",["round","butt","square"]); add("join",["round","bevel","miter"])
        add("position",["center","inside","outside"])
        layer.dash?.forEach((value,i)=>field([...base,"dash",String(i)],value,v=>{
          const dash = layer.dash!.slice()
          dash[i]=Number(v)
          layer.dash=dash
        },natural))
      }
      if ("gradient" in layer && layer.gradient) {
        const g = layer.gradient, prefix = [...base,"gradient"]
        const add = props(g,prefix)
        add("angle"); add("radius",positive)
        function coordinates(name:string,vector:object) {
          const component = props(vector,[...prefix,name])
          component("x"); component("y")
        }
        if (g.kind==="linear") {
          coordinates("start",g.start)
          coordinates("end",g.end)
        } else coordinates("center",g.center)
        for (const stop of g.stops) {
          const stopField = props(stop,[...prefix,"stop",stop.id])
          stopField("offset",unit); stopField("color","color")
        }
      }
      if ("texture" in layer && layer.texture) {
        const texture = layer.texture, prefix = [...base,"texture"]
        const add = props(texture,prefix)
        add("width",positive); add("height",positive)
        add("asset",assets)
        add("fit",["cover","contain","stretch","none"]); add("repeat",["repeat","repeat-x","repeat-y","no-repeat"])
        const matrix = props(texture.transform,[...prefix,"transform"])
        for (const key of ["a","b","c","d","tx","ty"]) matrix(key)
      }
    }
    finish = ()=>{
      for (const layer of paints) {
        if ("dash" in layer && layer.dash && !layer.dash.some(Boolean)) layer.dash=[]
      }
      item.appearance = decodeAppearance(paints)
    }
  } else {
    point(["center"],item.center,p=>{item.center=p})
    const add = props(item,[])
    add("width",positive); add("height",positive); add("rotation"); add("shear",undefined,0); add("flipY",undefined,false)
    if (item.type==="frame") { add("color","color"); add("clip") }
    if (item.type==="image") add("assetId",assets)
    if (item.type==="text") {
      add("align",["Left","Center","Right"]); add("column",positive); add("fixedHeight",positive)
      if (!item.runs) add("text")
      item.runs = item.runs?.map(run=>({...run}))
      for (const style of item.runs ?? [item]) {
        const styleField = props(style,style===item ? [] : ["run",style.id!])
        styleField("family",["Inter","NotoSerif"]); styleField("bold"); styleField("color","color",ink)
        styleField("size",positive); styleField("leading",positive); styleField("tracking")
      }
    }
  }
  return {fields,item,pose,finish:()=>{alphaOverrides.forEach(apply=>apply());finish()}}
}

export function animationProperties(item:Item,assets?:readonly string[]) {
  return Array.from(bindings(item,assets).fields.values(),({path,value,choices,type})=>({path,value,choices,type:type.id}))
}

function curve(easing?:Easing) {
  if (easing===undefined || easing==="hold") return undefined
  if (Array.isArray(easing) && easing.length===4 && easing.every(Number.isFinite)) return Curve.bezier(...easing)
  if (typeof easing==="string" && ["linear","ease","easeIn","easeOut","easeInOut"].includes(easing)) return Curve[easing]
  throw new Error("Invalid easing")
}

function compile(owner:string,field:Field,keys:AnimationKey[]) {
  const property = new Property(field.path.at(-1)!,field.type,(target:Field)=>target.value)
  const address = new PropertyAddress(owner,property,{path:field.path.slice(0,-1)})
  if (!Array.isArray(keys) || !keys.length) throw new Error("Missing keyframes")
  return new Track(address,keys.map(({time,value,easing})=>{
    if (!Number.isFinite(time) || time<0 || field.normalize(value)!==value) throw new Error("Invalid animation key")
    return {time,value,curve:curve(easing),interpolator:easing==="hold" ? Interpolator.step<Value>() : undefined}
  }))
}

export function validateTracks(item:Item,tracks:AnimationTrack[],assets:readonly string[]=[]) {
  if (!Array.isArray(tracks)) throw new Error("Invalid animation tracks")
  const {fields} = bindings(item,assets)
  return tracks.map(({path,keys})=>{
    const key = JSON.stringify(path)
    const field = fields.get(key)
    if (!field) throw new Error("Unknown or duplicate animation target")
    fields.delete(key)
    const track = compile(item.id,field,keys)
    const sorted = keys.map(({time,value,easing})=>easing===undefined ? {time,value} : {time,value,easing}).sort((a,b)=>a.time-b.time)
    for (const key of sorted) {
      if (Array.isArray(key.easing)) Object.freeze(key.easing)
      Object.freeze(key)
    }
    Object.freeze(sorted)
    Object.freeze(field.path)
    const record = Object.freeze({path:field.path,keys:sorted})
    compiled.set(record,track)
    return record
  })
}

export function pruneTracks(item:Item) {
  if (!item.tracks) return
  const {fields} = bindings(item,undefined,item.tracks)
  item.tracks = item.tracks.filter(t=>fields.has(JSON.stringify(t.path)))
  if (!item.tracks.length) delete item.tracks
}

// Cache only validated immutable records. A duplicate has a different owner.
const compiled = new WeakMap<AnimationTrack,Track<Field,Value>>()

export function sampleObject(source:Item,time:number) {
  const {fields,item,pose,finish} = bindings(source,undefined,source.tracks ?? [])
  const channels = (source.tracks ?? []).map(record=>{
    const {path,keys} = record
    const field = fields.get(JSON.stringify(path))
    if (!field) throw new Error("Missing animation target")
    const cached = compiled.get(record)
    const track = cached?.address.owner===item.id ? cached : compile(item.id,field,keys)
    return {field,track}
  })
  const frame = new EvaluationContext(time,channels.map(c=>c.track))
  for (const {field,track} of channels) field.write(field.normalize(frame.read(track.address,field)))
  finish()
  return {item,pose}
}
