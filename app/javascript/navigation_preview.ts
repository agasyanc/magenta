import { Rectangle } from "@agasyanc/palka/geometry"
import type { Camera } from "@agasyanc/palka/camera"
import type { Canvas, CanvasKit, Image, Surface } from "canvaskit-wasm"
import { viewportTiles } from "./viewport_tiles"

const side=256, gutter=2, stride=side+2*gutter
const maxPixels=8_000_000 // per level, including the initial snapshot
type Piece={image:Image,bounds:Rectangle}
type Level={scale:number,dx:number,dy:number,tiles:Map<string,Piece>,seed?:Piece & {dirty:Set<string>},capacity:number}
type Paint=(target:Canvas,area:Rectangle,tiled:boolean,pass?:number)=>void
const key=(cell:{x:number,y:number})=>cell.x+","+cell.y
const covers=(outer:Rectangle,inner:Rectangle)=>outer.left<=inner.left && outer.top<=inner.top &&
  outer.right>=inner.right && outer.bottom>=inner.bottom

// The base covers the current view. At rest, replace it one region at
// a time. Never composite a transparent replacement over its old pixels.
export function navigationPreview(kit:CanvasKit) {
  let base:Level|undefined,next:Level|undefined
  // Only a completed snapshot can enter the navigation/thumbnail cache.
  let partial:{surface:Surface,plan:object,index:number,bounds:Rectangle,scale:number}|undefined
  let parent:Canvas|undefined
  let previewing=false,builds=0
  function release(level?:Level) {
    level?.seed?.image.delete()
    level?.tiles.forEach(tile=>tile.image.delete())
  }
  function clear() {
    parent=undefined
    partial?.surface.dispose()
    partial=undefined
    release(base)
    release(next)
    base=next=undefined
    previewing=false
  }

  // A verified whole-document nudge changes the grid origin, not its
  // contents. Only integral device pixels preserve the sampling phase.
  function translate(x:number,y:number) {
    if (!base || next || previewing || !Number.isInteger(x*base.scale) || !Number.isInteger(y*base.scale)) return false
    base.dx+=x
    base.dy+=y
    function move(piece:Piece) {
      piece.bounds.x+=x
      piece.bounds.y+=y
    }
    if (base.seed) move(base.seed)
    base.tiles.forEach(move)
    return true
  }

  // Keep the initial snapshot immutable. A dirty grid cell must continue
  // to bypass it even after its replacement has been evicted.
  function invalidate(areas:Rectangle[]) {
    previewing=false
    for (const level of [base,next]) {
      if (!level) continue
      const {scale,seed,dx,dy}=level
      const padding=(gutter+3)/scale
      const damaged=(bounds:Rectangle)=>{
        const padded=bounds.expanded(padding)
        return areas.some(area=>padded.intersects(area))
      }
      if (seed && damaged(seed.bounds)) {
        const b=seed.bounds
        const cells=viewportTiles(new Rectangle(b.x-dx,b.y-dy,b.width,b.height),scale,side,0)
        if (!cells) return clear()
        for (const cell of cells) {
          cell.bounds.x+=dx
          cell.bounds.y+=dy
          if (damaged(cell.bounds)) seed.dirty.add(key(cell))
        }
      }
      for (const [id,tile] of level.tiles) if (damaged(tile.bounds)) {
        tile.image.delete()
        level.tiles.delete(id)
      }
    }
  }

  function begin(ctx:Canvas,bounds:Rectangle,scale:number) {
    const width=Math.round(bounds.width*scale)+2*gutter,height=Math.round(bounds.height*scale)+2*gutter
    const surface=ctx.makeSurface({width,height,colorType:kit.ColorType.RGBA_8888,
      alphaType:kit.AlphaType.Premul,colorSpace:kit.ColorSpace.SRGB})
    if (!surface) return
    try {
      const target=surface.getCanvas()
      target.clear(kit.TRANSPARENT)
      target.translate(gutter-bounds.x*scale,gutter-bounds.y*scale)
      target.scale(scale,scale)
      return surface
    } catch(error){surface.dispose();throw error}
  }
  function capture(ctx:Canvas,bounds:Rectangle,scale:number,paint:Paint,tiled:boolean) {
    const surface=begin(ctx,bounds,scale)
    if(!surface) return
    try {
      paint(surface.getCanvas(),bounds.expanded(gutter/scale),tiled)
      // The parent surface submits the snapshot and its dependencies.
      // Flushing each offscreen target separately serializes GPU work.
      if (tiled) builds++
      return {image:surface.makeImageSnapshot(),bounds}
    } finally {surface.dispose()}
  }

  function clip(ctx:Canvas,box:Rectangle,exclude=false) {
    ctx.clipRect(kit.LTRBRect(box.left,box.top,box.right,box.bottom),
      exclude ? kit.ClipOp.Difference : kit.ClipOp.Intersect,false)
  }
  function blit(ctx:Canvas,piece:Piece,scale:number,native=false) {
    ctx.save()
    clip(ctx,piece.bounds)
    ctx.translate(piece.bounds.x,piece.bounds.y)
    ctx.scale(1/scale,1/scale)
    ctx.drawImageOptions(piece.image,-gutter,-gutter,native ? kit.FilterMode.Nearest : kit.FilterMode.Linear,kit.MipmapMode.None)
    ctx.restore()
  }

  function compose(ctx:Canvas,level:Level,view:Rectangle,native=false) {
    if (level.seed) {
      ctx.save()
      for (const id of level.seed.dirty) {
        const tile=level.tiles.get(id)
        if (tile) clip(ctx,tile.bounds,true)
      }
      blit(ctx,level.seed,level.scale,native)
      ctx.restore()
    }
    for (const [id,tile] of level.tiles) {
      if (!tile.bounds.intersects(view)) continue
      ctx.save()
      if (level.seed && !level.seed.dirty.has(id)) clip(ctx,level.seed.bounds,true)
      blit(ctx,tile,level.scale,native)
      ctx.restore()
    }
  }

  // Retain a ring for reversing direction. Prioritize visible cells and
  // discard obsolete work synchronously before allocating a new image.
  function fill(ctx:Canvas,level:Level,view:Rectangle,paint:Paint,progressive:boolean,pending?:Rectangle[]) {
    if (level.seed && !level.seed.dirty.size && covers(level.seed.bounds,view)) return true
    const shifted=new Rectangle(view.x-level.dx,view.y-level.dy,view.width,view.height)
    const cells=viewportTiles(shifted,level.scale,side,1)
    if (!cells) return
    for (const cell of cells) {
      cell.bounds.x+=level.dx
      cell.bounds.y+=level.dy
    }
    const keep=new Set(cells.map(key))
    const missing=cells.filter(c=>{
      if (!c.visible || level.tiles.has(key(c))) return false
      if (!level.seed || level.seed.dirty.has(key(c))) return true
      const {bounds:b}=c,seed=level.seed.bounds
      return Math.max(view.left,b.left)<seed.left || Math.min(view.right,b.right)>seed.right ||
        Math.max(view.top,b.top)<seed.top || Math.min(view.bottom,b.bottom)>seed.bottom
    })
    const visible=new Set(cells.filter(c=>c.visible).map(key))
    for (const protectedIds of [keep,visible]) {
      if (level.tiles.size+missing.length<=level.capacity) break
      for (const [id,tile] of level.tiles) {
        if (protectedIds.has(id)) continue
        tile.image.delete()
        level.tiles.delete(id)
        if (level.tiles.size+missing.length<=level.capacity) break
      }
    }
    if (level.tiles.size+missing.length>level.capacity && level.seed && !level.seed.bounds.intersects(view)) {
      level.seed.image.delete()
      level.seed=undefined
      level.capacity=Math.floor(maxPixels/(stride*stride))
    }
    if (level.tiles.size+missing.length>level.capacity) return
    const distance=(b:Rectangle)=>Math.abs(b.x+b.width/2-view.x-view.width/2)+Math.abs(b.y+b.height/2-view.y-view.height/2)
    missing.sort((a,b)=>distance(a.bounds)-distance(b.bounds))
    const start=performance.now()
    for (let i=0;i<missing.length;i++) {
      if (progressive && i && (i>=4 || performance.now()-start>=(pending ? 14 : 6))) {
        if (pending) for (let j=i;j<missing.length;j++) pending.push(missing[j].bounds)
        return false
      }
      const cell=missing[i]
      const tile=capture(ctx,cell.bounds,level.scale,paint,true)
      if (!tile) return
      level.tiles.set(key(cell),tile)
    }
    return true
  }

  function render(ctx:Canvas,camera:Camera,ratio:number,w:number,h:number,moving:boolean,paint:Paint,preview?:(ctx:Canvas)=>void,plan?:{passes:readonly unknown[],pacing:ReturnType<typeof import("./render_cache").importPacing>}) {
    builds=0
    if(partial && (plan!==partial.plan || moving || preview)) clear()
    const scale=camera.zoom*ratio
    const width=Math.round(w*ratio),height=Math.round(h*ratio)
    const view=new Rectangle(-camera.pan.x/camera.zoom,-camera.pan.y/camera.zoom,width/scale,height/scale)
    // Align final texel centers with device pixels even after fractional pan.
    const dx=(Math.round(camera.pan.x*ratio)-camera.pan.x*ratio)/scale
    const dy=(Math.round(camera.pan.y*ratio)-camera.pan.y*ratio)/scale
    const samePhase=(d:number)=>Math.abs(d-Math.round(d))<1e-6
    const matches=(level:Level)=>Math.abs(scale/level.scale-1)<1e-10 &&
      samePhase((level.dx-dx)*scale) && samePhase((level.dy-dy)*scale)
    if (preview && !moving) {
      // A large HiDPI snapshot can leave too little room for replacement
      // cells. Drop it if needed and refine directly at the final density.
      if (!base || !matches(base)) {
        if (next && matches(next)) {
          release(base)
          base=next
          next=undefined
        } else clear()
      }
      release(next)
      next=undefined
      previewing=false
      const pending:Rectangle[]=[]
      let done=base && fill(ctx,base,view,paint,true,pending)
      if (done===undefined) {
        clear()
        base={scale,dx,dy,tiles:new Map(),capacity:Math.floor(maxPixels/(stride*stride))}
        done=fill(ctx,base,view,paint,true,pending)
      }
      if (base && done===false) {
        const builder=new kit.PathBuilder()
        for (const b of pending) builder.addRect(kit.LTRBRect(b.left,b.top,b.right,b.bottom))
        const mask=builder.detach()
        builder.delete()
        try {
          ctx.save()
          ctx.clipPath(mask,kit.ClipOp.Difference,false)
          compose(ctx,base,view)
          ctx.restore()
          ctx.save()
          ctx.clipPath(mask,kit.ClipOp.Intersect,false)
          preview(ctx)
          ctx.restore()
        } finally {mask.delete()}
        return "refining"
      }
      if (base && done) {
        compose(ctx,base,view)
        return "detail"
      }
      clear()
    }
    if (base && scale>=base.scale/2 && scale<=base.scale*2) {
      if (next && (moving || !matches(next))) {
        release(next)
        next=undefined
      }
      const covered=fill(ctx,base,view,paint,false)
      if (covered) {
        previewing=moving
        if (!moving && !matches(base)) {
          next ??= {scale,dx,dy,tiles:new Map(),capacity:Math.floor(maxPixels/(stride*stride))}
          const done=fill(ctx,next,view,paint,true)
          if (done===false) {
            ctx.save()
            for (const tile of next.tiles.values()) clip(ctx,tile.bounds,true)
            compose(ctx,base,view)
            ctx.restore()
            compose(ctx,next,view)
            return "refining"
          }
          if (done) {
            release(base)
            base=next
            next=undefined
          } else clear()
        }
        if (base) {
          compose(ctx,base,view)
          return moving ? "navigation" : "detail"
        }
      }
    }
    // A cold page or extreme jump uses one pass instead of traversing
    // the whole scene for each tile. Leave room for edge tiles.
    if(!partial) clear()
    const margin=Math.ceil(Math.max(width,height)*.15)
    // Reserve room for new columns on HiDPI screens instead of filling
    // the entire budget with overscan on the first frame.
    const seedBudget=Math.min(maxPixels,Math.max(6_000_000,(width+8)*(height+8)))
    const pad=Math.min(margin,Math.floor((4096-Math.max(width,height))/2),
      Math.floor((Math.sqrt((width-height)**2+4*seedBudget)-width-height)/4))-gutter
    if (pad<2 || !width || !height) {clear();return}
    const bounds=view.expanded(pad/scale)
    let seed:Piece|undefined
    if(plan && !moving && !preview){
      if(partial && (partial.scale!==scale || !covers(bounds,partial.bounds) || !covers(partial.bounds,bounds))) clear()
      if(!partial){
        const surface=begin(ctx,bounds,scale)
        if(!surface) return
        partial={surface,plan,index:0,bounds,scale}
      }
      const {surface}=partial
      try{
        const target=surface.getCanvas()
        const area=bounds.expanded(gutter/scale)
        const start=performance.now()
        plan.pacing.begin()
        do {
          const depth=target.getSaveCount()
          target.save()
          try {paint(target,area,false,partial.index++)}
          finally {target.restoreToCount(depth)}
        } while(plan.pacing.more(performance.now()-start) && partial.index<plan.passes.length)
        seed={image:surface.makeImageSnapshot(),bounds}
        if(partial.index<plan.passes.length){
          try {blit(ctx,seed,scale)} finally {seed.image.delete()}
          return "refining"
        }
      } catch(error){clear();throw error}
      surface.dispose()
      partial=undefined
    }else seed=capture(ctx,bounds,scale,paint,false)
    if (!seed) return
    const pixels=(width+2*(pad+gutter))*(height+2*(pad+gutter))
    base={seed:{...seed,dirty:new Set()},scale,dx,dy,tiles:new Map(),capacity:Math.floor((maxPixels-pixels)/(stride*stride))}
    blit(ctx,seed,scale)
    return "detail"
  }

  function draw(...args:Parameters<typeof render>) {
    parent=undefined
    const result=render(...args)
    if (result==="detail") parent=args[0]
    return result
  }

  // Borrow the on-screen context only until its owner clears the grid.
  // Never read the on-screen pixels (they include the grid and controls).
  async function thumbnail(width:number,height:number,x:number,y:number,scale:number,pause?:()=>Promise<void>) {
    if (!parent || !base || next || previewing || base.scale<scale || base.scale>scale*4) return
    const view=new Rectangle(x-width/(2*scale),y-height/(2*scale),width/scale,height/scale)
    const {seed,tiles,dx,dy}=base
    if (!seed || seed.dirty.size || !covers(seed.bounds,view)) {
      const cells=viewportTiles(new Rectangle(view.x-dx,view.y-dy,view.width,view.height),base.scale,side,0)
      if (!cells?.length) return
      for (const cell of cells) {
        const id=key(cell)
        if (tiles.has(id)) continue
        if (!seed || seed.dirty.has(id)) return
        const b=cell.bounds
        if (Math.max(view.left,b.left+dx)<seed.bounds.left || Math.min(view.right,b.right+dx)>seed.bounds.right ||
            Math.max(view.top,b.top+dy)<seed.bounds.top || Math.min(view.bottom,b.bottom+dy)>seed.bounds.bottom) return
      }
    }
    // First join the original texels at their native pixel phase. Scaling
    // individual tiles introduces different sampling errors at each origin.
    const left=Math.floor((view.x-dx)*base.scale),top=Math.floor((view.y-dy)*base.scale)
    const info={width:Math.ceil((view.right-dx)*base.scale)-left,
      height:Math.ceil((view.bottom-dy)*base.scale)-top,colorType:kit.ColorType.RGBA_8888,
      alphaType:kit.AlphaType.Premul,colorSpace:kit.ColorSpace.SRGB}
    const surface=parent.makeSurface(info)
    if (!surface) return
    try {
      const ctx=surface.getCanvas()
      ctx.clear(kit.TRANSPARENT)
      ctx.translate(-left-dx*base.scale,-top-dy*base.scale)
      ctx.scale(base.scale,base.scale)
      compose(ctx,base,view,true)
      const snapshot=surface.makeImageSnapshot()
      try {
        const image=snapshot.makeCopyWithDefaultMipmaps()
        if (!image) return
        try {
          const small={...info,width,height}
          const output=parent.makeSurface(small)
          if (!output) return
          try {
            const target=output.getCanvas()
            target.clear(kit.TRANSPARENT)
            target.scale(scale/base.scale,scale/base.scale)
            target.drawImageOptions(image,left-(view.x-dx)*base.scale,top-(view.y-dy)*base.scale,
              kit.FilterMode.Linear,kit.MipmapMode.Linear)
            // Submit first, then let the browser process input while the GPU
            // downsamples. The output owns its pixels across the yield.
            if(pause){
              const owner=parent
              output.flush()
              await pause()
              if(parent!==owner) return
            }
            const pixels=target.readPixels(0,0,{...small,alphaType:kit.AlphaType.Unpremul})
            if (pixels instanceof Uint8Array) return pixels
          } finally {output.dispose()}
        } finally {image.delete()}
      } finally {snapshot.delete()}
    } finally {surface.dispose()}
  }

  function bytes(level?:Level) {
    if (!level) return 0
    const seed=level.seed?.image
    return 4*(level.tiles.size*stride*stride+(seed ? seed.width()*seed.height() : 0))
  }

  return {draw,thumbnail,clear,invalidate,translate,get bytes(){return bytes(base)+bytes(next)+(partial ? partial.surface.width()*partial.surface.height()*4 : 0)},get ready(){return !!base},get previewing(){return previewing},get refining(){return !!next || !!partial},
    get builds(){return builds},get count(){return (base?.tiles.size ?? 0)+(next?.tiles.size ?? 0)}}
}
