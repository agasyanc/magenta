import type { RenderStats } from "./render_stats"
import type { Canvas, CanvasKit, Image } from "canvaskit-wasm"
import type { Appearance } from "@agasyanc/palka/appearance"
import { encodeAppearance, layers } from "./appearance"
import { artworkBounds } from "./copy_image"
import type { ImageAsset, VectorObject } from "./document"
import type { Item } from "./frames"
import { isRamp } from "./gradients"
import { isTexture } from "./texture"

type Tile={key:string,image:Image,left:number,top:number,scale:number,bytes:number,owners:Set<string>}
type Style={key:string,assets:string[]}

// A tile contains painted pixels only. Selection ink, parent clips and
// transforms are applied by the caller, outside the cached artwork.
export function rasterCache(kit:CanvasKit,budget=32*1024*1024,stats?:RenderStats) {
  const tiles=new Map<string,Tile>()
  const owners=new Map<string,{tile:Tile,version?:object,stack:Appearance,density:number}>()
  const styles=new WeakMap<Appearance,Style|null>()
  const resources=new WeakMap<ImageAsset,number>()
  let sequence=0,bytes=0,builds=0,bypass=false

  function style(stack:Appearance) {
    if (styles.has(stack)) return styles.get(stack)
    const paints=layers(stack).filter(layer=>layer.visible)
    const assets=paints.flatMap(layer=>isTexture(layer.paint) ? [layer.paint.asset] : [])
    const complex=assets.length || paints.length>1 || paints.some(layer=>isRamp(layer.paint)) ||
      stack.items.some(layer=>layer.visible && layer.kind==="effect")
    // Backdrop-dependent blends cannot be flattened onto transparency.
    const result=complex && paints.length && paints.every(layer=>layer.blendMode==="normal") ?
      {key:JSON.stringify(encodeAppearance(stack),(k,v)=>k==="id" ? undefined : v),assets} : null
    styles.set(stack,result)
    return result
  }

  function evict(key:string) {
    const tile=tiles.get(key)!
    for (const id of tile.owners) owners.delete(id)
    tiles.delete(key)
    bytes-=tile.bytes
    if (stats?.frame) stats.frame.cache.evictions++
    tile.image.delete()
  }
  function forget(id:string) {
    const tile=owners.get(id)?.tile
    if (!tile) return
    owners.delete(id)
    tile.owners.delete(id)
    if (!tile.owners.size) evict(tile.key)
  }
  function retain(items:Item[]) {
    if (!owners.size) return
    const live=new Set(items.filter(item=>item.type==="vector" && item.appearance).map(item=>item.id))
    for (const id of owners.keys()) if (!live.has(id)) forget(id)
  }
  function clear() {
    for (const key of tiles.keys()) evict(key)
  }

  function draw(ctx:Canvas,shape:VectorObject,stack:Appearance,assets:Map<string,ImageAsset>,
    paint:(target:Canvas)=>void,version?:object) {
    if (bypass) return false
    const spec=style(stack)
    if (!spec) { forget(shape.id);return false }
    const [density,c,,b,d]=ctx.getTotalMatrix()
    if (c || b || density!==d || !(density>0)) return false
    const origin=shape.paths[0]?.nodes[0]?.p
    if (!origin) return false
    // A committed revision has immutable geometry. On the next commit
    // compare local content again without flushing unrelated tiles.
    const stamp=owners.get(shape.id)
    const previous=stamp?.tile
    if (version && stamp?.version===version && stamp.stack===stack && stamp.density===density &&
        !spec.assets.length && previous) {
      if (stats?.frame) stats.frame.cache.hits++
      tiles.delete(previous.key)
      tiles.set(previous.key,previous)
      return blit(ctx,previous,origin.x,origin.y)
    }
    const refs:number[]=[]
    for (const id of spec.assets) {
      const asset=assets.get(id)
      if (!asset) return false
      if (!resources.has(asset)) resources.set(asset,++sequence)
      refs.push(resources.get(asset)!)
    }
    // Local geometry in Skia's float precision lets instances of the same
    // drawing share one image even after a common resize or translation.
    const geometry=shape.paths.map(p=>[p.closed,
      p.nodes.map(n=>[Math.fround(n.p.x-origin.x),Math.fround(n.p.y-origin.y),
        n.left?.x,n.left?.y,n.right?.x,n.right?.y,n.radius,n.smoothing,n.free]),
      p.widths?.map(w=>[w.at,w.left,w.right])])
    const key=JSON.stringify([density,!!shape.evenOdd,geometry,refs,spec.key])
    if (previous && previous.key!==key) forget(shape.id)
    let tile=tiles.get(key)
    if (stats?.frame) stats.frame.cache[tile ? "hits" : "misses"]++
    if (tile) tiles.delete(key)
    else {
      // Bound allocation work on cold frames with many unique layers.
      if (builds>=24 || key.length>65536) return false
      const box=artworkBounds(kit,[shape])
      if (!(box.width>0 && box.height>0)) return false
      const scale=density*(Math.max(box.width,box.height)*density<=128 ? 2 : 1)
      const width=Math.ceil(box.width*scale)+4,height=Math.ceil(box.height*scale)+4
      const cost=width*height*4
      if (width>2048 || height>2048 || cost>Math.min(budget,4*1024*1024)) return false
      builds++
      const surface=ctx.makeSurface({width,height,colorType:kit.ColorType.RGBA_8888,
        alphaType:kit.AlphaType.Premul,colorSpace:kit.ColorSpace.SRGB})
      if (!surface) return false
      const left=box.left-2/scale,top=box.top-2/scale
      try {
        const target=surface.getCanvas()
        target.clear(kit.TRANSPARENT)
        target.scale(scale,scale)
        target.translate(-left,-top)
        paint(target)
        surface.flush()
        tile={key,image:surface.makeImageSnapshot(),scale,bytes:cost,owners:new Set(),
          left:left-origin.x,top:top-origin.y}
      } finally {surface.dispose()}
      while (tiles.size>=512 || bytes+cost>budget) evict(tiles.keys().next().value!)
      if (stats?.frame) stats.frame.cache.builds++
      bytes+=cost
    }
    tiles.set(tile.key,tile)
    owners.set(shape.id,{tile,version,stack,density})
    tile.owners.add(shape.id)
    return blit(ctx,tile,origin.x,origin.y)
  }
  function blit(ctx:Canvas,tile:Tile,x:number,y:number) {
    ctx.save()
    ctx.translate(x+tile.left,y+tile.top)
    ctx.scale(1/tile.scale,1/tile.scale)
    ctx.drawImageOptions(tile.image,0,0,kit.FilterMode.Linear,kit.MipmapMode.None)
    ctx.restore()
    return true
  }
  function report() {
    if (stats?.frame) Object.assign(stats.frame.cache,{entries:tiles.size,bytes})
  }
  return {draw,retain,clear,report,beginFrame(direct=false){builds=0;bypass=direct}}
}
