import { blendSpine } from "./blend"
import { envelope, opposite, type MeshField } from "./envelope"
import { Matrix, Point } from "@agasyanc/palka/geometry"
import type { Canvas, CanvasKit, Paint } from "canvaskit-wasm"
import { extent, outlineMetrics, type Item } from "./frames"
import { isEnvelope, effectFrame, effectValue, type EffectField, type VectorEffect } from "./vector_effects"

export type EffectGrip={
  cursor:string
  index?:number
  move:(point:Point,shift:boolean,alt?:boolean)=>VectorEffect
}

// Freeze the source basis at pointerdown. The generated selection bounds
// change during a drag and cannot serve as its coordinate system.
export function effectOverlay(item:Item,members:Item[]|undefined,zoom:number,pose=new Matrix(),selected?:number) {
  if (item.type!=="group" || !item.vectorEffect || !members?.length) return
  const points=members.flatMap(extent)
  if (!points.length) return
  const e=item.vectorEffect
  const {frame,width,height}=effectFrame(item,points)
  const matrix=pose.multiply(frame)
  if (!matrix.isInvertible) return
  const inverse=matrix.inverted()
  const world=(p:Point)=>matrix.transformPoint(p)
  const origin=Point.zero()
  const size=1/zoom
  type Update=(delta:Point,shift:boolean,alt?:boolean)=>Partial<Record<EffectField,number>>
  const handles:{p:Point,cursor:string,index?:number,arm?:boolean,update:Update}[]=[]
  let a=world(origin),b=a
  let axis=false
  const mesh=isEnvelope(e) ? envelope(e,{frame,width,height}) : undefined
  const spine=e.kind==="blend" ? blendSpine(item,members) : undefined
  if (spine) {
    if (!spine.guide) for (const i of [1,2] as const) {
      const x=`x${i}` as const,y=`y${i}` as const
      handles.push({p:pose.transformPoint(spine.curves[0][i===1 ? "p1" : "p2"]),cursor:"move",update:(delta,shift)=>{
        const horizontal=Math.abs(delta.x)>=Math.abs(delta.y)
        return {[x]:e[x]!+(shift && !horizontal ? 0 : delta.x),[y]:e[y]!+(shift && horizontal ? 0 : delta.y)}
      }})
    }
  } else if (mesh) {
    mesh.knots.forEach((point,index)=>{
      const x:MeshField=`x${index}`,y:MeshField=`y${index}`
      handles.push({p:pose.transformPoint(point),index,cursor:"move",update:(delta,shift)=>{
        const horizontal=Math.abs(delta.x)>=Math.abs(delta.y)
        return {[x]:e[x]!+(shift && !horizontal ? 0 : delta.x),[y]:e[y]!+(shift && horizontal ? 0 : delta.y)}
      }})
    })
    for (const {p,direction,index} of mesh.handles) {
      if (selected!==index) continue
      const other=opposite[direction]
      const linked=mesh.handles.some(h=>h.index===index && h.direction===other)
      handles.push({p:pose.transformPoint(p),index,arm:true,cursor:"crosshair",update:(delta,shift,alt)=>{
        const patch:Partial<Record<MeshField,number>>={}
        for (const axis of ["x","y"] as const) {
          const d=shift && Math.abs(delta[axis])<Math.max(Math.abs(delta.x),Math.abs(delta.y)) ? 0 : delta[axis]
          const key:MeshField=`${axis}${direction}${index}`
          patch[key]=(e[key] ?? 0)+d
          if (linked && !alt) patch[`${axis}${other}${index}`]=-patch[key]!
        }
        return patch
      }})
    }
  } else if (e.kind==="mirror") {
    const angle=e.angle!, rotation=(angle-90)*Math.PI/180
    const base=new Point(e.axis!,0).rotate(rotation)
    const tangent=new Point(0,1).rotate(rotation)
    const unit=size/world(tangent).distance(a)
    const length=(Math.abs(tangent.x)*width+Math.abs(tangent.y)*height)/2+40*unit
    const end=base.subtract(tangent.multiply(length))
    a=world(end)
    b=world(base.add(tangent.multiply(length)))
    axis=true
    handles.push({p:a,cursor:"crosshair",update:(delta,shift)=>{
      const next=end.add(delta)
      if (!next.length()) return {}
      const change=next.angle()-end.angle()
      let degrees=angle+Math.atan2(Math.sin(change),Math.cos(change))*180/Math.PI
      if (shift) degrees=Math.round(degrees/15)*15
      return {angle:degrees>360 ? degrees-360 : degrees < -360 ? degrees+360 : degrees}
    }})
    handles.push({p:world(base),cursor:"move",update:(delta,shift)=>{
      const axis=e.axis!+delta.rotate(-rotation).x
      return {axis:shift ? Math.round(axis/10)*10 : axis}
    }})
  } else if (e.kind==="repeat" || e.kind==="radial") {
    b=world(new Point(e.x!,e.y!))
    handles.push({p:b,cursor:"move",update:(delta,shift)=>{
      const horizontal=Math.abs(delta.x)>=Math.abs(delta.y)
      return {x:e.x!+(shift && !horizontal ? 0 : delta.x),y:e.y!+(shift && horizontal ? 0 : delta.y)}
    }})
  } else {
    // Stay clear of the side resize grip, including on horizontal lines.
    const vertical=size/world(new Point(0,1)).distance(a)
    const edge=new Point(width/2,-Math.max(16*vertical,height/4))
    const outline=e.kind==="outline" ? outlineMetrics(item,members[0]) : undefined
    const value=outline?.width ?? e.distance!
    const factor=outline?.factor ?? 1
    a=world(edge)
    b=world(edge.add(new Point(value*factor,0)))
    handles.push({p:b,cursor:"ew-resize",update:(delta,shift)=>{
      if (Math.abs(delta.x)<1e-9) return {}
      const raw=value+delta.x/factor
      const next=shift ? Math.round(raw/10)*10 : raw
      return outline ? {width:Math.max(.01,next)} : {distance:next}
    }})
  }
  function hit(start:Point,allowAxis=true):EffectGrip|undefined {
    let grip:typeof handles[number]|undefined
    let nearest=7*size
    for (const handle of handles) {
      const distance=handle.p.distance(start)
      if (distance<=nearest) {grip=handle;nearest=distance}
    }
    if (!grip && axis && allowAxis) {
      const cursor=start.subtract(a).rotate(-b.subtract(a).angle())
      if (Math.abs(cursor.y)<=4*size && cursor.x>=0 && cursor.x<=a.distance(b)) grip=handles[1]
    }
    if (!grip) return
    const local=inverse.transformPoint(start)
    return {cursor:grip.cursor,index:grip.index,move:(p,shift,alt)=>{
      const delta=inverse.transformPoint(p).subtract(local)
      if (delta.length()<1e-9) return e
      const patch=grip.update(delta,shift,alt)
      const result={...e}
      for (const key of Object.keys(patch) as EffectField[]) {
        const value=patch[key]!
        if (Number.isFinite(value) && Math.abs(value-(e[key] ?? 0))>1e-9) result[key]=effectValue(key,value)
      }
      return result
    }}
  }
  function draw(kit:CanvasKit,ctx:Canvas,paint:Paint) {
    const pink=kit.Color(237,0,124)
    paint.setStyle(kit.PaintStyle.Stroke)
    const grid=mesh ? gridPath(kit,mesh,pose) : spine ? spinePath(kit,spine,pose) : undefined
    try {
      for (const halo of [true,false]) {
        paint.setStrokeWidth((halo ? 3 : 1)*size)
        paint.setColor(halo ? kit.WHITE : pink)
        if (grid) ctx.drawPath(grid,paint)
        else ctx.drawLine(a.x,a.y,b.x,b.y,paint)
      }
    } finally {grid?.delete()}
    if (!mesh && !axis && !spine) ctx.drawCircle(a.x,a.y,3*size,paint)
    if (mesh && selected!==undefined && handles[selected]) {
      const anchor=handles[selected].p
      for (const {p,arm} of handles) if (arm) ctx.drawLine(anchor.x,anchor.y,p.x,p.y,paint)
    }
    for (const {p,cursor,arm,index} of handles) {
      if (arm) {
        paint.setStyle(kit.PaintStyle.Fill)
        paint.setColor(kit.WHITE)
        ctx.drawCircle(p.x,p.y,4*size,paint)
        paint.setStyle(kit.PaintStyle.Stroke)
        paint.setColor(pink)
        paint.setStrokeWidth(1.5*size)
        ctx.drawCircle(p.x,p.y,4*size,paint)
        continue
      }
      paint.setStyle(kit.PaintStyle.Fill)
      paint.setColor(pink)
      ctx.drawCircle(p.x,p.y,6*size,paint)
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setStrokeWidth(1.5*size)
      paint.setColor(kit.WHITE)
      ctx.drawCircle(p.x,p.y,6*size,paint)
      if (e.kind==="radial" || cursor==="crosshair" || index!==undefined && index===selected) ctx.drawCircle(p.x,p.y,2*size,paint)
    }
  }
  return {hit,draw}
}

