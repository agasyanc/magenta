import { cubicPoint, cubicExtrema } from "@agasyanc/palka/bezier"
import { Matrix, Point, Rectangle } from "@agasyanc/palka/geometry"
import type { CanvasKit, TypefaceFontProvider } from "canvaskit-wasm"
import { sampleObject, initialPose, type Pose } from "./animation"
import { layoutFrame, type Typography } from "./animated_text"
import { blendResult } from "./blend"
import { appearance, layers } from "./appearance"
import { effects } from "./effects"
import { roundedPath } from "./corners"
import { artwork, definitions, portableItems } from "./components"
import { artworkBounds } from "./copy_image"
import { newId, activePage, viewPage, type MagentaDocument, type VectorObject } from "./document"
import { childrenOf, extent, subtree, type Item } from "./frames"
import { gradientFrame } from "./gradients"
import { layerState } from "./layers"
import { outlineText } from "./outlines"
import { booleanResult, transformOperand, type Operand } from "./path_operations"
import { bounds } from "./selection"
import { frameTimes, type TimelineView } from "./timing"
import { copyTransforms, maxMultiplicity, pathEffect } from "./vector_effects"

export type ExportTarget = {kind:"page"} | {kind:"frame",id:string} | {kind:"selection",ids:readonly string[]}
export type ExportRequest = {target:ExportTarget,pageId?:string,time?:number,view?:TimelineView,clipboard?:boolean}
export type Placement = {matrix:Matrix,opacity:number}
export type ExportPlan = ReturnType<typeof planExport>

function intersection(a:Rectangle|undefined,b:Rectangle|undefined) {
  if (!a || !b) return
  const x=Math.max(a.left,b.left),y=Math.max(a.top,b.top)
  const w=Math.min(a.right,b.right)-x,h=Math.min(a.bottom,b.bottom)-y
  if (w>0 && h>0) return new Rectangle(x,y,w,h)
}

function targets(doc:MagentaDocument,target:ExportTarget) {
  if (target.kind==="page") return doc.objects
  const ids=new Set(target.kind==="frame"?[target.id]:target.ids)
  const roots=doc.objects.filter(item=>ids.has(item.id))
  if (!roots.length || roots.length!==ids.size || target.kind==="frame" && roots[0].type!=="frame")
    throw Error("Invalid export target.")
  const selected=subtree(doc.objects,roots)
  const ancestors=new Set<string>(),masks=new Set<string>(),maskSources=new Set<string>()
  for (let i=doc.objects.length-1;i>=0;i--) {
    const item=doc.objects[i]
    if (!selected.has(item) && !ancestors.has(item.id)) continue
    if (item.parentId) ancestors.add(item.parentId)
    if (item.type==="group" && item.maskId && !selected.has(item)) {
      // A mask selected on its own is artwork, not a clip over an empty group.
      if (ids.has(item.maskId) || ancestors.has(item.maskId)) maskSources.add(item.id)
      else masks.add(item.maskId)
    }
  }
  const dependencies=subtree(doc.objects,doc.objects.filter(i=>masks.has(i.id)))
  const result:Item[]=[]
  for (const item of doc.objects) {
    if (target.kind==="frame" && item.type==="frame" && item.id===target.id) result.push({...item,clip:true})
    else if (selected.has(item) || dependencies.has(item)) result.push(item)
    else if (ancestors.has(item.id)) {
      // Retain parent transforms and clipping without drawing unrelated artwork.
      if (item.type==="frame") result.push({...item,color:"#00000000"})
      if (item.type==="group") result.push({...item,operation:undefined,vectorEffect:undefined,
        maskId:maskSources.has(item.id) ? undefined : item.maskId})
    }
  }
  return result
}

// Project the actual cubic before finding extrema. Rotating a local AABB
// would introduce empty margins even for a circle.
function fillBounds(shape:VectorObject,world:Matrix) {
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  const identity=world.is_identity()
  const map=(p:Point)=>identity ? p : world.transformPoint(p)
  function include(p:Point) {
    left=Math.min(left,p.x)
    top=Math.min(top,p.y)
    right=Math.max(right,p.x)
    bottom=Math.max(bottom,p.y)
  }
  for (const contour of shape.paths) {
    const {nodes,closed}=roundedPath(contour)
    for (let i=0;i<nodes.length;i++) {
      const a=nodes[i],b=nodes[i+1] ?? (closed ? nodes[0] : undefined)
      const p0=map(a.p)
      include(p0)
      if (!b || !a.right && !b.left) continue
      const p3=map(b.p)
      const curve={p0,p1:a.right ? map(a.p.add(a.right)) : p0,p2:b.left ? map(b.p.add(b.left)) : p3,p3}
      for (const t of cubicExtrema(curve,0)) include(cubicPoint(curve,t))
    }
  }
  if (right>left && bottom>top) return new Rectangle(left,top,right-left,bottom-top)
}

