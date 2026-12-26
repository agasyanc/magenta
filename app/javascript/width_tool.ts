import { Point } from "@agasyanc/palka/geometry"
import { Stroke } from "@agasyanc/palka/appearance"
import type { Canvas, CanvasKit, Paint } from "canvaskit-wasm"
import { positionOf } from "./strokes"
import { appearance, layers } from "./appearance"
import { newId, type VectorObject } from "./document"
import type { Contour } from "./geometry"
import type { Drag } from "./selection"
import { maxWidthFactor, widthAt, widthAxis, type WidthPoint } from "./width_profile"

type Axis=NonNullable<ReturnType<typeof widthAxis>>
type Target={shape:VectorObject,path:Contour,axis:Axis,half:number}
type Grip="left"|"right"|"center"

function weight(shape:VectorObject) {
  const layer=layers(appearance(shape)).slice().reverse().find(l=>l instanceof Stroke && l.visible)
  return layer instanceof Stroke ? layer.width/(positionOf(layer,shape)==="center" ? 2 : 1) : 0
}

function handles(target:Target,point:WidthPoint,z:number) {
  const {p,normal}=target.axis.frame(point.at)
  const reach=(factor:number)=>Math.max(12/z,target.half*factor)
  return {center:p,left:p.add(normal.multiply(reach(point.left))),right:p.subtract(normal.multiply(reach(point.right)))}
}

function gripAt(shape:VectorObject,start:Point,z:number) {
  const half=weight(shape)
  if (!half) return
  let best=7/z
  let hit:(Target & {point:WidthPoint,grip:Grip})|undefined
  for (const path of shape.paths) {
    if (!path.widths) continue
    const axis=widthAxis(path)
    if (!axis) continue
    const target={shape,path,axis,half}
    for (const point of path.widths) {
      const positions=handles(target,point,z)
      for (const grip of ["center","left","right"] as const) {
        const d=positions[grip].distance(start)
        if (d<best) {best=d;hit={...target,point,grip}}
      }
    }
  }
  return hit
}

function projected(shapes:VectorObject[],p:Point,z:number) {
  for (const shape of shapes) {
    const half=weight(shape)
    if (!half) continue
    let best=8/z
    let hit:(Target & {at:number})|undefined
    for (const path of shape.paths) {
      const axis=widthAxis(path)
      if (!axis) continue
      const {at,distance}=axis.nearest(p)
      if (distance<best) {best=distance;hit={shape,path,axis,half,at}}
    }
    if (hit) return hit
  }
}