function gridPath(kit:CanvasKit,mesh:ReturnType<typeof envelope>,pose:Matrix) {
  const builder=new kit.PathBuilder()
  const at=(x:number,y:number)=>pose.transformPoint(mesh.world(x,y))
  function line(x:number,y:number,dx:number,dy:number,count:number) {
    const start=at(x,y)
    builder.moveTo(start.x,start.y)
    for (let i=1;i<count;i++) {
      const a=at(x+dx,y+dy),b=at(x+2*dx,y+2*dy)
      x+=3*dx
      y+=3*dy
      const end=at(x,y)
      builder.cubicTo(a.x,a.y,b.x,b.y,end.x,end.y)
    }
  }
  try {
    for (let i=0;i<mesh.rows;i++) line(0,3*i,1,0,mesh.columns)
    for (let i=0;i<mesh.columns;i++) line(3*i,0,0,1,mesh.rows)
    return builder.detach()
  } finally {builder.delete()}
}

function spinePath(kit:CanvasKit,spine:NonNullable<ReturnType<typeof blendSpine>>,pose:Matrix) {
  const builder=new kit.PathBuilder()
  try {
    const start=pose.transformPoint(spine.curves[0].p0)
    builder.moveTo(start.x,start.y)
    for (const {p1,p2,p3} of spine.curves) {
      const [a,b,c]=[p1,p2,p3].map(p=>pose.transformPoint(p))
      builder.cubicTo(a.x,a.y,b.x,b.y,c.x,c.y)
      if (!spine.guide) {
        builder.lineTo(b.x,b.y)
        builder.moveTo(start.x,start.y)
        builder.lineTo(a.x,a.y)
      }
    }
    return builder.detach()
  } finally {builder.delete()}
}
