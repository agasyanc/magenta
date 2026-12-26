import type { Preset } from "./envelope_presets"
import { envelope, envelopeBounds, meshFields, regularMesh, validMesh, type MeshField } from "./envelope"
import { Matrix, Point } from "@agasyanc/palka/geometry"
import type { GroupObject } from "./document"
import { bounds } from "./selection"

// Keep deeply nested repetitions bounded in both raster and SVG output.
export const maxMultiplicity=1024
export const effectNames={blend:"Blend",surfaceEnvelope:"Envelope Distort",envelope:"Envelope Distort",offset:"Offset Path",outline:"Outline Stroke",mirror:"Mirror",radial:"Radial",repeat:"Repeat"}
export type EffectKind=keyof typeof effectNames
const fields={
  blend:["steps","x1","y1","x2","y2"],
  surfaceEnvelope:[],envelope:[],offset:["distance"],outline:["width"],mirror:["angle","axis"],
  radial:["count","sweep","x","y"],repeat:["count","x","y"]
} as const
export type EffectField=typeof fields[EffectKind][number] | MeshField
export const blendDefaults={reverseSpine:false,rotationOffset:0,byDistance:false,spacing:50,easeX1:1/3,easeY1:1/3,easeX2:2/3,easeY2:2/3}
export type Distribution=Partial<typeof blendDefaults>
export type VectorEffect=Distribution & {kind:EffectKind,alignToPath?:boolean,rows?:number,columns?:number,preset?:Preset,intensity?:number} & Partial<Record<EffectField,number>>
export function effectFields(effect:VectorEffect):readonly EffectField[] { return isEnvelope(effect) ? meshFields(effect) : fields[effect.kind] }
export function effectValue(field:EffectField,n:number) {
  if (field==="steps") return Math.min(128,Math.max(1,Math.round(n)))
  if (field==="count") return Math.min(128,Math.max(2,Math.round(n)))
  const limit=field==="angle" || field==="sweep" ? 360 : 1e6
  return Math.min(limit,Math.max(field==="width" ? 0 : -limit,n))
}
export function distributionValue(field:keyof Distribution,n:number) {
  if (field==="rotationOffset") return Math.max(-360,Math.min(360,n))
  return field==="spacing" ? Math.max(.01,Math.min(1e6,n)) : Math.max(0,Math.min(1,n))
}
export function validEffect(e:VectorEffect) {
  if (isEnvelope(e)) return validMesh(e)
  return e && typeof e.kind==="string" && Object.hasOwn(fields,e.kind) &&
    (!("alignToPath" in e) || e.kind==="blend" && typeof e.alignToPath==="boolean") &&
    Object.keys(e).every(k=>{
      if (k==="kind" || k==="alignToPath" || effectFields(e).includes(k as EffectField)) return true
      if (e.kind!=="blend" || !Object.hasOwn(blendDefaults,k)) return false
      const field=k as keyof Distribution,value=e[field]
      return typeof blendDefaults[field]==="boolean" ? typeof value==="boolean" :
        typeof value==="number" && Number.isFinite(value) && value===distributionValue(field,value)
    }) &&
    effectFields(e).every(k=>Number.isFinite(e[k]) && e[k]===effectValue(k,e[k]!))
}
export function isEnvelope(effect?:VectorEffect) {
  return effect?.kind==="envelope" || effect?.kind==="surfaceEnvelope"
}
export function pathEffect(effect?:VectorEffect) {
  return effect?.kind==="envelope" || effect?.kind==="offset" || effect?.kind==="outline"
}
export function newEffect(kind:EffectKind,width:number,height:number):VectorEffect {
  const step=Math.min(1e6,width+20)
  switch (kind) {
    case "blend": return {kind,steps:6,x1:0,y1:0,x2:0,y2:0}
    case "surfaceEnvelope":
    case "envelope": return regularMesh(kind)
    case "offset": return {kind,distance:10}
    case "outline": return {kind,width:0}
    case "mirror": return {kind,angle:90,axis:step/2}
    case "radial": return {kind,x:0,y:Math.min(1e6,Math.max(width,height)+20),sweep:360,count:6}
    case "repeat": return {kind,x:step,y:0,count:4}
  }
}

export function effectFrame(group:GroupObject,points:Point[]) {
  const axes=Matrix.rotation(group.rotation).multiply(new Matrix(1,0,group.shear ?? 0,1)).scale(1,group.flipY ? -1 : 1)
  const inverse=axes.inverted()
  const {center,width,height}=bounds(points.map(p=>inverse.transformPoint(p)))
  return {frame:axes.translate(center.x,center.y),width,height}
}

// Distances are local to the group. The source, not the generated bounds,
// is the reference for the pivot so that a move translates all copies.
export function copyTransforms(group:GroupObject,points:Point[]) {
  const e=group.vectorEffect
  if (!e || e.kind==="blend" || e.kind==="surfaceEnvelope" || pathEffect(e) || !points.length) return []
  const {angle=0,axis=0,x=0,y=0,count=2,sweep=360}=e
  const {frame}=effectFrame(group,points)
  const back=frame.inverted()
  const rad=Math.PI/180
  if (e.kind==="mirror") {
    const mirror=frame.rotate((angle-90)*rad).translate(2*axis,0).scale(-1,1).rotate((90-angle)*rad)
    return [mirror.multiply(back)]
  }
  return Array.from({length:count-1},(_,i)=>{
    const step=i+1
    const copy=e.kind==="repeat" ? frame.translate(step*x,step*y) :
      frame.translate(x,y).rotate(sweep*rad*step/count).translate(-x,-y)
    return copy.multiply(back)
  })
}

export function scaleEffect(effect:VectorEffect,sx:number,sy:number) {
  if (Math.abs(sx-1)<1e-9 && Math.abs(sy-1)<1e-9) return effect
  const scaled={...effect}
  for (const field of effectFields(effect)) {
    if (field==="steps" || field==="count" || field==="angle" || field==="sweep") continue
    const angle=(effect.angle ?? 90)*Math.PI/180
    const factor=field.startsWith("x") ? sx : field.startsWith("y") ? sy : field==="axis" ?
      Math.hypot(sx*Math.sin(angle),sy*Math.cos(angle)) : Math.sqrt(sx*sy)
    if (effect[field]===undefined) continue
    scaled[field]=effectValue(field,effect[field]!*factor)
  }
  return scaled
}

export function effectBounds(group:GroupObject,points:Point[],strokePad:number) {
  const e=group.vectorEffect!
  if (isEnvelope(e)) return envelopeBounds(envelope(e,effectFrame(group,points)))
  const rect=bounds(points.map(p=>p.rotate(-group.rotation)))
  const pad=e.kind==="offset" ? Math.max(0,e.distance!) : e.kind==="outline" ? strokePad : 0
  if (pad) {
    const outline=rect.expanded(pad)
    return [outline.a,outline.b,outline.c,outline.d].map(p=>p.rotate(group.rotation))
  }
  const copies=copyTransforms(group,points)
  if (!copies.length) return points
  const corners=[rect.a,rect.b,rect.c,rect.d].map(p=>p.rotate(group.rotation))
  return points.concat(copies.flatMap(m=>corners.map(p=>m.transformPoint(p))))
}
