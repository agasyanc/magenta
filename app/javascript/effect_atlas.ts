import type { Canvas, CanvasKit, Image } from "canvaskit-wasm"
import type { Rectangle } from "@agasyanc/palka/geometry"
import type { Item } from "./frames"
import type { VectorObject } from "./document"
import { beginEffects, effects } from "./effects"

type Slot={item:VectorObject,x:number,y:number,w:number,h:number,u:number,v:number}

// On a bulk release, pack small silhouettes with identical filters on
// transparent surfaces. Each gets its full footprint and a guard band.
// The tiles replay individual results in the document's paint order.
export function effectAtlas(kit:CanvasKit,items:Item[],boxes:Rectangle[],view:Rectangle,
  scale:number,px:number,py:number) {
  const groups=new Map<string,Slot[]>()
  const lookup=new Map<VectorObject,{image:Image,slot:Slot}>()
  const images:Image[]=[]
  for(let i=0;i<items.length;i++) {
    const item=items[i]
    if(item.type!=="vector" || item.parentId || item.hidden || !item.appearance ||
      !boxes[i].intersects(view) || item.paths.some(p=>p.widths?.length)) continue
    const active=effects(item.appearance).filter(f=>f.visible)
    if(active.length!==1) continue
    const f=active[0],b=boxes[i]
    const x=Math.floor(b.left*scale+px)-3,y=Math.floor(b.top*scale+py)-3
    const w=Math.ceil(b.right*scale+px)+3-x,h=Math.ceil(b.bottom*scale+py)+3-y
    if(!(w>0 && h>0 && w<=96 && h<=96)) continue
    const key=JSON.stringify(f.type==="blur" ? [f.type,f.blur] : [f.type,f.blur,f.x,f.y,...f.color.toArray()])
    const group=groups.get(key) ?? []
    group.push({item,x,y,w,h,u:0,v:0})
    groups.set(key,group)
  }
  const queue:Slot[][]=[]
  for(const group of groups.values()) {
    for(let i=0;i+8<=group.length;i+=128) queue.push(group.slice(i,i+128))
  }
  let budget=12_000_000
  function prepare(ctx:Canvas,paint:(target:Canvas,item:VectorObject)=>void) {
    const start=performance.now()
    while(queue.length) {
      const group=queue.pop()!
      let width=0,height=0,u=0,v=0
      for(const slot of group) {
        if(u+slot.w>1024) {u=0;v=height}
        slot.u=u
        slot.v=v
        u+=slot.w
        width=Math.max(width,u)
        height=Math.max(height,v+slot.h)
      }
      if(height>2048 || width*height>budget) continue
      const surface=ctx.makeSurface({width,height,colorType:kit.ColorType.RGBA_8888,
        alphaType:kit.AlphaType.Premul,colorSpace:kit.ColorSpace.SRGB})
      if(!surface) continue
      try {
        const target=surface.getCanvas()
        target.clear(kit.TRANSPARENT)
        target.scale(scale,scale)
        const finish=beginEffects(kit,target,group[0].item.appearance!)
        for(const s of group) {
          target.save()
          target.translate((px+s.u-s.x)/scale,(py+s.v-s.y)/scale)
          paint(target,s.item)
          target.restore()
        }
        finish?.()
        const image=surface.makeImageSnapshot()
        images.push(image)
        budget-=width*height
        for(const slot of group) lookup.set(slot.item,{image,slot})
      } finally {surface.dispose()}
      if(performance.now()-start>=14 && queue.length) return false
    }
    return true
  }
  function draw(ctx:Canvas,item:VectorObject) {
    const entry=lookup.get(item)
    if(!entry) return false
    const {image,slot:{x,y,u,v,w,h}}=entry
    ctx.drawImageRectOptions(image,kit.XYWHRect(u,v,w,h),
      kit.XYWHRect((x-px)/scale,(y-py)/scale,w/scale,h/scale),kit.FilterMode.Nearest,kit.MipmapMode.None)
    return true
  }
  return {prepare,draw,pending:queue.length>0,
    matches:(density:number,x:number,y:number)=>scale===density && px===x && py===y,
    dispose(){for(const image of images) image.delete()}}
}
