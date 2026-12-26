import { hasPreset } from "./envelope_presets"
import { Point } from "@agasyanc/palka/geometry"
import type { Canvas, CanvasKit, Image } from "canvaskit-wasm"
import type { GroupObject } from "./document"
import { crop } from "./copy_image"
import { envelope, meshFields } from "./envelope"
import { extent, type Item } from "./frames"
import { imageData } from "./images"
import { bounds } from "./selection"
import { effectFrame } from "./vector_effects"

// Limit temporary allocations across nested surfaces. Do not retain source
// images between frames: their children may have independent timelines.
let allocated=0
function resolution(w:number,h:number,requested:number) {
  const scale=Math.min(requested,4096/Math.max(w,h),Math.sqrt(8_388_608/(w*h)))
  return {scale,width:Math.ceil(w*scale),height:Math.ceil(h*scale)}
}

export function paintEnvelope(kit:CanvasKit,ctx:Canvas,group:GroupObject,members:Item[],draw:(canvas:Canvas)=>void) {
  const effect=group.vectorEffect!
  if (!members.length || !(hasPreset(effect) || meshFields(effect).some(key=>effect[key]))) return draw(ctx)
  const basis=effectFrame(group,members.flatMap(extent))
  const {width:w,height:h}=basis
  if (!w || !h) return draw(ctx)
  const matrix=ctx.getTotalMatrix()
  const zoom=Math.max(Math.hypot(matrix[0],matrix[3]),Math.hypot(matrix[1],matrix[4]))
  const margin=32
  const {width,height,scale}=resolution(w+margin*2,h+margin*2,Math.max(1,zoom*1.5))
  if (allocated+width*height>16_777_216) return draw(ctx)
  const surface=ctx.makeSurface({width,height,alphaType:kit.AlphaType.Premul,
    colorType:kit.ColorType.RGBA_8888,colorSpace:kit.ColorSpace.SRGB}) ?? kit.MakeSurface(width,height)
  if (!surface) return draw(ctx)
  allocated+=width*height
  try {
    const source=surface.getCanvas()
    source.clear(kit.TRANSPARENT)
    source.scale(scale,scale)
    source.translate(w/2+margin,h/2+margin)
    const {a,b,c,d,tx,ty}=basis.frame.inverted()
    source.concat([a,c,tx,b,d,ty,0,0,1])
    draw(source)
    surface.flush()
    const image=surface.makeImageSnapshot()
    try {
      const mesh=envelope(effect,basis)
      const steps=Math.max(16,Math.min(96,Math.ceil(Math.sqrt(Math.max(w,h)*zoom)*2)))
      // Include a transparent border for strokes, shadows and glyph overhang.
      function axis(cells:number) {
        const count=cells*Math.max(6,Math.ceil(steps/cells))
        return Array.from({length:count+1},(_,i)=>i/count)
      }
      const columns=[-margin/w,...axis(mesh.columns-1),1+margin/w]
      const rows=[-margin/h,...axis(mesh.rows-1),1+margin/h]
      const positions:number[]=[],texture:number[]=[],indices:number[]=[]
      for (const [j,v] of rows.entries()) for (const [i,u] of columns.entries()) {
        const p=mesh.position(u,v)
        positions.push(p.x,p.y)
        texture.push((u*w+margin)*scale,(v*h+margin)*scale)
        if (!i || !j) continue
        const k=j*columns.length+i,above=k-columns.length
        indices.push(above-1,above,k,above-1,k,k-1)
      }
      drawMesh(kit,ctx,image,positions,texture,indices)
    } finally {image.delete()}
  } finally {allocated-=width*height;surface.dispose()}
}

function drawMesh(kit:CanvasKit,ctx:Canvas,image:Image,positions:number[],texture:number[],indices:number[]) {
  const shader=image.makeShaderOptions(kit.TileMode.Decal,kit.TileMode.Decal,kit.FilterMode.Linear,kit.MipmapMode.None)
  const paint=new kit.Paint()
  try {
    paint.setShader(shader)
    const vertices=kit.MakeVertices(kit.VertexMode.Triangles,positions,texture,null,indices)
    try {ctx.drawVertices(vertices,kit.BlendMode.Modulate,paint)}
    finally {vertices.delete()}
  } finally {paint.delete();shader.delete()}
}

// SVG and explicit rasterization share the same base-pose snapshot.
export function bakeEnvelope(kit:CanvasKit,group:GroupObject,draw:(ctx:Canvas)=>void) {
  const box=bounds(extent(group)).expanded(48)
  const {scale,width,height}=resolution(box.width,box.height,2)
  const surface=kit.MakeSurface(width,height)
  if (!surface) throw new Error("Cannot allocate envelope surface")
  try {
    const ctx=surface.getCanvas()
    ctx.clear(kit.TRANSPARENT)
    ctx.scale(scale,scale)
    ctx.translate(-box.x,-box.y)
    draw(ctx)
    surface.flush()
    const rect=crop(kit,ctx,width,height)
    if (!rect) return
    const [l,t,r,b]=rect
    const image=surface.makeImageSnapshot(rect)
    try {
      const bytes=image.encodeToBytes(kit.ImageFormat.PNG)
      if (!bytes) throw new Error("Cannot encode envelope")
      return {data:imageData(bytes),width:(r-l)/scale,height:(b-t)/scale,
        center:new Point(box.x+(l+r)/(2*scale),box.y+(t+b)/(2*scale))}
    } finally {image.delete()}
  } finally {surface.dispose()}
}