// Evaluate component tracks in definition coordinates first. Scaling or
// rotating already detached geometry would leave motion vectors unscaled.
function animatedItems(doc:MagentaDocument,items:Item[],typography?:Typography) {
  const projection=new Map<string,Matrix>()
  const sources=definitions(doc)
  function expand(item:Item):Item[] {
    if (item.type!=="group" || !item.instanceOf) return [item]
    const source=sources.get(item.instanceOf)!
    const group=source.group
    const [, ...children]=artwork(source,item,typography?.reflow).items
    const ids=new Map([[group.id,item.id]])
    for (const child of children) ids.set(child.id,newId())
    const root={...item,instanceOf:undefined,maskId:group.maskId && ids.get(group.maskId),maskInverted:group.maskInverted}
    const scaleY=item.height/group.height*(!!item.flipY===!!group.flipY ? 1 : -1)
    projection.set(item.id,Matrix.translation(item.center.x,item.center.y).rotate(item.rotation)
      .multiply(new Matrix(1,0,item.shear ?? 0,1)).scale(item.width/group.width,scaleY)
      .multiply(new Matrix(1,0,-(group.shear ?? 0),1)).rotate(-group.rotation).translate(-group.center.x,-group.center.y))
    return [root,...children.flatMap(child=>{
      const copy={...child,id:ids.get(child.id)!,parentId:ids.get(child.parentId!)}
      if (copy.type==="group" && copy.maskId) copy.maskId=ids.get(copy.maskId)
      return expand(copy)
    })]
  }
  return {expanded:items.flatMap(expand),projection}
}

