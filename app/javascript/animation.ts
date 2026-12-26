import { maxWidthFactor } from "./width_profile"
import { presets, clampIntensity } from "./envelope_presets"
import { blendDefaults, distributionValue, isEnvelope, effectFields, effectValue } from "./vector_effects"
import { parameters, clampParameter, generate, basisOf } from "./primitives"
import { easingCurve, motionHeading, spatialPosition, type MotionHandles } from "./motion"
import { axes, axisValue, type Axis } from "./type_style"
import { EvaluationContext, Interpolator, PropertyAddress, Track } from "@agasyanc/palka/animation"
import { Property, ValueType } from "@agasyanc/palka/properties"
import { Color } from "@agasyanc/palka/color"
import { Point } from "@agasyanc/palka/geometry"
import { appearance, decodeAppearance, encodeAppearance, ink, layers, modes, readColor } from "./appearance"
import { isTexture } from "./texture"
import type { MagentaDocument, TextObject, VectorObject } from "./document"

type Item = MagentaDocument["objects"][number]
type Value = number | string | boolean
type Easing = "linear" | "hold" | "ease" | "easeIn" | "easeOut" | "easeInOut" | [number,number,number,number]
export type AnimationKey = { time:number, value:Value, easing?:Easing, motion?:MotionHandles }
export type AnimationTrack = { path:string[], keys:AnimationKey[] }
export type Animated = { tracks?:AnimationTrack[], autoOrient?:boolean }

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

export const initialPose = { x:0,y:0,pivotX:0,pivotY:0,rotation:0,scaleX:1,scaleY:1,shear:0,opacity:1,visible:true }
export type Pose = typeof initialPose

