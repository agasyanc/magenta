import type { Color } from "@agasyanc/palka/color"
import type { ExportPlan } from "./export_plan"
import { Stroke } from "@agasyanc/palka/appearance"
import type { Canvas, CanvasKit, Surface } from "canvaskit-wasm"
import { appearance, layers } from "./appearance"
import type { Block, TextObject, VectorObject } from "./document"
import { effects } from "./effects"
import { pathData } from "./geometry"
import { blockCorners } from "./images"
import { strokePadding } from "./strokes"
import type { textLayout } from "./text"

type Item = Block | VectorObject
type Typography = ReturnType<typeof textLayout>

// Text may overflow a fixed frame. Leave room for glyph overhang before trimming.
export function textBounds(text:TextObject, typography:Typography) {
  const {paragraph,width,height} = typography.layout(text)
  const margin = (text.runs ?? [text]).reduce((max,run)=>Math.max(max,run.size),text.size)
  const extraX = Math.max(0,paragraph.getLongestLine()-width)+margin
  const extraY = Math.max(0,paragraph.getHeight()-height)+margin
  return {...text,width:text.width*(1+2*extraX/width),height:text.height*(1+2*extraY/height)}
}

export function artworkBounds(kit:CanvasKit, items:Item[], typography?:Typography,minimumPad=1) {
  // Generated copies can put a stroke or shadow beyond the fitted group.
  // Reserve extra space here, then crop the rendered alpha as usual.
  const generated=items.some(i=>i.type==="group" && i.vectorEffect)
  let margin=0
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  function include(x:number,y:number) {
    left=Math.min(left,x)
    top=Math.min(top,y)
    right=Math.max(right,x)
    bottom=Math.max(bottom,y)
  }
  for (const item of items) {
    if (item.type!=="vector") {
      const block = item.type==="text" ? textBounds(item,typography!) : item
      if (generated && item.type==="text") margin=Math.max(margin,block.width-item.width,block.height-item.height)
      for (const {p} of blockCorners(block)) include(p.x,p.y)
      continue
    }
    const stack = appearance(item)
    const visible = layers(stack).filter(layer=>layer.visible)
    if (!visible.length) continue
    const d = pathData(item)
    const path = kit.Path.MakeFromSVGString(d)
    if (!path) continue
    let [l,t,r,b] = path.computeTightBounds()
    const original=[l,t,r,b]
    path.delete()
    let pad = minimumPad
    for (const layer of visible) if (layer instanceof Stroke) {
      pad = Math.max(pad,strokePadding(kit,layer,item,d))
    }
    for (const effect of effects(stack)) {
      if (!effect.visible || effect.type==="inner") continue
      pad += Math.ceil(2*effect.blur)
      if (effect.type==="shadow") {
        l+=Math.min(0,effect.x)
        r+=Math.max(0,effect.x)
        t+=Math.min(0,effect.y)
        b+=Math.max(0,effect.y)
      }
    }
    if (generated) margin=Math.max(margin,Math.SQRT2*(pad+Math.max(original[0]-l,original[1]-t,r-original[2],b-original[3])))
    include(l-pad,t-pad)
    include(r+pad,b+pad)
  }
  margin=Math.ceil(margin)
  return {left:left-margin,top:top-margin,right:right+margin,bottom:bottom+margin,
    width:right-left+2*margin,height:bottom-top+2*margin}
}

// Tight alpha bounds exclude only empty outer rows and columns. Read in strips
// to keep the extra memory bounded even for large clipboard selections.
export function crop(kit:CanvasKit, canvas:Canvas, width:number, height:number) {
  let l=width,t=height,r=0,b=0
  for (let y=0;y<height;y+=128) {
    const rows = Math.min(128,height-y)
    const pixels = canvas.readPixels(0,y,{width,height:rows,colorType:kit.ColorType.RGBA_8888,
      alphaType:kit.AlphaType.Premul,colorSpace:kit.ColorSpace.SRGB})
    if (!pixels) throw new Error("Cannot read selection pixels")
    for (let row=0;row<rows;row++) {
      const start = row*width*4+3
      let x=0
      while (x<width && !pixels[start+4*x]) x++
      if (x===width) continue
      l=Math.min(l,x)
      t=Math.min(t,y+row)
      b=y+row+1
      x=width-1
      while (!pixels[start+4*x]) x--
      r=Math.max(r,x+1)
    }
  }
  return r>l ? [l,t,r,b] : undefined
}

