import { Matrix, Point } from "@agasyanc/palka/geometry"
import type { TextObject } from "./document"
import type { textLayout } from "./text"
import { textChanges } from "./animation"
import { textResizeDelta, type ResizeSnap } from "./resize"
import type { Modifiers } from "./selection"

export type Typography = ReturnType<typeof textLayout>

// Reflow from the original upper left, preserving any pre-existing stretch.
export function layoutFrame(engine:Typography, source:TextObject, item:TextObject) {
  const {width,height} = engine.layout(source)
  item.width = source.width
  item.height = source.height
  engine.reflow(item,undefined,new Point(source.width/width,source.height/height))
}

export function textBoxGesture(engine:Typography, source:TextObject, matrix:Matrix, start:Point, axis:string, baseCenter:Point) {
  const item = {...source}
  const inverse = matrix.inverted()
  const origin = inverse.transformPoint(start)
  const sx = axis.includes("w") ? -1 : axis.includes("e") ? 1 : 0
  const sy = axis.includes("n") ? -1 : axis.includes("s") ? 1 : 0
  const {width,height,center,rotation} = source
  const layout = engine.layout(source)
  const stretch = new Point(width/layout.width,height/layout.height)
  let offset = new Point()
  function move(point:Point, keys:Modifiers, snap?:ResizeSnap) {
    const delta = textResizeDelta(width,height,sx,sy,inverse.transformPoint(point).subtract(origin).rotate(-rotation),keys,snap)
    item.column = Math.max(1,width+sx*delta.x)/stretch.x
    if (sy) item.fixedHeight = Math.max(1,height+sy*delta.y)/stretch.y
    item.center = center
    item.width = width
    item.height = height
    engine.reflow(item,undefined,stretch)
    const anchor = keys.altKey ? center : center.add(new Point(
      sx*(item.width-width)/2,(sy||1)*(item.height-height)/2).rotate(rotation))
    offset = anchor.subtract(item.center)
    item.center = anchor
  }
  function changes() {
    const result = textChanges(source,item)
    for (const axis of ["x","y"] as const) {
      if (Math.abs(offset[axis])<1e-8) continue
      const initial = baseCenter[axis]
      result.push({path:["center",axis],initial,value:initial+offset[axis]})
    }
    return result
  }
  return {item,move,changes}
}