// Build bindings from the application's schema only. File paths are lookup keys,
// never property accessors. All setters target a private frame, including paints.
function bindings(source:Item, assets?:readonly string[], requested?:AnimationTrack[]) {
  const wants = (kind:string) => !requested || requested.some(t=>t.path[0]===kind)
  const nodes = requested && new Set(requested.filter(t=>t.path[0]==="node").map(t=>t.path[1]))
  const alphaOverrides:(()=>void)[] = []
  const fields = new Map<string,Field>()
  const pose = { ...initialPose }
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
    if (item.primitive && wants("primitive")) {
      const spec=item.primitive={...item.primitive}
      for (const key of parameters(spec)) props(spec,["primitive"])(key,v=>clampParameter(key,v))
    }
    if (wants("path") || wants("node")) item.paths = item.paths.map(path=>({...path,
      nodes:path.nodes.map(n=>nodes && !nodes.has(n.id!) ? n : {...n})}))
    if (wants("widthPoint")) item.paths=item.paths.map(path=>{
      if (!path.widths) return path
      const widths=path.widths.map(point=>{
        const copy={...point}
        const add=props(copy,["widthPoint",point.id])
        add("at",unit)
        for (const side of ["left","right"] as const) add(side,n=>Math.max(0,Math.min(maxWidthFactor,n)))
        return copy
      })
      return {...path,widths}
    })
    props(item,[])("evenOdd",undefined,false)
    if (wants("path") || wants("node")) for (const path of item.paths) {
      if (path.id) props(path,["path",path.id])("closed")
      for (const node of path.nodes) {
        if (!node.id || (nodes && !nodes.has(node.id))) continue
        const base = ["node",node.id]
        for (const k of ["p","left","right"] as const) point([...base,k],node[k],p=>{ node[k]=p })
        props(node,base)("free",undefined,false)
        props(node,base)("radius",natural,0)
        props(node,base)("smoothing",unit,0)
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
    if (item.type==="group") {
      if (item.vectorEffect && wants("vectorEffect")) {
        const effect=item.vectorEffect={...item.vectorEffect}
        const add=props(effect,["vectorEffect"])
        if (effect.kind==="blend") {
          add("alignToPath",undefined,false)
          for (const k of Object.keys(blendDefaults) as (keyof typeof blendDefaults)[])
            add(k,typeof blendDefaults[k]==="boolean" ? undefined : v=>distributionValue(k,v),blendDefaults[k])
        }
        if (isEnvelope(effect)) {
          add("preset",presets,"None")
          add("intensity",clampIntensity,0)
        }
        for (const key of effectFields(effect)) add(key,v=>effectValue(key,v),0)
      }
      return {fields,item,pose,finish}
    }
    point(["center"],item.center,p=>{item.center=p})
    const add = props(item,[])
    if (item.type!=="text") { add("width",positive); add("height",positive) }
    add("rotation"); add("shear",undefined,0); add("flipY",undefined,false)
    if (item.type==="frame") {
      add("color","color"); add("clip")
      // The clock consumes this channel before drawing the children.
      field(["timeRemap"],0,()=>{},natural)
    }
    if (item.type==="image") add("assetId",assets)
    if (item.type==="text") {
      add("align",["Left","Center","Right"])
      add("vertical",["Top","Middle","Bottom"],"Top")
      // Text dimensions constrain paragraph layout. Scale remains a transform.
      field(["width"],item.width,v=>{item.column=Number(v)},positive)
      field(["height"],item.height,v=>{item.fixedHeight=Number(v); item.column ??= item.width},positive)
      add("column",positive); add("fixedHeight",positive)
      let sizing:string|undefined
      field(["sizing"],item.fixedHeight ? "fixed" : item.column ? "height" : "width",v=>{sizing=String(v)},["width","height","fixed"])
      finish=()=>{
        if (sizing==="width") item.column=undefined
        else if (sizing) item.column ??= item.width
        if (sizing==="fixed") item.fixedHeight ??= item.height
        else if (sizing) item.fixedHeight=undefined
      }
      if (!item.runs) add("text")
      item.runs = item.runs?.map(run=>({...run}))
      for (const style of item.runs ?? [item]) {
        const styleField = props(style,style===item ? [] : ["run",style.id!])
        styleField("family",["Inter","NotoSerif"]); styleField("bold"); styleField("color","color",ink)
        styleField("italic",undefined,false)
        styleField("kerning",undefined,true)
        styleField("ligatures",undefined,true)
        for (const axis of Object.keys(axes) as Axis[]) {
          const {min,max} = axes[axis]
          styleField(axis,n=>Math.max(min,Math.min(max,n)),axisValue(style,axis))
        }
        styleField("size",positive); styleField("leading",positive); styleField("tracking")
      }
    }
  }
  return {fields,item,pose,finish:()=>{alphaOverrides.forEach(apply=>apply());finish()}}
}

// Paint topology is discrete. Individual properties keep their existing paths
// and interpolate only where the corresponding layer or stop exists.
export function readPaintKey(value:Value) {
  if (typeof value !== "string") throw new Error("Invalid appearance key")
  return decodeAppearance(JSON.parse(value))
}

function schema(item: Item, assets?: readonly string[], tracks = item.tracks, requested?: AnimationTrack[]) {
  const {fields} = bindings(item,assets,requested)
  const layout = tracks?.find(t=>t.path[0]==="appearance")
  if (item.type !== "vector" || !layout) return fields
  const path = ["appearance"]
  fields.set(JSON.stringify(path), {path,value:JSON.stringify(encodeAppearance(appearance(item))),
    type:ValueType.string as ValueType<Value>, normalize:v=>v,write:()=>{}})
  for (const key of layout.keys) {
    const stack = readPaintKey(key.value)
    for (const layer of layers(stack)) {
      if (assets && isTexture(layer.paint) && !assets.includes(layer.paint.asset)) throw new Error("Missing texture asset")
    }
    for (const [id,f] of paintFields({...item,appearance:stack},assets)) {
      if (!fields.has(id)) fields.set(id,f)
    }
  }
  return fields
}

function paintFields(item:VectorObject, assets?:readonly string[]) {
  const {fields} = bindings(item,assets,[{path:["layer"],keys:[]}])
  return [...fields].filter(([,f])=>f.path[0]==="layer")
}

export function paintChanges(before:VectorObject, after:VectorObject) {
  const previous = new Map(paintFields(before))
  const next = new Map(paintFields(after))
  const order = (shape:VectorObject)=>appearance(shape).items.map(layer=>layer.id)
  const changes: {path:string[],initial:Value,value:Value}[] = []
  if (previous.size !== next.size || [...next.keys()].some(id=>!previous.has(id)) ||
      JSON.stringify(order(before)) !== JSON.stringify(order(after))) {
    changes.push({path:["appearance"],initial:JSON.stringify(encodeAppearance(appearance(before))),
      value:JSON.stringify(encodeAppearance(appearance(after)))})
  }
  for (const [id,{path,value}] of next) {
    const initial = previous.get(id)?.value
    if (initial === undefined || initial === value) continue
    if (path.at(-1)==="color") {
      const a = readColor(String(initial)), b = readColor(String(value))
      if (a.r===b.r && a.g===b.g && a.b===b.b) continue
    }
    changes.push({path,initial,value})
  }
  return changes
}

export function textChanges(before:TextObject,after:TextObject) {
  const initial = bindings(before).fields
  const changes:{path:string[],initial:Value,value:Value}[] = []
  for (const [id,field] of bindings(after).fields) {
    const {path,value} = field
    const key = path[0]
    const old = initial.get(id)?.value
    if (old===undefined || old===value || ["center","column","fixedHeight"].includes(key)) continue
    if (key==="width" && after.column===undefined || key==="height" && after.fixedHeight===undefined) continue
    if (key==="sizing" && value!=="width" && before.fixedHeight===undefined &&
        !before.tracks?.some(t=>t.path[0]==="sizing") &&
        (before.width!==after.width || before.height!==after.height)) continue
    if (path.at(-1)==="weight" && before.weight===undefined && after.weight===undefined && !before.runs) continue
    if (path.at(-1)==="color") {
      const a=readColor(String(old)), b=readColor(String(value))
      if (a.r===b.r && a.g===b.g && a.b===b.b) continue
    }
    changes.push({path,initial:old,value})
  }
  return changes
}

function paintAt(source: Item, time: number) {
  const layout = source.tracks?.find(t=>t.path[0]==="appearance")
  if (!layout || source.type !== "vector") return source
  const key = layout.keys.slice().reverse().find(k=>k.time<=time)
  return key ? {...source,appearance:readPaintKey(key.value)} : source
}

export function animationProperties(item:Item,assets?:readonly string[]) {
  return Array.from(schema(item,assets).values(),({path,value,choices,type})=>({path,value,choices,type:type.id}))
}

export function propertyAt(item: Item, path: string[], time: number) {
  const id = JSON.stringify(path)
  const record = item.tracks?.find(t => JSON.stringify(t.path) === id)
  if (item.tracks && path[0]==="transform" && (path[1]==="x" || path[1]==="y")) {
    const position = spatialPosition(item.tracks,time)
    if (position) return position[path[1]]
  }
  const current = paintAt(item,time)
  if (path[0] === "appearance" && current.type === "vector") return JSON.stringify(encodeAppearance(appearance(current)))
  const field = bindings(current, undefined, record ? [record] : undefined).fields.get(id) ?? schema(item).get(id)
  if (!field) throw new Error("Missing animation target")
  if (!record) return field.value
  const cached = compiled.get(record)
  const track = cached?.address.owner === item.id ? cached : compile(item.id, field, record.keys)
  return field.normalize(new EvaluationContext(time, [track]).read(track.address, field))
}

function compile(owner:string,field:Field,keys:AnimationKey[]) {
  const property = new Property(field.path.at(-1)!,field.type,(target:Field)=>target.value)
  const address = new PropertyAddress(owner,property,{path:field.path.slice(0,-1)})
  if (!Array.isArray(keys) || !keys.length) throw new Error("Missing keyframes")
  return new Track(address,keys.map(({time,value,easing})=>{
    if (!Number.isFinite(time) || time<0 || field.normalize(value)!==value) throw new Error("Invalid animation key")
    return {time,value,curve:easingCurve(easing),interpolator:easing==="hold" ? Interpolator.step<Value>() : undefined}
  }))
}

export function validateTracks(item:Item,tracks:AnimationTrack[],assets:readonly string[]=[]) {
  if (!Array.isArray(tracks)) throw new Error("Invalid animation tracks")
  const fields = schema(item,assets,tracks)
  return tracks.map(({path,keys})=>{
    const key = JSON.stringify(path)
    const field = fields.get(key)
    if (!field) throw new Error("Unknown or duplicate animation target")
    fields.delete(key)
    const track = compile(item.id,field,keys)
    const sorted = keys.map(({time,value,easing,motion})=>{
      const key:AnimationKey = {time,value}
      if (easing!==undefined) key.easing = easing
      if (motion!==undefined) {
        if (path[0]!=="transform" || path[1]!=="x" || !Array.isArray(motion) ||
          motion.length!==4 || !motion.every(Number.isFinite)) throw new Error("Invalid motion handles")
        key.motion = motion
        Object.freeze(motion)
      }
      return key
    }).sort((a,b)=>a.time-b.time)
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
  const fields = schema(item,undefined,item.tracks,item.tracks)
  item.tracks = item.tracks.filter(t=>fields.has(JSON.stringify(t.path)))
  if (!item.tracks.length) delete item.tracks
}

// Cache only validated immutable records. A duplicate has a different owner.
const compiled = new WeakMap<AnimationTrack,Track<Field,Value>>()

export function remapSampler(owner:string,record:AnimationTrack) {
  const cached = compiled.get(record)
  const track = cached?.address.owner===owner ? cached : compile(owner,{
    path:["timeRemap"],value:0,type:ValueType.number as ValueType<Value>,
    normalize:v=>v,write:()=>{}
  },record.keys)
  return (time:number)=>Number(track.sample(time))
}

export function sampleObject(source:Item,time:number) {
  const {fields,item,pose,finish} = bindings(paintAt(source,time),undefined,source.tracks ?? [])
  const channels = (source.tracks ?? []).filter(record=>record.path[0]!=="appearance" && record.path[0]!=="timeRemap" &&
    (record.path[0]!=="layer" || fields.has(JSON.stringify(record.path)))).map(record=>{
    const {path,keys} = record
    const field = fields.get(JSON.stringify(path))
    if (!field) throw new Error("Missing animation target")
    const cached = compiled.get(record)
    const track = cached?.address.owner===item.id ? cached : compile(item.id,field,keys)
    return {field,track}
  })
  const frame = new EvaluationContext(time,channels.map(c=>c.track))
  for (const {field,track} of channels) field.write(field.normalize(frame.read(track.address,field)))
  const position = source.tracks && spatialPosition(source.tracks,time)
  if (position) { pose.x = position.x; pose.y = position.y }
  const heading = source.autoOrient && source.tracks ? motionHeading(source.tracks,time) : 0
  pose.rotation += heading
  finish()
  if (item.type==="vector" && source.tracks?.some(t=>t.path[0]==="widthPoint")) {
    for (const path of item.paths) if (path.widths) {
      if (path.closed) for (const p of path.widths) if (p.at===1) p.at=0
      path.widths.sort((a,b)=>a.at-b.at)
    }
  }
  if (source.type==="vector" && item.type==="vector" && item.primitive && item.primitive!==source.primitive) {
    const basis=basisOf(source)
    if (basis) {
      const generated=generate(item.primitive,basis,item.paths)
      for (const [i,path] of generated.entries()) for (const [j,n] of path.nodes.entries()) {
        const original=source.paths[i]?.nodes[j],edited=item.paths[i]?.nodes[j]
        if (original && edited && original!==edited) {
          n.p=n.p.add(edited.p.subtract(original.p))
          n.free=edited.free
          for (const side of ["left","right"] as const) {
            if (edited[side] && edited[side]!==original[side])
              n[side]=(n[side] ?? new Point()).add(edited[side].subtract(original[side] ?? new Point()))
          }
        }
      }
      item.paths=generated
    }
  }
  return {item,pose,heading}
}

// Reuse the paint channel schema for static instance values. An animated
// appearance can omit a layer or stop for part of its timeline.
export function patchPaint(source:VectorObject,changes:readonly {path:string[],value:Value}[]) {
  const {item,fields,finish}=bindings(source,undefined,[{path:["layer"],keys:[]}])
  for (const {path,value} of changes) {
    const field=fields.get(JSON.stringify(path))
    if (field) field.write(field.normalize(value))
  }
  finish()
  return (item as VectorObject).appearance!
}
