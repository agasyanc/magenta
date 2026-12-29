import type { Placement } from "./export_plan"
import { blendResult } from "./blend"
import { Fill, Stroke, type Appearance } from "@agasyanc/palka/appearance"
import type { Canvas, CanvasKit, Paint, Path } from "canvaskit-wasm"
import type { GroupObject, ImageAsset, VectorObject } from "./document"
import { appearance, colorOf, layers, ink, readColor } from "./appearance"
import { beginEffects, Effect } from "./effects"
import { drawStroke, profileOutline, positionOf } from "./strokes"
import { textureShader, isTexture } from "./texture"
import { gradientFrame, isRamp, shader } from "./gradients"
import { drawImage, type imageCache } from "./images"
import { drawContainer, type Item } from "./frames"
import { paintChildren } from "./masks"
import { pathEffect } from "./vector_effects"
import { paintEnvelope } from "./surface_envelope"
import { plainRect, type pathCache } from "./render_cache"
import type { textLayout } from "./text"

export function paintLayers(kit:CanvasKit,ctx:Canvas,paint:Paint,path:Path,shape:VectorObject,stack:Appearance,
  assets:Map<string,ImageAsset>,cache:ReturnType<typeof imageCache>,paths?:ReturnType<typeof pathCache>,skipEffects=false) {
  const finishEffects = skipEffects ? undefined : beginEffects(kit,ctx,stack,shape.paths.some(p=>p.widths?.length) ? undefined : path)
  for (const layer of layers(stack)) {
    if (!layer.visible) continue
    const fill = isTexture(layer.paint) ? textureShader(kit,layer.paint,cache.get(assets.get(layer.paint.asset)!),
      gradientFrame(shape,layer instanceof Stroke ? layer.width : 1)) :
      isRamp(layer.paint) ? shader(kit,layer.paint,gradientFrame(shape,layer instanceof Stroke ? layer.width : 1)) : null
    paint.setColor(fill ? kit.Color(255,255,255,layer.opacity) : kit.Color(...colorOf(layer).toArray()))
    if (!fill && layer.opacity!==1) paint.setAlphaf(colorOf(layer).alpha*layer.opacity)
    if (fill) paint.setShader(fill)
    const blend = layer.blendMode
    if (blend !== "normal") {
      const key = (blend[0].toUpperCase()+blend.slice(1)) as Exclude<keyof typeof kit.BlendMode, "values">
      paint.setBlendMode(kit.BlendMode[key])
    }
    if (layer instanceof Stroke) drawStroke(kit,ctx,paint,path,shape,layer,paths?.profile(shape,layer,profileOutline))
    else {
      paint.setStyle(kit.PaintStyle.Fill)
      ctx.drawPath(path,paint)
    }
    if (fill) { paint.setShader(null); fill.delete() }
    if (blend !== "normal") paint.setBlendMode(kit.BlendMode.SrcOver)
  }
  finishEffects?.()
}

// Group and object opacity apply once after all overlapping children or paints.
export function composite(kit:CanvasKit,ctx:Canvas,opacity:number,draw:()=>void){
  if(opacity===0) return
  const saved=ctx.getSaveCount()
  const alpha=new kit.Paint()
  try {alpha.setAlphaf(opacity);ctx.saveLayer(alpha)} finally {alpha.delete()}
  try {draw()} finally {ctx.restoreToCount(saved)}
}

