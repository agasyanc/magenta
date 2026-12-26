import { Point } from "@agasyanc/palka/geometry"
import type { FrameObject, TextObject } from "./document"
import { childrenOf, extent, followFrames, type Item } from "./frames"
import { groupBlocks } from "./images"
import { shapeKnots, affine } from "./knots"
import { bounds } from "./selection"
import { constrainFrame } from "./constraints"

export type Axis="x"|"y"
export type SizeMode="fixed"|"hug"|"fill"
export type Sizing=Record<Axis,SizeMode>
export type Layout={
  direction:"horizontal"|"vertical"
  gap:number
  left:number
  right:number
  top:number
  bottom:number
  alignX:0|0.5|1
  alignY:0|0.5|1
}
export const spacing=["gap","left","right","top","bottom"] as const
export const axes=["x","y"] as const
export function validLayout(layout:Layout) {
  return layout && Object.keys(layout).length===8 && ["horizontal","vertical"].includes(layout.direction) &&
    spacing.every(k=>Number.isFinite(layout[k]) && layout[k]>=0 && layout[k]<=1e6) &&
    [layout.alignX,layout.alignY].every(value=>[0,.5,1].includes(value))
}
export function validSizing(s:Sizing,item:Item) {
  return s && Object.keys(s).length===2 && axes.every(k=>s[k]==="fixed" || s[k]==="fill" ||
    s[k]==="hug" && (item.type==="text" || item.type==="frame" && item.layout))
}
export function sizing(item:Item):Sizing {
  return item.sizing ?? (item.type==="text" ? {x:item.column?"fixed":"hug",y:item.fixedHeight?"fixed":"hug"} : {x:"fixed",y:"fixed"})
}
function basis(frame:FrameObject) {
  const {rotation,shear=0}=frame
  return {
    local(p:Point) {
      const q=p.rotate(-rotation)
      return new Point(q.x-shear*q.y,q.y)
    },
    world(p:Point) {return new Point(p.x+shear*p.y,p.y).rotate(rotation)}
  }
}

// Paint order is also flow order. Reorder roots without splitting subtrees.
export function sortLayout(items:Item[],frame:FrameObject) {
  const {local}=basis(frame)
  const axis=frame.layout!.direction==="horizontal"?"x":"y"
  const positions=new Map<Item,number>()
  const siblings=items.filter(i=>i.parentId===frame.id)
  for (const i of siblings) positions.set(i,local(bounds(extent(i)).center)[axis])
  siblings.sort((a,b)=>positions.get(a)!-positions.get(b)!)
  let n=0
  return items.map(i=>i.parentId===frame.id ? siblings[n++] : i)
}

type Reflow=(text:TextObject)=>void
const epsilon=1e-7
export function arrange(items:Item[],reflow?:Reflow) {
  const frames=items.filter((i):i is FrameObject=>i.type==="frame" && !!i.layout)
  if (!frames.length) return false
  const children=childrenOf(items)
  const branch=(item:Item)=>{
    const result:Item[]=[]
    function visit(i:Item) {
      result.push(i)
      for (const child of children.get(i.id) ?? []) visit(child)
    }
    visit(item)
    return result
  }

  function run(frame:FrameObject,axis:Axis) {
    const l=frame.layout!
    const {local,world}=basis(frame)
    const horizontal=axis==="x"
    const main=horizontal===(l.direction==="horizontal")
    const dimension=horizontal?"width":"height"
    const start=horizontal?l.left:l.top
    const end=horizontal?l.right:l.bottom
    const align=horizontal?l.alignX:l.alignY
    const rows=(children.get(frame.id) ?? []).filter(i=>!i.hidden).map(item=>{
      const mode=sizing(item)[axis]
      const rect=bounds(extent(item).map(local))
      return {item,mode,rect,size:rect[dimension]}
    })
    const gaps=main ? Math.max(0,rows.length-1)*l.gap : 0
    const fills=rows.filter(r=>r.mode==="fill")
    const total=()=>rows.reduce((n,r)=>main?n+r.size:Math.max(n,r.size),gaps)
    // A reparented Fill in a Hug axis uses its last measured size.
    if (sizing(frame)[axis]==="hug") {
      const size=Math.max(1,start+end+total())
      const d=(size-frame[dimension])/2
      if (Math.abs(d)>epsilon) {
        frame.center=frame.center.add(world(horizontal?new Point(d,0):new Point(0,d)))
        frame[dimension]=size
      }
    } else if (fills.length) {
      const occupied=rows.reduce((n,r)=>n+(r.mode==="fill"?0:r.size),gaps)
      const space=frame[dimension]-start-end
      for (const row of fills) row.size=Math.max(1,main?(space-occupied)/fills.length:space)
    }
    const available=frame[dimension]-start-end
    let cursor=local(frame.center)[axis]-frame[dimension]/2+start+(main?(available-total())*align:0)
    for (const {item,rect,size} of rows) {
      const position=cursor+(main?0:(available-size)*align)
      if (main) cursor+=size+l.gap
      const delta=position-rect[axis]
      const resize=rect[dimension]>epsilon && Math.abs(size-rect[dimension])>epsilon
      if (!resize && Math.abs(delta)<epsilon) continue
      const offset=world(horizontal?new Point(delta,0):new Point(0,delta))
      if (item.type==="text" && reflow && resize && Math.abs(item.rotation-frame.rotation)<epsilon) {
        const origin=item.center.subtract(world(new Point(item.width/2,item.height/2)))
        if (horizontal) item.column=size
        else {
          item.column ??= item.width
          item.fixedHeight=size
        }
        reflow(item)
        item.center=origin.add(offset).add(world(new Point(item.width/2,item.height/2)))
        continue
      }
      // Nested layouts place their own children in the outside-in pass.
      let follow:(()=>void)|undefined
      if (item.type==="frame" && !item.layout && resize) follow=constrainFrame(branch(item),item,reflow)
      else if ((item.type==="frame" && !item.layout) || (item.type==="group" && !item.instanceOf))
        follow=followFrames(branch(item),new Set([item]))
      if (!resize && item.type!=="vector") item.center=item.center.add(offset)
      else {
        const block=item.type==="vector"?undefined:groupBlocks(new Set([item]))
        const project=affine(item.type==="vector"?shapeKnots(item):block!.points)
        project(new Point(0,0),p=>{
          if (!resize) return p.add(offset)
          const q=local(p)
          const value=position+(q[axis]-rect[axis])*size/rect[dimension]
          return world(horizontal?new Point(value,q.y):new Point(q.x,value))
        })
        block?.apply()
      }
      follow?.()
    }
  }

  // Resolve width before height so wrapped paragraphs contribute their
  // final line count. Measure Hug inside out, then distribute Fill outside in.
  for (const axis of axes) {
    for (let i=frames.length-1;i>=0;i--) if (sizing(frames[i])[axis]==="hug") run(frames[i],axis)
    for (const frame of frames) run(frame,axis)
  }
  return true
}