// A synchronous render pass borrows the committed scene. Never retain these
// references across an await. Async batches must supply their own snapshot.
export function planExport(kit:CanvasKit,document:MagentaDocument,request:ExportRequest,
  typography?:Typography,fonts?:TypefaceFontProvider) {
  const {target,time,view,pageId=activePage(document)}=request
  const doc=viewPage(document,pageId)
  if (activePage(doc)!==pageId) throw Error("Unknown export page.")
  if (time!==undefined && (!Number.isFinite(time) || time<0)) throw Error("Invalid export time.")
  const selected=targets(doc,target)
  const {expanded,projection}=time===undefined ?
    {expanded:portableItems(doc,selected,typography?.reflow),projection:new Map<string,Matrix>()} :
    animatedItems(doc,selected,typography)
  const clocks=time===undefined ? undefined : frameTimes(expanded,time,view)
  const poses=new Map<string,{pose:Pose,pivot:Point}>()
  const sampled=expanded.map(source=>{
    if (!clocks || !source.tracks?.length) return source
    const {item,pose}=sampleObject(source,clocks.get(source.parentId ?? "")!)
    const center=source.type==="vector" ? gradientFrame(source).world({x:.5,y:.5}) : source.center
    if (source.type==="text" && item.type==="text" && typography) layoutFrame(typography,source,item)
    poses.set(source.id,{pose,pivot:center.add(new Point(pose.pivotX,pose.pivotY))})
    return pose.visible && pose.opacity>0 ? item : {...item,hidden:true}
  })
  const {hidden}=layerState(sampled)
  const tree=childrenOf(sampled)
  const placements=new Map<Item,Placement>()
  const items:Item[]=[]
  const operand=(item:Operand)=>({item,...(poses.get(item.id) ?? {pose:initialPose,pivot:new Point()})})
  function visit(source:Item) {
    if (hidden.has(source.id)) return
    let item=source,alpha=1
    if (source.type==="group" && (source.operation || pathEffect(source.vectorEffect))) {
      const result=booleanResult(kit,source,tree,clocks?operand:undefined,a=>alpha*=a)
      if (!result) return
      item=result
    }
    const blend=item.type==="group" && item.vectorEffect?.kind==="blend"
    if (blend && item.type==="group") item={...item,vectorEffect:undefined}
    items.push(item)
    const data=poses.get(source.id)
    const instance=projection.get(source.id)
    if (data || alpha!==1 || instance) {
      const {pose:p,pivot:q}=data ?? {pose:initialPose,pivot:new Point()}
      const matrix=Matrix.translation(q.x+p.x,q.y+p.y).rotate(p.rotation)
        .multiply(new Matrix(p.scaleX,0,p.shear,p.scaleY)).translate(-q.x,-q.y)
      placements.set(item,{matrix:instance ? matrix.multiply(instance) : matrix,opacity:alpha*p.opacity})
    }
    if (item.type!=="group" && item.type!=="frame") return
    const members=tree.get(item.id) ?? []
    if (blend && source.type==="group") {
      const shapes=blendResult(source,members.map(child=>{
        const data=poses.get(child.id)
        return child.type==="vector" && data ? transformOperand(child,data.pose,data.pivot) : child
      }))
      const first=poses.get(shapes[0]?.id)?.pose.opacity ?? 1
      const last=poses.get(shapes.at(-1)?.id ?? "")?.pose.opacity ?? 1
      shapes.forEach((shape,i)=>{
        items.push(shape)
        const opacity=first+(last-first)*i/Math.max(1,shapes.length-1)
        if (opacity!==1) placements.set(shape,{matrix:new Matrix(),opacity})
      })
    } else for (const child of members) visit(child)
  }
  for (const root of tree.get(undefined) ?? []) visit(root)
  const groups=childrenOf(items)
  const outlines=new Map<Item,VectorObject[]>()
  function measure(item:Item,parent:Matrix,multiplicity=1):Rectangle|undefined {
    const placement=placements.get(item)
    const world=placement ? parent.multiply(placement.matrix) : parent
    if (item.type==="vector" || item.type==="text") {
      let shapes:Item[]=[item]
      if (item.type==="text" && typography && fonts) {
        const paths=outlineText(item,typography.layout(item),fonts,false)
        outlines.set(item,paths)
        shapes=paths
      }
      let result:Rectangle|undefined
      for (const shape of shapes) {
        if (shape.type==="vector") {
          const stack=appearance(shape)
          const visible=layers(stack).filter(l=>l.visible && l.opacity>0)
          if (!visible.length) continue
          if (!visible.some(l=>l.kind==="stroke") && !effects(stack).some(e=>e.visible)) {
            const rect=fillBounds(shape,world)
            if (rect) result=result ? result.expand(rect) : rect
            continue
          }
        }
        const b=artworkBounds(kit,[shape],typography,0)
        if (!(b.width>0 && b.height>0)) continue
        const rect=world.transformRectangle(new Rectangle(b.left,b.top,b.width,b.height))
        result=result ? result.expand(rect) : rect
      }
      return request.clipboard && result ? result.expanded(1) : result
    }
    if (item.type==="image") return bounds(extent(item).map(p=>world.transformPoint(p)))
    const members=groups.get(item.id) ?? []
    const mask=item.type==="group" && item.maskId
    const copies=item.type==="group" && item.vectorEffect ? copyTransforms(item,members.flatMap(extent)) : []
    const count=multiplicity*(1+copies.length)
    let content:Rectangle|undefined,clip:Rectangle|undefined
    for (const child of members) {
      const box=measure(child,world,count)
      if (child.id===mask) {clip=box;continue}
      if (box) content=content ? content.expand(box) : box
    }
    if (item.type==="frame") {
      const frame=bounds(extent(item).map(p=>world.transformPoint(p)))
      if (shells.has(item.id)) return item.clip ? intersection(content,frame) : content
      return item.clip || !content ? frame : frame.expand(content)
    }
    if (mask && !item.maskInverted && members.some(m=>m.id===mask)) content=intersection(content,clip)
    if (item.vectorEffect?.kind==="surfaceEnvelope") return bounds(extent(item).map(p=>world.transformPoint(p)))
    if (content && copies.length && count<=maxMultiplicity && world.isInvertible) {
      const original=content.copy()
      const inverse=world.inverted()
      for (const copy of copies) content=content.expand(world.multiply(copy).multiply(inverse).transformRectangle(original))
    }
    return content
  }
  const roots=groups.get(undefined) ?? []
  const shells=new Set<string>()
  if (target.kind==="selection") {
    const ids=new Set(target.ids)
    for (const item of items) {
      if (item.parentId && ids.has(item.parentId)) ids.add(item.id)
      if (item.type==="frame" && !ids.has(item.id)) shells.add(item.id)
    }
  }
  let box:Rectangle|undefined,transform=new Matrix()
  if (target.kind==="frame") {
    const frame=items.find(i=>i.id===target.id)
    if (frame?.type==="frame") {
      const basis=Matrix.translation(frame.center.x,frame.center.y).rotate(frame.rotation)
        .multiply(new Matrix(1,0,frame.shear ?? 0,1)).translate(-frame.width/2,-frame.height/2)
      let world=new Matrix()
      const byId=new Map(items.map(item=>[item.id,item]))
      for(let node:Item|undefined=frame;node;node=node.parentId ? byId.get(node.parentId) : undefined){
        const placement=placements.get(node)
        if (placement) world=placement.matrix.multiply(world)
      }
      transform=world.multiply(basis).inverted()
      box=new Rectangle(0,0,frame.width,frame.height)
    }
  } else for (const root of roots) {
    const rect=measure(root,transform)
    if (rect) box=box ? box.expand(rect) : rect
  }
  if (!box || !box.to_xywh.every(Number.isFinite) || !(box.width>0 && box.height>0))
    throw Error("There is nothing to export.")
  return {box,items,groups,roots,placements,transform,outlines}
}

export function outputSize(plan:Pick<ExportPlan,"box">,scale:number) {
  if (!(scale>0 && Number.isFinite(scale))) throw Error("Invalid export scale.")
  // A requested integer width divided by a fractional extent may round
  // back to a value a few ulps above that integer.
  const pixels=(n:number)=>Math.max(1,Math.ceil(n-2*Number.EPSILON*n))
  const width=pixels(plan.box.width*scale),height=pixels(plan.box.height*scale)
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height)) throw Error("Invalid output dimensions.")
  return {width,height}
}

export function rasterSize(plan:Pick<ExportPlan,"box">,scale:number) {
  const {width,height}=outputSize(plan,scale)
  if (width>8192 || height>8192 || width*height>16_777_216) throw Error("Export too large. Choose a smaller scale.")
  return {width,height}
}
