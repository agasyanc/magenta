import { Point } from "@agasyanc/palka/geometry"
import type { FrameObject, TextObject } from "./document"
import { childrenOf, extent, followFrames, type Item } from "./frames"
import { groupBlocks } from "./images"
import { affine, shapeKnots } from "./knots"
import { bounds } from "./selection"

export const modes=["start","end","center","stretch","scale"] as const
export type Constraint=typeof modes[number]
export type Constraints={x:Constraint,y:Constraint}

// Coordinates are relative to the frame's centre, in its unskewed basis.
function axis(mode:Constraint,old:number,next:number,min:number,size:number) {
  const d=(next-old)/2
  if (mode==="scale") return {factor:next/old,offset:0}
  if (mode==="stretch" && size>0) {
    const factor=Math.max(.01,size+2*d)/size
    return {factor,offset:min*(1-factor)-d}
  }
  return {factor:1,offset:mode==="center" ? 0 : mode==="end" ? d : -d}
}

// Capture at pointerdown so each sample, including a modifier change,
// starts from the same geometry. Groups transform as a single object.
export function constrainFrame(items:Item[],root:FrameObject,reflow?:(text:TextObject)=>void) {
  const children=childrenOf(items)
  function groupContents(group:Item) {
    const branch:Item[]=[group]
    function visit(parent:Item) {
      for (const child of children.get(parent.id) ?? []) {
        branch.push(child)
        visit(child)
      }
    }
    visit(group)
    return branch
  }
  function prepare(frame:FrameObject) {
    const {center,rotation,width,height,shear=0,flipY}=frame
    const local=(v:Point)=>{
      const p=v.rotate(-rotation)
      return new Point(p.x-shear*p.y,p.y)
    }
    const updates=(frame.layout ? [] : children.get(frame.id) ?? []).map(item=>{
      const {x="start",y="start"}=item.constraints ?? {}
      const rect=bounds(extent(item).map(p=>local(p.subtract(center))))
      const block=item.type==="vector" ? undefined : groupBlocks(new Set([item]))
      const transform=affine(item.type==="vector" ? shapeKnots(item) : block!.points)
      const follow=item.type==="frame" ? prepare(item) :
        item.type==="group" && !item.instanceOf ? followFrames(groupContents(item),new Set([item])) : undefined
      const initial=item.type==="vector" ? undefined : {
        center:item.center,width:item.width,height:item.height,rotation:item.rotation,shear:item.shear,flipY:item.flipY
      }
      let changed=false
      const text=item.type==="text" ? {size:item.size,runs:item.runs,column:item.column,fixedHeight:item.fixedHeight} : undefined
      return (ignore:boolean)=>{
        const h=axis(x,width,frame.width,rect.x,rect.width)
        const v=axis(y,height,frame.height,rect.y,rect.height)
        const delta=frame.center.subtract(center)
        const sign=!!flipY===!!frame.flipY ? 1 : -1
        const shift=ignore ? new Point(0,0) : new Point(h.offset+shear*v.offset,v.offset).rotate(rotation).add(delta)
        const translate=ignore || h.factor===1 && v.factor===1 && sign===1 &&
          frame.rotation===rotation && (frame.shear ?? 0)===shear
        // Avoid round-off and unnecessary collaboration deltas for stationary children.
        const stationary=translate && shift.length()<1e-9
        if (!changed && stationary) return
        changed=!stationary
        if (translate) {
          if (initial) Object.assign(item,initial,{center:initial.center.add(shift)})
          else transform(new Point(0,0),p=>p.add(shift))
        } else {
          transform(center,p=>{
            const q=local(p)
            const b=(q.y*v.factor+v.offset)*sign
            return new Point(q.x*h.factor+h.offset+(frame.shear ?? 0)*b,b).rotate(frame.rotation).add(delta)
          })
          block?.apply()
        }
        if (item.type==="text" && text && reflow) {
          Object.assign(item,text)
          if (!ignore && (h.factor!==1 || v.factor!==1)) {
            if (h.factor!==1) item.column=Math.max(1,item.width)
            if (v.factor!==1) item.fixedHeight=Math.max(1,item.height)
            const target=item.center,oldHeight=item.height
            reflow(item)
            // Auto-height text grows away from the pinned edge.
            if (y==="end" || y==="center")
              item.center=target.add(new Point(0,y==="end" ? (oldHeight-item.height)/2 : 0).rotate(item.rotation))
          }
        }
        follow?.(ignore)
      }
    })
    return (ignore=false)=>updates.forEach(update=>update(ignore))
  }
  return prepare(root)
}