type RasterOptions={width:number,height:number,scale:number,background?:Color}
type Draw=(ctx:Canvas,item:Item)=>void

export function rasterSurface(kit:CanvasKit,plan:ExportPlan,draw:Draw,size?:RasterOptions) {
  const {box,roots,transform}=plan
  // Only clipboard copies may be downsampled or trimmed.
  const scale=size?.scale ?? Math.min(1,8192/Math.max(box.width,box.height),Math.sqrt(16_777_216/(box.width*box.height)))
  if (!(scale>0)) throw new Error("Selection too large")
  const width=size?.width ?? Math.ceil(box.width*scale),height=size?.height ?? Math.ceil(box.height*scale)
  const surface = kit.MakeSurface(width,height)
  if (!surface) throw new Error("Cannot allocate export surface")
  try {
    const ctx = surface.getCanvas()
    ctx.clear(size?.background ? kit.Color(...size.background.toArray()) : kit.TRANSPARENT)
    ctx.scale(scale,scale)
    ctx.translate(-box.left,-box.top)
    const {a,b,c,d,tx,ty}=transform
    ctx.concat([a,c,tx,b,d,ty,0,0,1])
    for (const item of roots) draw(ctx,item)
    surface.flush()
    return {surface,width,height}
  } catch (error) {
    surface.dispose()
    throw error
  }
}

type Raster=ReturnType<typeof rasterSurface>

export function encodePNG(kit:CanvasKit,{surface,width,height}:Raster,trim:boolean) {
  const rect=trim ? crop(kit,surface.getCanvas(),width,height) : [0,0,width,height]
  if (!rect) return
  const image=surface.makeImageSnapshot(rect)
  try {
    const bytes=image.encodeToBytes(kit.ImageFormat.PNG)
    if (!bytes) throw Error("Cannot encode PNG")
    return new Blob([new Uint8Array(bytes)],{type:"image/png"})
  } finally { image.delete() }
}

export function renderPNG(kit:CanvasKit,plan:ExportPlan,draw:Draw,size?:RasterOptions) {
  const raster=rasterSurface(kit,plan,draw,size)
  try {return encodePNG(kit,raster,!size)}
  finally {raster.surface.dispose()}
}

// The bundled CanvasKit can draw these pixels but has no JPEG or WebP
// encoder. Copy in strips so a large frame needs no second full RGBA array.
export function rasterCanvas(kit:CanvasKit,{surface,width,height}:Raster,matte:boolean) {
  const canvas=typeof document==="undefined" ? new OffscreenCanvas(width,height) : document.createElement("canvas")
  canvas.width=width
  canvas.height=height
  const context=canvas.getContext("2d")
  if (!context) throw Error("Cannot allocate export canvas.")
  for (let y=0;y<height;y+=128) {
    const rows=Math.min(128,height-y)
    const pixels=surface.getCanvas().readPixels(0,y,{width,height:rows,colorType:kit.ColorType.RGBA_8888,
      alphaType:kit.AlphaType.Unpremul,colorSpace:kit.ColorSpace.SRGB})
    if (!pixels) throw Error("Cannot read export pixels.")
    const strip=context.createImageData(width,rows)
    strip.data.set(pixels)
    context.putImageData(strip,0,y)
  }
  if (matte) {
    context.globalCompositeOperation="destination-over"
    context.fillStyle="#fff"
    context.fillRect(0,0,width,height)
  }
  return canvas
}
