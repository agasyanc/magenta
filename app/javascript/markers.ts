import type { Canvas, CanvasKit, Image, Paint } from "canvaskit-wasm"
import type { Rectangle } from "@agasyanc/palka/geometry"
import type { Anchor } from "./geometry"
import { Handle, handle } from "./knots"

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

// CanvasKit consumes the arrays synchronously. Reuse the backing stores
// across frames, dropping oversized buffers when switching to smaller scenes.
const batches=new WeakMap<Paint,{sprites:Float32Array,transforms:Float32Array}>()
export function drawMarkers(kit:CanvasKit,ctx:Canvas,paint:Paint,anchors:Anchor[],
  selected:Set<Anchor>,hovered:Anchor|undefined,view:Rectangle,z:number,pink:Float32Array,ink:Float32Array,
  corners:readonly {center:{x:number,y:number}}[] = []) {
  if (!anchors.length && !corners.length) {batches.delete(paint);return}
  const lines:number[]=[]
  let buffers=batches.get(paint)
  const size=(anchors.length+corners.length)*4
  if (!buffers || buffers.sprites.length<size || buffers.sprites.length>size*4) {
    buffers={sprites:new Float32Array(size),transforms:new Float32Array(size)}
    batches.set(paint,buffers)
  }
  let {sprites,transforms}=buffers
  let used=0
  const {left,right,top,bottom}=view
  const touched=!!selected.size || !!hovered
  const handleOwner=hovered instanceof Handle ? hovered.owner : undefined
  const keep=selected.size && selected.size<anchors.length ? new Set<Anchor>() : undefined
  if (keep) for (const n of selected) if (n instanceof Handle) keep.add(n.owner)
  const offset=cell/(2*z),factor=1/(scale*z)
  function dot(n:Anchor|undefined,x:number,y:number,kind:number) {
    if (x<left || x>right || y<top || y>bottom) return
    if (used===sprites.length) {
      const larger={sprites:new Float32Array(size*3),transforms:new Float32Array(size*3)}
      larger.sprites.set(sprites)
      larger.transforms.set(transforms)
      batches.set(paint,larger)
      sprites=larger.sprites
      transforms=larger.transforms
    }
    const slot=touched && n ? kind+3*Number(selected.has(n))+6*Number(n===hovered) : kind
    sprites[used]=slot*tile
    sprites[used+2]=(slot+1)*tile
    sprites[used+3]=tile
    transforms[used]=factor
    transforms[used+2]=x-offset
    transforms[used+3]=y-offset
    used+=4
  }
  for (const n of anchors) {
    if (!n.left && !n.right) continue
    const {x,y}=n.p
    for (const side of ["left","right"] as const) {
      const delta=n[side]
      if (!delta) continue
      const length2=(delta.x*delta.x+delta.y*delta.y)*z*z
      // A regular handle is half a pixel smaller than the anchor drawn
      // over it. Keep hovered and selected controls even at low zoom.
      if (length2<=.25 && handleOwner!==n && (!selected.size || keep && !keep.has(n))) continue
      const a=x+delta.x,b=y+delta.y
      if (Math.max(x,a)<left || Math.min(x,a)>right ||
          Math.max(y,b)<top || Math.min(y,b)>bottom) continue
      if (length2>4) lines.push(x,y,a,b)
      dot(touched ? handle(n,side) : n,a,b,0)
    }
  }
  for (const n of anchors) dot(n,n.p.x,n.p.y,(n.free ?? (!n.left && !n.right)) ? 1 : 2)
  for (const {center} of corners) dot(undefined,center.x,center.y,2)
  if (lines.length) {
    paint.setStyle(kit.PaintStyle.Stroke)
    paint.setStrokeWidth(1/z)
    paint.setColor(pink)
    ctx.drawPoints(kit.PointMode.Lines,lines,paint)
  }
  if (used) {
    paint.setStyle(kit.PaintStyle.Fill)
    paint.setColor(kit.WHITE)
    ctx.drawAtlas(atlas(kit,pink,ink),sprites.subarray(0,used),transforms.subarray(0,used),paint)
  }
}
