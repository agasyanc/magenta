import { readPaintKey } from "./animation"
import { isTexture } from "./texture"
import { Point } from "@agasyanc/palka/geometry"
import type { Canvas, CanvasKit, Paint } from "canvaskit-wasm"
import { encodeAppearance, layers, readColor } from "./appearance"
import { newDocument, parseDocument, pruneImages, newId, type Block, type FrameObject, type MagentaDocument } from "./document"
import { blockCorners, groupBlocks } from "./images"
import { affine, shapeKnots } from "./knots"
import { bounds } from "./selection"

export type Item = MagentaDocument["objects"][number]

export function childrenOf(items:Item[]) {
  const groups = new Map<string|undefined,Item[]>()
  for (const item of items) {
    const group = groups.get(item.parentId)
    if (group) group.push(item)
    else groups.set(item.parentId,[item])
  }
  return groups
}

// Keep sibling paint order, with each container followed by its entire subtree.
export function orderFrames(items:Item[]) {
  if (!items.some(i=>i.parentId!==undefined)) return items
  const children = childrenOf(items)
  const ordered:Item[] = []
  function visit(parent?:string,depth=0) {
    if (depth>128) throw new Error("Too many nested frames")
    for (const item of children.get(parent) ?? []) {
      ordered.push(item)
      if (item.type==="frame") visit(item.id,depth+1)
    }
  }
  visit()
  if (ordered.length!==items.length) throw new Error("Invalid frame hierarchy")
  return ordered
}

export function subtree(items:Item[],roots:Iterable<Item>) {
  const included = new Set(roots)
  const parents = new Set<string>()
  for (const item of items) {
    if (item.parentId && parents.has(item.parentId)) included.add(item)
    if (item.type==="frame" && included.has(item)) parents.add(item.id)
  }
  return included
}

export function contains(frame:FrameObject,p:Point) {
  const local = p.subtract(frame.center).rotate(-frame.rotation)
  return Math.abs(local.x-(frame.shear ?? 0)*local.y)<=frame.width/2 && Math.abs(local.y)<=frame.height/2
}

export function visibleAt(items:Item[],p:Point) {
  const hidden = new Set<string>()
  return items.filter(item=>{
    const visible = !item.parentId || !hidden.has(item.parentId)
    if (item.type==="frame" && (!visible || item.clip && !contains(item,p))) hidden.add(item.id)
    return visible
  })
}

export function frameAt(items:Item[],p:Point,exclude?:Set<Item>) {
  return visibleAt(items,p).reverse().find((i):i is FrameObject=>i.type==="frame" && !exclude?.has(i) && contains(i,p))
}

export function extent(item:Item) {
  return item.type==="vector" ? shapeKnots(item).map(n=>n.p) : blockCorners(item).map(n=>n.p)
}

export function makeFrame(items:Item[],center:Point,width:number,height:number):FrameObject {
  const names = new Set(items.flatMap(i=>i.type==="frame"?[i.name]:[]))
  let number = 1
  while (names.has("Frame "+number)) number++
  return {type:"frame",id:newId(),name:"Frame "+number,center,width,height,rotation:0,color:"#ffffff",clip:true}
}

export function adopt(items:Item[],frame:FrameObject) {
  const corners = extent(frame)
  frame.parentId = items.slice().reverse().find(i=>i.type==="frame" && i!==frame && corners.every(p=>contains(i,p)))?.id
  for (const child of items) {
    if (child===frame || child.parentId!==frame.parentId) continue
    if (extent(child).every(p=>contains(frame,p))) child.parentId=frame.id
  }
}

export function reparent(items:Item[],roots:Item[]) {
  const moving = subtree(items,roots)
  for (const item of roots) {
    if (item.parentId && roots.some(root=>root.id===item.parentId)) continue
    const center = item.type==="vector" ? bounds(extent(item)).center : item.center
    const parent = frameAt(items,center,moving)
    // A frame must fit before joining a new parent. Allow existing children
    // to overlap an edge without losing their current parent.
    const fits = !parent || item.type!=="frame" || item.parentId===parent.id || extent(item).every(p=>contains(parent,p))
    item.parentId=fits ? parent?.id : undefined
  }
}