// Render a portable tree without editor overlays, camera culling or selection.
export function artworkPainter(kit:CanvasKit,assets:Map<string,ImageAsset>,children:Map<string|undefined,Item[]>,
  cache:ReturnType<typeof imageCache>,typography:ReturnType<typeof textLayout>|undefined|null,
  paths:ReturnType<typeof pathCache>,paint:Paint,resolve:(group:GroupObject)=>VectorObject|undefined,placements?:ReadonlyMap<Item,Placement>,onDraw?:()=>void) {
  const defaultInk=kit.Color(...readColor(ink).toArray())
  function draw(ctx:Canvas,item:Item) {
    if (item.hidden) return
    onDraw?.()
    const placement=placements?.get(item)
    if (!placement) {
      if(item.compositeOpacity!==undefined) return composite(kit,ctx,item.compositeOpacity,()=>paintItem(ctx,item))
      return paintItem(ctx,item)
    }
    const {matrix:{a,b,c,d,tx,ty},opacity}=placement
    const saved=ctx.getSaveCount()
    ctx.save()
    try {
      ctx.concat([a,c,tx,b,d,ty,0,0,1])
      const combined=opacity*(item.compositeOpacity ?? 1)
      if (combined<1) {
        const alpha=new kit.Paint()
        try {alpha.setAlphaf(combined);ctx.saveLayer(alpha)} finally {alpha.delete()}
      }
      paintItem(ctx,item)
    } finally {ctx.restoreToCount(saved)}
  }
  function paintItem(ctx:Canvas,item:Item):void {
    if (item.type==="group" && item.vectorEffect?.kind==="blend") {
      for (const shape of blendResult(item,children.get(item.id) ?? [])) draw(ctx,shape)
      return
    }
    if (item.type==="group" && (item.operation || pathEffect(item.vectorEffect))) {
      const result=resolve(item)
      if (result) draw(ctx,result)
      return
    }
    const members=children.get(item.id)
    switch (item.type) {
      case "frame": return drawContainer(kit,ctx,paint,item,()=>{
        for (const child of members ?? []) draw(ctx,child)
      })
      case "group":
        if (item.vectorEffect?.kind==="surfaceEnvelope" && members)
          return paintEnvelope(kit,ctx,item,members,target=>{
            for (const child of members) draw(target,child)
          })
        return paintChildren(kit,ctx,item,members,child=>draw(ctx,child))
      case "image": return drawImage(kit,ctx,item,cache.get(assets.get(item.assetId)!))
      case "text": return typography!.draw(ctx,item,1)
      case "vector": {
        if (!item.paths.length) return
        const rect=plainRect(item)
        if (rect) {
          paint.setStyle(kit.PaintStyle.Fill)
          paint.setColor(defaultInk)
          ctx.drawRect(rect,paint)
          return
        }
        const path=paths.get(item)
        if (path) paintLayers(kit,ctx,paint,path,item,appearance(item),assets,cache)
      }
    }
  }
  return draw
}

// A progressive pass owns its paint objects. Reuse an unchanged solid
// outline across unique gradient fills without mutating the editor paint.
export function importPainter(kit:CanvasKit){
  const fill=new kit.Paint(),stroke=new kit.Paint()
  fill.setAntiAlias(true)
  stroke.setAntiAlias(true)
  stroke.setStyle(kit.PaintStyle.Stroke)
  let previous:Stroke|undefined
  let alpha=-1
  function draw(ctx:Canvas,item:VectorObject,paths:ReturnType<typeof pathCache>,version:object,atlas=false){
    const stack=item.appearance
    if(!stack || item.paths.some(p=>p.widths?.length || p.nodes.length<2)) return false
    if(atlas ? stack.items.length!==3 || !(stack.items[2] instanceof Effect) : stack.items.length>2) return false
    const [base,line]=stack.items
    if(!(base instanceof Fill) || !base.visible || base.blendMode!=="normal") return false
    if(atlas ? base.paint.kind!=="solid" : !isRamp(base.paint)) return false
    if(line && (!(line instanceof Stroke) || !line.visible || line.blendMode!=="normal" ||
        line.paint.kind!=="solid" || line.dash.length || positionOf(line,item)!=="center")) return false
    const path=atlas ? paths.nativePath(item,version) : paths.get(item,version)
    if(!path) return false
    if(isRamp(base.paint)){
      const gradient=shader(kit,base.paint,gradientFrame(item))
      if(!gradient) return false
      try{
        if(alpha!==base.opacity){
          alpha=base.opacity
          fill.setColor(kit.Color(255,255,255,alpha))
        }
        fill.setShader(gradient)
        ctx.drawPath(path,fill)
      }finally{gradient.delete()}
    }else{
      if(alpha!==-1) fill.setShader(null)
      alpha=-1
      const color=colorOf(base)
      fill.setColor(kit.Color(...color.toArray()))
      if(base.opacity!==1) fill.setAlphaf(color.alpha*base.opacity)
      ctx.drawPath(path,fill)
    }
    if(line instanceof Stroke){
      if(!previous || previous.width!==line.width || previous.cap!==line.cap || previous.join!==line.join ||
          previous.miterLimit!==line.miterLimit || previous.opacity!==line.opacity ||
          !previous.paint.equals(line.paint)){
        stroke.setColor(kit.Color(...colorOf(line).toArray()))
        if(line.opacity!==1) stroke.setAlphaf(colorOf(line).alpha*line.opacity)
        stroke.setStrokeWidth(line.width)
        stroke.setStrokeCap(kit.StrokeCap[line.cap==="round"?"Round":line.cap==="square"?"Square":"Butt"])
        stroke.setStrokeJoin(kit.StrokeJoin[line.join==="round"?"Round":line.join==="bevel"?"Bevel":"Miter"])
        stroke.setStrokeMiter(line.miterLimit)
        previous=line
      }
      ctx.drawPath(path,stroke)
    }
    return true
  }
  return {draw,dispose(){fill.delete();stroke.delete()}}
}