export class WidthTool {
  selected?:string
  down(active:VectorObject|undefined,shapes:VectorObject[],start:Point,z:number,select:(shape?:VectorObject)=>void):Drag|undefined {
    let hit=active && gripAt(active,start,z)
    const projection=hit ? undefined : projected(shapes,start,z)
    if (projection && projection.shape!==active) hit=gripAt(projection.shape,start,z)
    const target=hit ?? projection
    if (!target) {this.selected=undefined;select();return}
    const {shape,path,axis,half}=target
    select(shape)
    const list=path.widths ??= []
    let point=hit?.point
    if (!point && "at" in target) {
      if (list.length>=1024) return
      const at=path.closed && target.at===1 ? 0 : target.at
      if (list.some(p=>p.at===at)) return
      point={id:newId(),at,...widthAt(list,at,path.closed)}
      list.push(point)
      list.sort((a,b)=>a.at-b.at)
    }
    if (!point) return
    this.selected=point.id
    const sample=point
    const {p,normal}=axis.frame(sample.at)
    if (hit?.grip==="center") {
      const i=list.indexOf(sample)
      const min=i ? list[i-1].at+1e-7 : 0
      const max=i+1<list.length ? list[i+1].at-1e-7 : 1
      return cursor=>{
        const at=axis.nearest(cursor).at
        if (path.closed) {
          const next=at===1 ? 0 : at
          if (!list.some(p=>p!==sample && Math.abs(p.at-next)<1e-7)) {
            sample.at=next
            list.sort((a,b)=>a.at-b.at)
          }
        } else if (min<=max) sample.at=Math.max(min,Math.min(max,at))
      }
    }
    const {left,right}=sample
    return (cursor,keys)=>{
      const delta=cursor.subtract(start).dot(normal)
      const side=hit?.grip ?? (cursor.subtract(p).dot(normal)>=0 ? "left" : "right")
      const initial=side==="left" ? left : right
      const width=hit ? initial+(side==="left" ? delta : -delta)/half : Math.abs(cursor.subtract(p).dot(normal))/half
      const value=Math.min(maxWidthFactor,Math.max(0,width))
      if (cursor.distance(start)<1e-7) {sample.left=left;sample.right=right;return}
      sample.left=keys.altKey && side==="right" ? left : value
      sample.right=keys.altKey && side==="left" ? right : value
    }
  }
  remove(active:VectorObject) {
    for (const path of active.paths) {
      if (!path.widths?.some(p=>p.id===this.selected)) continue
      path.widths=path.widths.filter(p=>p.id!==this.selected)
      if (!path.widths.length) delete path.widths
      this.selected=undefined
      return true
    }
    return false
  }
  draw(kit:CanvasKit,ctx:Canvas,paint:Paint,z:number,active:VectorObject|undefined,hover:VectorObject[],cursor?:Point) {
    const pink=kit.Color(237,0,124)
    function mark(p:Point,r:number,filled:boolean) {
      paint.setStyle(kit.PaintStyle.Fill)
      paint.setColor(filled ? pink : kit.WHITE)
      ctx.drawCircle(p.x,p.y,r/z,paint)
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setStrokeWidth(1.5/z)
      paint.setColor(filled ? kit.WHITE : pink)
      ctx.drawCircle(p.x,p.y,r/z,paint)
    }
    const half=active && weight(active)
    if (active && half) for (const path of active.paths) {
      if (!path.widths) continue
      const axis=widthAxis(path)
      if (!axis) continue
      for (const point of path.widths) {
        const {left,right,center}=handles({shape:active,path,axis,half},point,z)
        paint.setStyle(kit.PaintStyle.Stroke)
        paint.setColor(pink)
        paint.setStrokeWidth(1/z)
        ctx.drawLine(left.x,left.y,right.x,right.y,paint)
        mark(left,4,false)
        mark(right,4,false)
        mark(center,5,point.id===this.selected)
      }
    }
    if (!cursor || active && gripAt(active,cursor,z)) return
    const hit=projected(hover,cursor,z)
    if (hit) mark(hit.axis.frame(hit.at).p,4,true)
  }
}

export type AddedWidth={index:number,point:WidthPoint}

// Work only on private copies of the sampled stops. Nodes and paint are
// read-only during this gesture, including on animated primitives.
export function widthGesture(tool:WidthTool,source:VectorObject,p:Point,z:number,active:boolean) {
  const grip=active && gripAt(source,p,z)
  if (!grip && !projected([source],p,z)) return
  const shape={...source,paths:source.paths.map(path=>({...path,widths:path.widths?.map(w=>({...w}))}))}
  const move=tool.down(shape,[shape],p,z,()=>{})
  if (!move) return
  const index=shape.paths.findIndex(path=>path.widths?.some(w=>w.id===tool.selected))
  const point=shape.paths[index].widths!.find(w=>w.id===tool.selected)!
  const initial={...point}
  const added=source.paths[index].widths?.some(w=>w.id===point.id) ? undefined : {index,point:initial}
  const address=(key:string)=>["widthPoint",point.id,key]
  return {shape,move,added,path:address(grip && grip.grip!=="center" ? grip.grip : "at"),
    changes:()=>(["at","left","right"] as const).flatMap(key=>Math.abs(point[key]-initial[key])<1e-8 ? [] :
      [{path:address(key),initial:initial[key],value:point[key]}])}
}
