import { constrainFrame } from "./constraints"
import { Point } from "@agasyanc/palka/geometry"
import type { Block, TextObject } from "./document"
import type { Anchor } from "./geometry"
import { followFrames, type Item } from "./frames"
import { blockCorners, groupBlocks } from "./images"
import { affine, shapeKnots } from "./knots"
import { bounds } from "./selection"

export type Field = "x"|"y"|"width"|"height"|"rotation"
export type Axis = "x"|"y"
export type Alignment = 0|0.5|1|"distribute"
export const radians = Math.PI/180

export function properties(items:Item[], roots:Item[], selected:Set<Anchor>,
  reflow?: (item:TextObject)=>void) {
  const parts = roots.map(item=>{
    if (item.type!=="vector") return {item,points:blockCorners(item)}
    const knots = shapeKnots(item)
    return {item,points:selected.size ? knots.filter(n=>selected.has(n)) : knots}
  }).filter(part=>part.points.length)
  if (!parts.length) return
  const points = parts.flatMap(part=>part.points)
  const box = bounds(points.map(n=>n.p))
  const first = parts[0].item
  const block = parts.length===1 && first.type!=="vector" ? first : undefined
  const origin = block ? points[0].p : new Point(box.x,box.y)
  const values = {x:origin.x,y:origin.y,width:block?.width ?? box.width,
    height:block?.height ?? box.height,rotation:(block?.rotation ?? 0)/radians}

  function translate({item,points}:typeof parts[number],delta:Point) {
    if (!delta.x && !delta.y) return
    if (item.type==="vector") affine(points)(new Point(0,0),v=>v.add(delta))
    else {
      const follow=followFrames(items,new Set([item]))
      item.center=item.center.add(delta)
      follow()
    }
  }

  function change(field:Field,value:number,linked:boolean) {
    const delta=value-values[field]
    if (field==="x" || field==="y") {
      const offset=field==="x" ? new Point(delta,0) : new Point(0,delta)
      parts.forEach(part=>translate(part,offset))
      return
    }
    const turn=field==="rotation"
    if (!turn && (value<=0 || !values[field])) return
    const scale=turn ? 1 : value/values[field]
    const sx=linked || field==="width" ? scale : 1
    const sy=linked || field==="height" ? scale : 1
    if (block) {
      const follow=turn || block.type==="group" ? followFrames(items,new Set([block])) :
        block.type==="frame" && !block.layout ? constrainFrame(items,block,reflow) : undefined
      if (turn) block.rotation=value*radians
      else {
        const w=Math.max(0.01,field==="width" ? value : block.width*sx)
        const h=Math.max(0.01,field==="height" ? value : block.height*sy)
        if (block.type==="text" && reflow) {
          block.column=Math.max(1,w)
          if (linked || field==="height" || block.fixedHeight) block.fixedHeight=Math.max(1,h)
          reflow(block)
        } else {
          block.width=w
          block.height=h
        }
        block.center=block.center.add(origin.subtract(blockCorners(block)[0].p))
      }
      follow?.()
      return
    }
    const blocks=new Set<Block>()
    const vectors=parts.flatMap(({item,points})=>{
      if (item.type==="vector") return points
      blocks.add(item)
      return []
    })
    const follow=followFrames(items,blocks)
    const group=groupBlocks(blocks)
    affine([...vectors,...group.points])(turn ? box.center : origin,
      v=>turn ? v.rotate(value*radians) : new Point(v.x*sx,v.y*sy))
    group.apply()
    follow()
  }

  function align(axis:Axis,mode:Alignment) {
    const size=axis==="x" ? "width" : "height"
    if (parts.length<(mode==="distribute" ? 3 : 2)) return
    const entries=parts.map(part=>({part,b:bounds(part.points.map(n=>n.p))}))
    entries.sort((a,b)=>a.b[axis]-b.b[axis])
    const last=entries.at(-1)!.b
    const gap=(last[axis]+last[size]-box[axis]-entries.reduce((sum,e)=>sum+e.b[size],0))/(entries.length-1)
    let cursor=box[axis]
    entries.forEach(({part,b},i)=>{
      const target=mode==="distribute" ? cursor : box[axis]+(box[size]-b[size])*mode
      cursor+=b[size]+gap
      if (mode==="distribute" && (!i || i===entries.length-1)) return
      const d=target-b[axis]
      translate(part,axis==="x" ? new Point(d,0) : new Point(0,d))
    })
  }
  return {values,relative:!block,count:parts.length,change,align}
}
