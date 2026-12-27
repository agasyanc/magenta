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
  // Quantize only the overlay. World-aligned cells prevent markers
  // changing identity during a pan. The winner keeps its exact position.
  const dense=z<1 && anchors.length>=256
  const cells=dense ? new Map<number,number>() : undefined
  const step=z/4,originX=Math.floor(left*step),originY=Math.floor(top*step)
  const columns=Math.floor(right*step)-originX+1
  const touched=!!selected.size || !!hovered
  const handleOwner=hovered instanceof Handle ? hovered.owner : undefined
  const keep=selected.size && selected.size<anchors.length && (!dense || selected.size<=128) ? new Set<Anchor>() : undefined
  if (keep) for (const n of selected) if (n instanceof Handle) keep.add(n.owner)
  const offset=cell/(2*z),factor=1/(scale*z)
  function dot(n:Anchor|undefined,x:number,y:number,kind:number) {
    if (x<left || x>right || y<top || y>bottom) return
    const slot=touched && n ? kind+3*Number(selected.has(n))+6*Number(n===hovered) : kind
    let at=used
    if (cells && n!==hovered) {
      const key=(Math.floor(y*step)-originY)*columns+Math.floor(x*step)-originX
      const old=cells.get(key)
      if (old!==undefined) {
        // Hover beats selection, selection beats ordinary controls, and
        // anchors beat handles within the same state.
        const prior=sprites[old]/tile
        if (Math.floor(prior/3)>Math.floor(slot/3) ||
            Math.floor(prior/3)===Math.floor(slot/3) && (prior%3!==0 || !kind)) return
        at=old
      } else cells.set(key,at)
    }
    if (at===sprites.length) {
      const larger={sprites:new Float32Array(size*3),transforms:new Float32Array(size*3)}
      larger.sprites.set(sprites)
      larger.transforms.set(transforms)
      batches.set(paint,larger)
      sprites=larger.sprites
      transforms=larger.transforms
    }
    sprites[at]=slot*tile
    sprites[at+2]=(slot+1)*tile
    sprites[at+3]=tile
    transforms[at]=factor
    transforms[at+2]=x-offset
    transforms[at+3]=y-offset
    if (at===used) used+=4
  }
  // With thousands of selected tangents, avoid creating a Handle or a
  // connector for every subpixel offset hidden by the owning anchor.
  const bulk=dense && selected.size>128
  const sides=["left","right"] as const
  for (const n of anchors) {
    if (!n.left && !n.right) continue
    const {x,y}=n.p
    for (const side of sides) {
      const delta=n[side]
      if (!delta) continue
      const length2=(delta.x*delta.x+delta.y*delta.y)*z*z
      if (length2<=.25 && handleOwner!==n && (!selected.size || keep && !keep.has(n) || bulk && selected.has(n))) continue
      const a=x+delta.x,b=y+delta.y
      if (Math.max(x,a)<left || Math.min(x,a)>right ||
          Math.max(y,b)<top || Math.min(y,b)>bottom) continue
      if (length2>4) lines.push(x,y,a,b)
      const marker=touched ? handle(n,side) : n
      if (!dense || marker!==hovered) dot(marker,a,b,0)
    }
  }
  for (const n of anchors) if (!dense || n!==hovered)
    dot(n,n.p.x,n.p.y,(n.free ?? (!n.left && !n.right)) ? 1 : 2)
  if (dense && hovered && anchors.includes(handleOwner ?? hovered)) {
    const {x,y}=hovered.p
    dot(hovered,x,y,handleOwner ? 0 : (hovered.free ?? (!hovered.left && !hovered.right)) ? 1 : 2)
  }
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