export function drawContainer(kit:CanvasKit,ctx:Canvas,paint:Paint,frame:FrameObject,children:()=>void,preview?:string) {
  const path = kit.Path.MakeFromSVGString(framePath(frame))!
  paint.setColor(kit.Color(...readColor(preview ?? frame.color).toArray()))
  paint.setStyle(kit.PaintStyle.Fill)
  ctx.drawPath(path,paint)
  ctx.save()
  if (frame.clip) ctx.clipPath(path,kit.ClipOp.Intersect,true)
  path.delete()
  children()
  ctx.restore()
}

export function framePath(frame:FrameObject) {
  return "M"+extent(frame).map(p=>p.x+" "+p.y).join("L")+"Z"
}

// Capture each descendant once. During group transforms project its original
// geometry through the old and new frame bases, including reflections.
export function followFrames(items:Item[],selected:Set<Block>) {
  const transforms = [...selected].flatMap(frame=>{
    if (frame.type!=="frame") return []
    const contents = subtree(items,[frame])
    contents.delete(frame)
    const group = groupBlocks(new Set([...contents].filter((i):i is Block=>i.type!=="vector")))
    const vectors = [...contents].flatMap(i=>i.type==="vector"?shapeKnots(i):[])
    const project = affine([...vectors,...group.points])
    const {center,rotation,width,height,flipY,shear}=frame
    return [()=>{
      project(center,v=>{
        const local = v.rotate(-rotation)
        const y = local.y*frame.height/height*(!!flipY===!!frame.flipY ? 1 : -1)
        const x = (local.x-(shear ?? 0)*local.y)*frame.width/width+(frame.shear ?? 0)*y
        return new Point(x,y).rotate(frame.rotation).add(frame.center.subtract(center))
      })
      group.apply()
    }]
  })
  return ()=>transforms.forEach(update=>update())
}

export function frameSelection(doc:MagentaDocument,roots:Item[]) {
  const included=subtree(doc.objects,roots)
  const ids=new Set([...included].map(item=>item.id))
  const selection=newDocument()
  selection.objects=doc.objects.filter(i=>included.has(i)).map(item=>
    item.parentId && !ids.has(item.parentId) ? {...item,parentId:undefined} : item)
  selection.assets=doc.assets
  pruneImages(selection)
  return selection
}

// Parse a detached document first, then remap all owner and asset references.
// Nested point and layer IDs are local to the new owners and stay unchanged.
export function unpackFrames(content:string,doc:MagentaDocument,center:Point) {
  const source=parseDocument(content)
  if (!source.objects.some(item=>item.type==="frame")) throw new Error("Missing frame")
  const assets=[...doc.assets]
  const resources=new Map<string,string>()
  for (const asset of source.assets) {
    let target=assets.find(a=>a.data===asset.data)
    if (!target) { target={id:newId(),data:asset.data}; assets.push(target) }
    resources.set(asset.id,target.id)
  }
  const ids=new Map(source.objects.map(item=>[item.id,newId()]))
  const roots=source.objects.filter(item=>!item.parentId)
  const delta=center.subtract(bounds(roots.flatMap(extent)).center)
  for (const item of source.objects) {
    item.id=ids.get(item.id)!
    if (item.parentId) item.parentId=ids.get(item.parentId)
    if (item.type==="vector") {
      for (const path of item.paths) for (const node of path.nodes) node.p=node.p.add(delta)
      if (item.appearance) for (const layer of layers(item.appearance)) {
        const paint=layer.paint
        if (isTexture(paint)) item.appearance=item.appearance.update(layer.id,{paint:paint.with({asset:resources.get(paint.asset)!})})
      }
    } else {
      item.center=item.center.add(delta)
      if (item.type==="image") item.assetId=resources.get(item.assetId)!
    }
    if (item.tracks) item.tracks=item.tracks.map(track=>{
      const path=track.path, last=path.at(-1)
      if (path[0]==="appearance") return {...track,keys:track.keys.map(key=>{
        let stack = readPaintKey(key.value)
        for (const layer of layers(stack)) {
          if (isTexture(layer.paint)) stack=stack.update(layer.id,{paint:layer.paint.with({asset:resources.get(layer.paint.asset)!})})
        }
        return {...key,value:JSON.stringify(encodeAppearance(stack))}
      })}
      if (last==="assetId" || last==="asset")
        return {...track,keys:track.keys.map(k=>({...k,value:resources.get(String(k.value))!}))}
      if ((path[0]==="center" || path[0]==="node" && path[2]==="p") && (last==="x" || last==="y"))
        return {...track,keys:track.keys.map(k=>({...k,value:Number(k.value)+delta[last]}))}
      return track
    })
  }
  return {items:source.objects,roots,assets}
}
