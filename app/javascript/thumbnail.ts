import type { Canvas, CanvasKit } from "canvaskit-wasm"
import type { navigationPreview } from "./navigation_preview"
import type { Item } from "./frames"
import { textureAssets } from "./document"
import type { Checkpoint } from "./editor"
import type { textLayout } from "./text"
import { artworkBounds } from "./copy_image"
import { appearance } from "./appearance"
import { effects } from "./effects"
import { indexedScene,prepareIndex,type SceneIndex } from "./files/package/scene_delta.mjs"

const width=480,height=300,padding=12
type Box={left:number,top:number,right:number,bottom:number}
type Entry={row:string,box:Box,pad:number,parent?:string}
type Raster={
  content:string,index:SceneIndex,box:Box,entries:Map<string,Entry>,pixels?:Uint8Array
  assets:WeakSet<object>,page:string
}
export type Thumbnail={session:object,version:object,bytes:Uint8Array,raster?:Raster}
type Snapshot=Checkpoint & {candidates?:Checkpoint["vertices"]}

function empty():Box {return {left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity}}
function include(target:Box,b:Box){
  target.left=Math.min(target.left,b.left)
  target.top=Math.min(target.top,b.top)
  target.right=Math.max(target.right,b.right)
  target.bottom=Math.max(target.bottom,b.bottom)
}
function sameBox(a:Box,b:Box){
  return a.left===b.left && a.top===b.top && a.right===b.right && a.bottom===b.bottom
}

// Compare committed rows, since live geometry may be mutated in place.
// An index hint is used only after checking all intervening spans.
async function layout(kit:CanvasKit,items:Item[],page:string,rows:Map<string,number>,snapshot:Snapshot,
  previous:Thumbnail|undefined,typography:ReturnType<typeof textLayout>|undefined,
  progress:(fraction:number)=>Promise<void>){
  const raster=previous?.raster
  let base=raster?.page===page ? raster : undefined
  const replacements=new Set<string>()
  if(base) for(const asset of snapshot.assets) if(!base.assets.has(asset)) replacements.add(asset.id)
  const hints=snapshot.vertices ?? snapshot.candidates
  const verified=base && hints && hints.from===previous?.version ?
    indexedScene(base,snapshot.content,hints.indices)?.index : undefined
  const index=verified ?? await prepareIndex(snapshot,f=>progress(.1*f))
  const entries=new Map<string,Entry>(),box=empty()
  const changed=new Set<string>()
  const old=base?.entries
  let start=performance.now()
  for(const item of items){
    if(entries.size%64===0 && performance.now()-start>8){
      await progress(.1+.3*entries.size/items.length)
      start=performance.now()
    }
    const row=index.objects[rows.get(item.id)!]
    let entry=old?.get(item.id)
    if(!entry || entry.row!==row){
      const bounds=artworkBounds(kit,[item],typography)
      // Allow device-space antialiasing and filter rounding in addition
      // to the world-space stroke and effect bounds.
      const pad=3+(item.type==="vector" ? 3*effects(appearance(item)).length : 0)
      entry={row,box:bounds,parent:item.parentId,pad}
      changed.add(item.id)
    } else if(!verified) {
      // After a full reindex, slices must come from the new checkpoint.
      // Keeping equal old strings could pin an entire revision per row.
      entry={...entry,row}
    }
    // A replacement may keep the same asset ID and object row.
    if(replacements.size && (item.type==="image" && replacements.has(item.assetId) ||
      item.type==="vector" && textureAssets(item.appearance).some(id=>replacements.has(id)))) changed.add(item.id)
    entries.set(item.id,entry)
    include(box,entry.box)
  }
  if(base && sameBox(base.box,box)){
    // Insertions and removals preserve the relative order of surviving
    // siblings. A reorder can change the composite even with identical rows.
    const prior=base.entries
    const surviving=items.filter(i=>prior.has(i.id))
    let i=0
    for(const id of base.entries.keys()){
      if(!entries.has(id)) changed.add(id)
      else if(surviving[i++]?.id!==id){base=undefined;break}
    }
  } else base=undefined
  return {base,changed,layout:{content:snapshot.content,index,box,entries,page,assets:new WeakSet(snapshot.assets)}}
}

function regions(entries:Map<string,Entry>,scale:number,x:number,y:number){
  const areas=new Map<string,Box>()
  const children:string[]=[]
  for(const [id,{box:b,pad,parent}] of entries){
    if(parent) children.push(id)
    areas.set(id,{
      left:Math.max(0,Math.floor((b.left-x)*scale+width/2)-pad),
      top:Math.max(0,Math.floor((b.top-y)*scale+height/2)-pad),
      right:Math.min(width,Math.ceil((b.right-x)*scale+width/2)+pad),
      bottom:Math.min(height,Math.ceil((b.bottom-y)*scale+height/2)+pad)
    })
  }
  // Descendants can overflow an unclipped frame. A change to the frame
  // itself affects them all, while a leaf edit can stay local.
  for(const id of children.reverse()){
    const ancestor=areas.get(entries.get(id)!.parent!)
    if(ancestor) include(ancestor,areas.get(id)!)
  }
  return areas
}

