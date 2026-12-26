import { Point, type SnapResolver } from "@agasyanc/palka/geometry"
import type { Canvas, CanvasKit, Paint } from "canvaskit-wasm"
import type { FrameObject } from "./document"
import { readColor } from "./appearance"

export type Guide={id:string,axis:"x"|"y",position:number}
export type Grid={id:string,kind:"columns"|"rows"|"square",count:number,gutter:number,margin:number,size:number,color:string,visible:boolean}

function entries(list:{id:string}[]) {
  return Array.isArray(list) && list.length>0 && list.every(i=>i && typeof i.id==="string" && /^[a-zA-Z0-9_-]{1,128}$/.test(i.id)) &&
    new Set(list.map(i=>i.id)).size===list.length
}
export function validGuides(list:Guide[]) {
  return entries(list) && list.every(g=>(g.axis==="x" || g.axis==="y") && Number.isFinite(g.position))
}
export function validGrids(list:Grid[]) {
  return entries(list) && list.every(g=>["columns","rows","square"].includes(g.kind) &&
    Number.isInteger(g.count) && g.count>=1 && g.count<=256 &&
    [g.gutter,g.margin,g.size].every(n=>Number.isFinite(n) && n>=0 && n<=1e6) && g.size>=1 &&
    typeof g.visible==="boolean" && typeof g.color==="string" && readColor(g.color))
}

// Bands stretch between the two margins. Squares originate at the frame's
// top left. Limit density in screen space as well as on very large frames.
function bands(frame:FrameObject,grid:Grid,zoom:number,emit:(x:boolean,start:number,end:number)=>void) {
  if (!grid.visible) return
  for (const x of [true,false]) {
    const length=x?frame.width:frame.height
    if (grid.kind==="square") {
      const interval=grid.size*Math.max(1,Math.ceil(5/(zoom*grid.size)),Math.ceil(length/grid.size/2048))
      for (let i=0;i<length/interval;i++) emit(x,i*interval,i*interval)
    } else if (x===(grid.kind==="columns")) {
      const size=(length-2*grid.margin-(grid.count-1)*grid.gutter)/grid.count
      if (size<=0) continue
      for (let i=0;i<grid.count;i++) {
        const start=grid.margin+i*(size+grid.gutter)
        emit(x,start,start+size)
      }
    }
  }
}

export function drawGrids(kit:CanvasKit,ctx:Canvas,paint:Paint,frame:FrameObject,zoom:number) {
  if (!frame.grids) return
  ctx.save()
  ctx.translate(frame.center.x,frame.center.y)
  ctx.rotate(frame.rotation*180/Math.PI,0,0)
  if (frame.shear) ctx.concat([1,frame.shear,0,0,1,0,0,0,1])
  ctx.translate(-frame.width/2,-frame.height/2)
  paint.setStyle(kit.PaintStyle.Fill)
  paint.setStrokeWidth(1/zoom)
  for (const grid of frame.grids) {
    paint.setColor(kit.Color(...readColor(grid.color).toArray()))
    const lines:number[]=[]
    bands(frame,grid,zoom,(x,a,b)=>{
      if (a===b) lines.push(...(x?[a,0,a,frame.height]:[0,a,frame.width,a]))
      else ctx.drawRect(x?kit.XYWHRect(a,0,b-a,frame.height):kit.XYWHRect(0,a,frame.width,b-a),paint)
    })
    if (lines.length) ctx.drawPoints(kit.PointMode.Lines,lines,paint)
  }
  ctx.restore()
}

export function gridTargets(resolver:SnapResolver,frame:FrameObject,zoom:number) {
  const horizontal=new Point(1,0).rotate(frame.rotation)
  const vertical=new Point(frame.shear ?? 0,1).rotate(frame.rotation)
  const origin=frame.center.subtract(horizontal.multiply(frame.width/2)).subtract(vertical.multiply(frame.height/2))
  for (const grid of frame.grids ?? []) bands(frame,grid,zoom,(x,a,b)=>{
    const direction=x?vertical:horizontal
    for (const distance of a===b?[a]:[a,b]) {
      const p=origin.add((x?horizontal:vertical).multiply(distance))
      if (Math.abs(direction.x)<1e-8) resolver.addX(p.x)
      else if (Math.abs(direction.y)<1e-8) resolver.addY(p.y)
      else resolver.addLine(p,direction)
    }
  })
}
