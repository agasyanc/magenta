import { Appearance, Fill, Stroke } from "@agasyanc/palka/appearance"
import { SolidPaint, type Paint } from "@agasyanc/palka/paint"
import { Color } from "@agasyanc/palka/color"
import { appearance, layers } from "./appearance"
import { effects } from "./effects"
import { isRamp, sample, decodeGradient, encodeGradient } from "./gradients"
import { EditorStroke, strokeSettings } from "./strokes"
import type { VectorObject } from "./document"

function interpolatePaint(a:Paint,b:Paint,t:number) {
  const mix=(x:number,y:number)=>x+(y-x)*t
  const color=(x:Color,y:Color)=>new Color(Math.round(mix(x.r,y.r)),Math.round(mix(x.g,y.g)),
    Math.round(mix(x.b,y.b)),mix(x.alpha,y.alpha))
  if (a instanceof SolidPaint && b instanceof SolidPaint) return new SolidPaint(color(a.color,b.color))
  const near=t<.5 ? a : b
  if (!(isRamp(a) || a instanceof SolidPaint) || !(isRamp(b) || b instanceof SolidPaint)) return near
  const ramp=isRamp(near) ? near : isRamp(a) ? a : isRamp(b) ? b : undefined
  if (!ramp) return near
  const offsets=[...new Set([a,b].flatMap(p=>isRamp(p) ? p.stops.map(s=>s.offset) : []))].sort((x,y)=>x-y)
  const stops=offsets.map((offset,i)=>({
    id:"stop"+i,offset,color:color(isRamp(a) ? sample(a,offset) : a.color,
      isRamp(b) ? sample(b,offset) : b.color).toRgbaString()
  }))
  const data={...encodeGradient(ramp),stops}
  const point=(p:{x:number,y:number},q:{x:number,y:number})=>({x:mix(p.x,q.x),y:mix(p.y,q.y)})
  if (isRamp(a) && isRamp(b)) {
    if (data.kind==="linear" && a.kind==="linear" && b.kind==="linear") {
      const start=point(a.start,b.start),end=point(a.end,b.end)
      if (start.x!==end.x || start.y!==end.y) Object.assign(data,{start,end})
    }
    if (data.kind==="radial" && a.kind==="radial" && b.kind==="radial") {
      data.center=point(a.center,b.center)
      data.radius=mix(a.radius,b.radius)
    }
    if (data.kind==="conic" && a.kind==="conic" && b.kind==="conic") {
      data.center=point(a.center,b.center)
      data.angle=mix(a.angle,b.angle)
    }
  }
  return decodeGradient(data,value=>new Color(value))
}

function stack(shape:VectorObject) {
  const source=appearance(shape)
  const rank={fill:0,stroke:0}
  const paints=new Map(layers(source).slice().reverse().map(layer=>[layer.kind+rank[layer.kind]++,layer]))
  return {paints,filters:effects(source)}
}

export function blendAppearance(a:VectorObject,b:VectorObject) {
  const left=stack(a),right=stack(b)
  return (t:number)=>{
    const mix=(x:number,y:number)=>x+(y-x)*t
    const [near,far]=t<.5 ? [left,right] : [right,left]
    const keys=[...new Set([...near.paints.keys(),...far.paints.keys()])].reverse()
    const result=keys.map(id=>{
      const x=left.paints.get(id),y=right.paints.get(id)
      const layer=near.paints.get(id) ?? far.paints.get(id)!
      const paint=x && y ? interpolatePaint(x.paint,y.paint,t) : layer.paint
      const opacity=mix(x?.visible ? x.opacity : 0,y?.visible ? y.opacity : 0)
      const options={id,paint,opacity,blendMode:layer.blendMode}
      if (layer instanceof Fill) return new Fill(options)
      const {position,...settings}=strokeSettings(layer)
      if (x instanceof Stroke && y instanceof Stroke) {
        settings.width=mix(x.width,y.width)
        settings.dashOffset=mix(x.dashOffset,y.dashOffset)
        if (x.dash.length===y.dash.length) settings.dash=x.dash.map((v,i)=>mix(v,y.dash[i]))
      }
      return new EditorStroke({...settings,...options},position)
    })
    return new Appearance([...result,...near.filters])
  }
}