export async function thumbnailPNG(kit:CanvasKit,items:Item[],page:string,rows:Map<string,number>|undefined,
  snapshot:Snapshot,previous:Thumbnail|undefined,painter:(items:Item[])=>(ctx:Canvas,item:Item)=>void,
  typography:ReturnType<typeof textLayout>|undefined,progress:(fraction:number)=>Promise<void>,
  tiles?:ReturnType<typeof navigationPreview>["thumbnail"],encode?:(pixels:Uint8Array)=>Promise<Uint8Array>):Promise<Thumbnail>{
  const {version,session}=snapshot
  const plan=rows && await layout(kit,items,page,rows,snapshot,previous,typography,progress)
  // Allow input and cancellation between cold bounds calculation and
  // synchronous GPU readback. A verified edit already has cached bounds.
  if(plan && !plan.base && (tiles || items.length>=200)) await progress(.4)
  const box=plan?.layout.box ?? artworkBounds(kit,items,typography)
  const w=box.right-box.left,h=box.bottom-box.top
  const scale=Math.min((width-2*padding)/w,(height-2*padding)/h)
  const x=box.left+w/2,y=box.top+h/2
  const ids=new Set(items.map(item=>item.id))
  let visible=items
  let dirty:Box[]|undefined
  // Bound intersection work on bulk edits. For small documents a full
  // pass costs less than reading back and patching the entire surface.
  if(plan?.base?.pixels && w>0 && h>0 && plan.changed.size<64){
    if(!plan.changed.size) return {session,version,bytes:previous!.bytes,raster:{...plan.layout,pixels:plan.base.pixels}}
    const before=regions(plan.base.entries,scale,x,y)
    const after=regions(plan.layout.entries,scale,x,y)
    const areas:Box[]=[]
    for(const id of plan.changed){
      for(const b of [before.get(id),after.get(id)])
        if(b && b.left<b.right && b.top<b.bottom) areas.push(b)
    }
    if(!areas.length) return {session,version,bytes:previous!.bytes,raster:{...plan.layout,pixels:plan.base.pixels}}
    visible=items.filter(item=>{
      const b=after.get(item.id)!
      return areas.some(a=>b.left<a.right && b.right>a.left && b.top<a.bottom && b.bottom>a.top)
    })
    if(visible.length<items.length) dirty=areas
  }
  // The tile composite already contains straight RGBA. Skip the CPU
  // surface on the worker path and never patch it with vector samples.
  let source:Uint8Array|undefined
  if(tiles && plan && !dirty && w>0 && h>0){
    try {
      source=await tiles(width,height,x,y,scale)
    } catch {
      // Recheck cancellation and document identity before falling back.
      await progress(.5)
    }
    if(source && encode) return {session,version,bytes:await encode(source),raster:plan.layout}
  }
  const surface=kit.MakeSurface(width,height)
  if(!surface) throw Error("Cannot allocate preview surface.")
  try {
    const ctx=surface.getCanvas()
    ctx.clear(kit.TRANSPARENT)
    const info={width,height,colorType:kit.ColorType.RGBA_8888,alphaType:kit.AlphaType.Unpremul,colorSpace:kit.ColorSpace.SRGB}
    const reused=source && ctx.writePixels(source,width,height,0,0,info.alphaType,info.colorType,info.colorSpace)
    let raster:Raster|undefined=plan?.layout
    if(!reused){
      const roots=visible.filter(item=>!item.parentId || !ids.has(item.parentId))
      const draw=painter(visible)
      if(w>0 && h>0){
        ctx.save()
        ctx.translate(width/2,height/2)
        ctx.scale(scale,scale)
        ctx.translate(-x,-y)
        let start=performance.now()
        for(const [index,item] of roots.entries()){
          if(performance.now()-start>8){
            await progress(plan ? .5+.5*index/roots.length : index/roots.length)
            start=performance.now()
          }
          draw(ctx,item)
        }
        ctx.restore()
      }
      if(plan || encode){
        // Render intersecting roots in paint order without clipping their
        // filter inputs. Commit only dirty pixels, never mutate the last save.
        // Match MakeSurface's unpremultiplied pixel format exactly. A
        // premultiplied round trip changes translucent colors outside edits.
        const fresh=ctx.readPixels(0,0,info)
        if(!(fresh instanceof Uint8Array)) throw Error("Cannot read preview pixels.")
        let pixels=fresh
        if(dirty && plan?.base?.pixels){
          pixels=plan.base.pixels.slice()
          for(const b of dirty) for(let row=b.top;row<b.bottom;row++){
            const offset=(row*width+b.left)*4
            pixels.set(fresh.subarray(offset,offset+4*(b.right-b.left)),offset)
          }
          if(!encode && !ctx.writePixels(pixels,width,height,0,0,info.alphaType,info.colorType,info.colorSpace))
            throw Error("Cannot update preview pixels.")
        }
        if(plan) raster={...plan.layout,pixels}
        // Release the native surface before waiting for the worker.
        if(encode) return encode(pixels).then(bytes=>({session,version,bytes,raster}))
      }
    }
    surface.flush()
    const image=surface.makeImageSnapshot()
    try {
      const bytes=image.encodeToBytes(kit.ImageFormat.PNG)
      if(!bytes) throw Error("Cannot encode preview.")
      return {session,version,bytes:bytes.slice(),raster}
    } finally {image.delete()}
  } finally {surface.dispose()}
}
