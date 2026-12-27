import { Point, Rectangle } from "@agasyanc/palka/geometry"
import type { Canvas, CanvasKit, Image } from "canvaskit-wasm"
import type { Block, VectorObject } from "./document"
import { subtree, type Item } from "./frames"
import { blockCorners } from "./images"
import { artworkBounds } from "./copy_image"
import type { Anchor } from "./geometry"
import { hasSelection, shapeKnots } from "./knots"
import { bounds } from "./selection"

// Replace one contiguous run of roots in paint order. Descendants belong
// to the same layer, but only roots determine the selection handles.
export function transformPreview(items:Item[],selected:Set<Anchor>,blocks=new Set<Block>(),
  typography?:Parameters<typeof artworkBounds>[2]) {
  if (!blocks.size && !selected.size) return
  const roots:Item[]=[],shapes:VectorObject[]=[]
  let count=0,ended=false
  let parentId:string|undefined
  for (const item of items) {
    if (item.type==="vector" ? !hasSelection(item,selected) : !blocks.has(item)) {
      if (roots.length && item.parentId===parentId) ended=true
      continue
    }
    if (!roots.length) parentId=item.parentId
    if (ended || item.parentId!==parentId || item.hidden) return
    if (item.type==="vector") {
      const knots=shapeKnots(item)
      if (!knots.every(n=>selected.has(n))) return
      count+=knots.length
      shapes.push(item)
    }
    roots.push(item)
  }
  if (count!==selected.size || !roots.length) return
  // Insert the layer inside ordinary parent clips. A generated or masked
  // ancestor may render its children more than once or in another space.
  if (parentId) {
    const byId=new Map(items.map(item=>[item.id,item]))
    for (let id:string|undefined=parentId;id;) {
      const parent:Item|undefined=byId.get(id)
      if (!parent || parent.type!=="frame" && (parent.type!=="group" ||
          parent.maskId || parent.vectorEffect || parent.operation || parent.instanceOf)) return
      id=parent.parentId
    }
  }
  if (!blocks.size && count<1024 && !shapes.some(s=>s.appearance || !s.fill)) return
  const members=blocks.size ? subtree(items,roots) : new Set(roots)
  const extra:Item[]=[]
  let direct=false
  for (const item of members) {
    if (item.type==="group" && item.instanceOf) direct=true
    // A non-normal blend needs to see the actual background.
    if (item.type==="vector" && item.appearance?.items.some(layer=>
        layer.visible && "blendMode" in layer && layer.blendMode!=="normal")) direct=true
    if (item.parentId || item.type==="group" && item.vectorEffect || item.type==="text" || item.type==="vector" && (item.appearance || !item.fill)) extra.push(item)
  }
  const points=Array.from(selected,n=>n.p)
  for (const block of blocks) for (const {p} of blockCorners(block)) points.push(p)
  const box=bounds(points)
  function paintArea(kit:CanvasKit) {
    if (!extra.length) return box
    const {left,top,width,height}=artworkBounds(kit,extra,typography)
    if (!Number.isFinite(left)) return box
    return box.copy().expand(new Rectangle(left,top,width,height))
  }
  let matrix=[1,0,0,0,1,0,0,0,1]
  let image:Image|undefined
  let scale=1,left=0,top=0,attempted=false
  let commit:(()=>void)|undefined
  let moving=false
  function move(delta:Point,apply:()=>void) {
    moving=true
    matrix=[1,0,delta.x,0,1,delta.y,0,0,1]
    commit=apply
  }
  function transform(origin:Point,vector:(p:Point)=>Point,apply:()=>void,destination=origin) {
    const x=vector(new Point(1,0)),y=vector(new Point(0,1))
    const offset=destination.subtract(vector(origin))
    matrix=[x.x,y.x,offset.x,x.y,y.y,offset.y,0,0,1]
    commit=apply
  }
  let proxy:Block|undefined
  // Single-object grips work in local axes. Convert the temporary block
  // back to a world transform, including a possible reflection.
  function block(source:Block,next:Block,apply:()=>void) {
    proxy=next
    const sx=next.width/source.width,sy=next.height/source.height*(!!source.flipY===!!next.flipY ? 1 : -1)
    transform(source.center,v=>{
      const local=v.rotate(-source.rotation)
      return new Point(local.x*sx,local.y*sy).rotate(next.rotation)
    },apply,next.center)
  }
  function project(p:Point) {
    const [a,c,x,b,d,y]=matrix
    return new Point(a*p.x+c*p.y+x,b*p.x+d*p.y+y)
  }
  function extent() {
    const [a,c,x,b,d,y]=matrix
    if (!b && !c) return [project(new Point(box.left,box.top)),project(new Point(box.right,box.bottom))]
    // A rotated bounding box can be larger than the rotated artwork.
    let l=Infinity,r=-Infinity,t=Infinity,h=-Infinity
    for (const p of points) {
      const u=a*p.x+c*p.y+x,v=b*p.x+d*p.y+y
      l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);h=Math.max(h,v)
    }
    return [new Point(l,t),new Point(r,h)]
  }
  function capture(kit:CanvasKit,ctx:Canvas,density:number,paint:(target:Canvas)=>void) {
    if (!attempted && !direct) {
      attempted=true
      // Cap the temporary RGBA layer at 4 megapixels, including HiDPI.
      const area=paintArea(kit).expanded(2/density)
      scale=Math.min(density,4094/area.width,4094/area.height,Math.sqrt(3_990_000/(area.width*area.height)))
      left=area.left
      top=area.top
      const width=Math.ceil(area.width*scale),height=Math.ceil(area.height*scale)
      // For extremely spread-out artwork a downsampled bitmap would lose
      // small objects. Keep the matrix and paint vectors directly instead.
      const surface=scale>=density/4 && width && height && ctx.makeSurface({width,height,
        colorType:kit.ColorType.RGBA_8888,alphaType:kit.AlphaType.Premul,colorSpace:kit.ColorSpace.SRGB})
      if (surface) {
        try {
          const layer=surface.getCanvas()
          layer.clear(kit.TRANSPARENT)
          layer.scale(scale,scale)
          layer.translate(-left,-top)
          paint(layer)
          surface.flush()
          image=surface.makeImageSnapshot()
        } finally {surface.dispose()}
      }
    }
  }
  function draw(kit:CanvasKit,ctx:Canvas,density:number,paint:(target:Canvas)=>void) {
    capture(kit,ctx,density,paint)
    ctx.save()
    ctx.concat(matrix)
    if (image) {
      ctx.translate(left,top)
      ctx.scale(1/scale,1/scale)
      ctx.drawImageOptions(image,0,0,kit.FilterMode.Linear,kit.MipmapMode.None)
    } else paint(ctx)
    ctx.restore()
  }
  // Transfer the bitmap and the final pointerup matrix. Geometry may
  // already be committed when this temporary layer is drawn again.
  function takePreview(keyboard=false) {
    if (!image || !keyboard && !commit) return
    const bitmap=image
    image=undefined
    const whole=members.size===items.length
    const ids=new Set(whole ? [] : roots.map(item=>item.id))
    return {bitmap,ids,first:roots[0].id,whole,fresh:true,keyboard,
      shift(delta:Point) {
        matrix[2]+=delta.x
        matrix[5]+=delta.y
        this.fresh=true
      },
      draw(kit:CanvasKit,ctx:Canvas) {
        ctx.save()
        ctx.concat(matrix)
        ctx.translate(left,top)
        ctx.scale(1/scale,1/scale)
        ctx.drawImageOptions(bitmap,0,0,kit.FilterMode.Linear,kit.MipmapMode.None)
        ctx.restore()
      }}
  }
  function clearImage() {
    image?.delete()
    image=undefined
    attempted=false
  }
  function end(apply:boolean) {
    clearImage()
    if (apply) commit?.()
    commit=undefined
  }
  return {shapes,roots,members,parentId,move,capture,takePreview,clearImage,get moving(){return moving},transform,block,project,extent,draw,end,
    outline:(item:Block)=>proxy ?? {...item,center:project(item.center)},
    concat:(ctx:Canvas)=>ctx.concat(matrix)}
}
