import { copyTransforms, maxMultiplicity } from "./vector_effects"
import type { Canvas, CanvasKit } from "canvaskit-wasm"
import { extent, type Item } from "./frames"

let multiplicity=1
export function paintChildren(kit:CanvasKit,ctx:Canvas,parent:Item,items:Item[]|undefined,paint:(item:Item,copy?:boolean)=>void) {
  if (!items) return
  if (parent.type==="group" && parent.vectorEffect) {
    const matrices=copyTransforms(parent,items.flatMap(extent))
    const previous=multiplicity
    multiplicity*=matrices.length+1
    try {
      if (multiplicity<=maxMultiplicity) for (const {a,b,c,d,tx,ty} of matrices) {
        ctx.save()
        try {
          ctx.concat([a,c,tx,b,d,ty,0,0,1])
          for (const child of items) paint(child,true)
        } finally {ctx.restore()}
      }
      for (const child of items) paint(child)
    } finally {multiplicity=previous}
    return
  }
  const mask=parent.type==="group" && parent.maskId && items.find(child=>child.id===parent.maskId)
  if (!mask || mask.hidden) {
    for (const child of items) paint(child)
    return
  }

  // Composite the entire mask subtree once, including transparent pixels
  // outside its painted bounds. Keep earlier siblings out of the destination.
  const blend=new kit.Paint()
  blend.setBlendMode(parent.type==="group" && parent.maskInverted ? kit.BlendMode.DstOut : kit.BlendMode.DstIn)
  ctx.saveLayer()
  try {
    for (const child of items) if (child!==mask) paint(child)
    ctx.saveLayer(blend)
    try { paint(mask) } finally { ctx.restore() }
  } finally {
    ctx.restore()
    blend.delete()
  }
}
