import type { Canvas, CanvasKit, Image, Paint } from "canvaskit-wasm"
import type { Rectangle } from "@agasyanc/palka/geometry"
import type { Anchor } from "./geometry"
import { handle } from "./knots"

// One small, immutable sprite sheet per CanvasKit instance. Use a transparent
// gutter for linear filtering, including on fractional zoom and HiDPI screens.
const atlases=new WeakMap<CanvasKit,Image>()
const cell=14, scale=2, tile=cell*scale
function atlas(kit:CanvasKit,pink:Float32Array,ink:Float32Array) {
  const cached=atlases.get(kit)
  if (cached) return cached
  const surface=kit.MakeSurface(tile*12,tile)
  if (!surface) throw new Error("Cannot allocate point markers")
  const paint=new kit.Paint()
  try {
    const canvas=surface.getCanvas()
    canvas.clear(kit.TRANSPARENT)
    canvas.scale(scale,scale)
    paint.setAntiAlias(true)
    paint.setStrokeWidth(1)
    for (let i=0;i<12;i++) {
      const kind=i%3,chosen=i%6>=3
      const x=(i+.5)*cell,y=cell/2
      const r=i>=6 ? 5 : kind===0 ? 3.5 : 4
      for (const fill of [true,false]) {
        paint.setStyle(fill ? kit.PaintStyle.Fill : kit.PaintStyle.Stroke)
        paint.setColor(fill ? (chosen ? pink : kit.WHITE) : (chosen && kind===0 ? ink : pink))
        if (kind===1) canvas.drawRect(kit.XYWHRect(x-r,y-r,2*r,2*r),paint)
        else canvas.drawCircle(x,y,r,paint)
      }
    }
    surface.flush()
    const image=surface.makeImageSnapshot()
    atlases.set(kit,image)
    return image
  } finally { paint.delete(); surface.dispose() }
}

export function drawMarkers(kit:CanvasKit,ctx:Canvas,paint:Paint,anchors:Anchor[],
  selected:Set<Anchor>,hovered:Anchor|undefined,view:Rectangle,z:number,pink:Float32Array,ink:Float32Array) {
  if (!anchors.length) return
  const lines:number[]=[]
  const sprites:number[]=[],transforms:number[]=[]
  const offset=cell/(2*z),factor=1/(scale*z)
  function dot(n:Anchor,x:number,y:number,kind:number) {
    if (x<view.left || x>view.right || y<view.top || y>view.bottom) return
    const slot=kind+3*Number(selected.has(n))+6*Number(n===hovered)
    sprites.push(slot*tile,0,(slot+1)*tile,tile)
    transforms.push(factor,0,x-offset,y-offset)
  }
  for (const n of anchors) {
    const {x,y}=n.p
    for (const side of ["left","right"] as const) {
      const delta=n[side]
      if (!delta) continue
      const a=x+delta.x,b=y+delta.y
      if (Math.max(x,a)<view.left || Math.min(x,a)>view.right ||
          Math.max(y,b)<view.top || Math.min(y,b)>view.bottom) continue
      // Subpixel handles are covered by the opaque center of the node.
      if ((delta.x*delta.x+delta.y*delta.y)*z*z>4) lines.push(x,y,a,b)
      dot(handle(n,side),a,b,0)
    }
  }
  for (const n of anchors) dot(n,n.p.x,n.p.y,(n.free ?? (!n.left && !n.right)) ? 1 : 2)
  if (lines.length) {
    paint.setStyle(kit.PaintStyle.Stroke)
    paint.setStrokeWidth(1/z)
    paint.setColor(pink)
    ctx.drawPoints(kit.PointMode.Lines,lines,paint)
  }
  if (sprites.length) {
    paint.setStyle(kit.PaintStyle.Fill)
    paint.setColor(kit.WHITE)
    ctx.drawAtlas(atlas(kit,pink,ink),sprites,transforms,paint)
  }
}
