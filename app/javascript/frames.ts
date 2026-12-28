import { assetPayload, imageData } from "./binary_asset"
import type { ImportPlan } from "./files/import_plan"
import { blendBounds } from "./blend"
import { effectBounds, scaleEffect } from "./vector_effects"
import { isOperand, validEffectSources } from "./path_operations"
import { readPaintKey } from "./animation"
import { isTexture } from "./texture"
import { positionOf } from "./strokes"
import { Point } from "@agasyanc/palka/geometry"
import type { Canvas, CanvasKit, Paint } from "canvaskit-wasm"
import { appearance, encodeAppearance, layers, readColor } from "./appearance"
import { hasGeometry, newDocument, parseDocument, pruneImages, newId, type Block, type FrameObject, type GroupObject, type MagentaDocument } from "./document"
import { blockCorners, groupBlocks } from "./images"
import { affine, shapeKnots } from "./knots"
import { bounds } from "./selection"

export type Item = MagentaDocument["objects"][number]

export function container(item:Item):item is FrameObject|GroupObject {
  return item.type==="frame" || item.type==="group"
}

export function outlineMetrics(group:GroupObject,first:Item) {
  const stroke=first.type==="vector" ?
    layers(appearance(first)).slice().reverse().find(l=>l.visible && l.kind==="stroke") : undefined
  const side=first.type==="vector" && stroke?.kind==="stroke" ? positionOf(stroke,first) : "center"
  const width=group.vectorEffect?.width || (stroke?.kind==="stroke" ? stroke.width : 4)
  return {width,factor:side==="inside" ? -1 : side==="outside" ? 1 : .5}
}

export function fitGroupBounds(group:GroupObject,members:Item[]) {
  // Plain groups need only the extrema of the control hull. Constructing
  // editor Handle instances for every tangent is costly on imported paths.
  if(!group.vectorEffect && !group.rotation && !group.shear && members.length>=32){
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
    function include(x:number,y:number){
      l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y)
    }
    for(const item of members){
      if(item.type!=="vector"){
        for(const p of extent(item)) include(p.x,p.y)
        continue
      }
      for(const path of item.paths) for(const {p,left,right} of path.nodes){
        include(p.x,p.y)
        if(left) include(p.x+left.x,p.y+left.y)
        if(right) include(p.x+right.x,p.y+right.y)
      }
    }
    if(l===Infinity) return false
    group.center=new Point(l+(r-l)/2,t+(b-t)/2)
    group.width=Math.max(.01,r-l)
    group.height=Math.max(.01,b-t)
    return true
  }
  let points=members.flatMap(extent)
  if (group.vectorEffect?.kind==="blend") points=blendBounds(group,members) ?? points
  else if (group.vectorEffect && points.length) {
    const outline=group.vectorEffect.kind==="outline" ? outlineMetrics(group,members[0]) : undefined
    points=effectBounds(group,points,outline ? outline.width*Math.max(0,outline.factor) : 0)
  }
  if (!points.length) return false
  const shear=group.shear ?? 0
  const box=!group.rotation && !shear ? bounds(points) : bounds(points.map(p=>{
    const local=p.rotate(-group.rotation)
    return new Point(local.x-shear*local.y,local.y)
  }))
  group.center=new Point(box.center.x+shear*box.center.y,box.center.y).rotate(group.rotation)
  group.width=Math.max(.01,box.width)
  group.height=Math.max(.01,box.height)
  return true
}

// Refit from the leaves upwards, retaining each group's rotated and
// sheared basis. Descendants always keep their world coordinates.
export function fitGroups(items:Item[]) {
  if (!items.some(item=>item.type==="group")) return items
  const children=childrenOf(items)
  const empty=new Set<Item>()
  for (let i=items.length-1;i>=0;i--) {
    const group=items[i]
    if (group.type!=="group" || group.instanceOf) continue
    const members=(children.get(group.id) ?? []).filter(child=>!empty.has(child))
    if (group.operation && (members.length<2 || !members.every(isOperand))) delete group.operation
    if (group.maskId && !members.some(child=>child.id===group.maskId)) {
      delete group.maskId
      delete group.maskInverted
    }
    if (group.vectorEffect && !validEffectSources(group.vectorEffect,members)) delete group.vectorEffect
    if (!fitGroupBounds(group,members)) empty.add(group)
  }
  return empty.size ? items.filter(item=>!empty.has(item)) : items
}

// Each item is directly editable in its nearest enclosing group. Ordinary
// frames are transparent to this scope and retain their usual hit testing.
export function groupScopes(items:Item[]) {
  const scopes=new Map<string,string>()
  const groups=new Map<string,GroupObject>()
  const frames=new Map<string,FrameObject>()
  for (const item of items) {
    const parent=item.parentId
    const scope=parent && (groups.has(parent) ? parent : scopes.get(parent))
    if (scope) scopes.set(item.id,scope)
    if (item.type==="group") groups.set(item.id,item)
    if (item.type==="frame") frames.set(item.id,item)
  }
  return {scopes,groups,frames}
}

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
      if (container(item)) visit(item.id,depth+1)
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
    if (container(item) && included.has(item)) parents.add(item.id)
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
    if (container(item) && (!visible || item.type==="frame" && item.clip && !contains(item,p))) hidden.add(item.id)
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

export function adopt(items:Item[],frame:FrameObject,scope?:string) {
  const corners = extent(frame)
  frame.parentId = items.slice().reverse().find(i=>i.type==="frame" && i!==frame && corners.every(p=>contains(i,p)))?.id ?? scope
  for (const child of items) {
    if (child===frame || child.parentId!==frame.parentId) continue
    if (extent(child).every(p=>contains(frame,p))) child.parentId=frame.id
  }
}

export function reparent(items:Item[],roots:Item[],scope?:string) {
  if (!roots.length) return
  const containers=items.filter(container)
  if (!containers.length) return
  const moving = subtree(items,roots)
  if (moving.size===items.length && roots.every(item=>item.parentId===scope)) return
  const ids=new Set(roots.map(item=>item.id))
  for (const item of roots) {
    if (item.parentId && ids.has(item.parentId)) continue
    const center = item.type==="vector" ? bounds(extent(item)).center : item.center
    const parent = frameAt(containers,center,moving)
    // A frame must fit before joining a new parent. Allow existing children
    // to overlap an edge without losing their current parent.
    const fits = !parent || item.type!=="frame" || item.parentId===parent.id || extent(item).every(p=>contains(parent,p))
    item.parentId=(fits ? parent?.id : undefined) ?? scope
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

export function framePath(frame:FrameObject|GroupObject) {
  return "M"+extent(frame).map(p=>p.x+" "+p.y).join("L")+"Z"
}

// Capture each descendant once. During group transforms project its original
// geometry through the old and new frame bases, including reflections.
export function followFrames(items:Item[],selected:Set<Block>) {
  const roots=[...selected].filter(container)
  if (!roots.length) return ()=>{}
  const children=childrenOf(items)
  const transforms = roots.map(frame=>{
    const contents = new Set(children.get(frame.id))
    for (const child of contents) {
      if (container(child)) for (const item of children.get(child.id) ?? []) contents.add(item)
    }
    const group = groupBlocks(new Set([...contents].filter((i):i is Block=>i.type!=="vector")))
    const vectors = [...contents].flatMap(i=>i.type==="vector"?shapeKnots(i):[])
    const effects=[frame,...contents].flatMap(item=>{
      if (item.type!=="group" || !item.vectorEffect) return []
      const {vectorEffect,width,height}=item
      return [()=>{item.vectorEffect=scaleEffect(vectorEffect,item.width/width,item.height/height)}]
    })
    const project = affine([...vectors,...group.points])
    const {center,rotation,width,height,flipY,shear}=frame
    return ()=>{
      project(center,v=>{
        const local = v.rotate(-rotation)
        const y = local.y*frame.height/height*(!!flipY===!!frame.flipY ? 1 : -1)
        const x = (local.x-(shear ?? 0)*local.y)*frame.width/width+(frame.shear ?? 0)*y
        return new Point(x,y).rotate(frame.rotation).add(frame.center.subtract(center))
      })
      group.apply()
      for (const update of effects) update()
    }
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
  if (!source.objects.some(container) && !source.objects.some(hasGeometry)) throw new Error("Missing frame")
  return placeArtwork(source,doc,center)
}

function sameOriginal(a:ReturnType<typeof assetPayload>,b:ReturnType<typeof assetPayload>){
  if(a===b) return true
  if(typeof a==="string") return typeof b!=="string" && a.length===4*Math.ceil(b.length/3) && a===imageData(b)
  if(typeof b==="string") return sameOriginal(b,a)
  return a.length===b.length && a.every((byte,i)=>byte===b[i])
}

export function placeArtwork(source:MagentaDocument|ImportPlan,doc:MagentaDocument,center:Point) {
  // Native copies may share IDs with their destination. A detached import
  // already has fresh IDs, including every point of the new paths.
  const fresh="anchorBounds" in source
  const assets=[...doc.assets]
  const resources=new Map<string,string>()
  for (const asset of source.assets) {
    const data=assetPayload(asset)
    let target=assets.find(a=>sameOriginal(assetPayload(a),data))
    if (!target) { target=fresh ? asset : {id:newId(),data:asset.data}; assets.push(target) }
    resources.set(asset.id,target.id)
  }
  const ids=fresh ? undefined : new Map(source.objects.map(item=>[item.id,newId()]))
  const roots=source.objects.filter(item=>!item.parentId)
  const delta=center.subtract(fresh ? (source.viewport ?? source.anchorBounds).center : bounds(roots.flatMap(extent)).center)
  for (const item of source.objects) {
    if (ids) {
      item.id=ids.get(item.id)!
      if (item.type==="group" && item.maskId) item.maskId=ids.get(item.maskId)!
      if (item.parentId) item.parentId=ids.get(item.parentId)
    }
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
  return {items:source.objects,roots,assets,resources}
}
