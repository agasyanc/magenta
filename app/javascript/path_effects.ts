import { Appearance, Fill, Stroke } from "@agasyanc/palka/appearance"
import type { CanvasKit, Path } from "canvaskit-wasm"
import type { GroupObject, VectorObject } from "./document"
import { appearance, layers, stroke } from "./appearance"
import { decodeCommands, pathData } from "./geometry"
import { strokeOutline } from "./strokes"

function offset(kit:CanvasKit,path:Path,distance:number) {
  if (!distance) return path.copy()
  const rim=path.makeStroked({width:Math.abs(distance)*2,join:kit.StrokeJoin.Round})
  if (!rim) return
  try {
    return kit.Path.MakeFromOp(path,rim,distance>0 ? kit.PathOp.Union : kit.PathOp.Difference)
  } finally {rim.delete()}
}

export function applyPathEffect(kit:CanvasKit,group:GroupObject,source:VectorObject):VectorObject|undefined {
  const effect=group.vectorEffect!
  const path=kit.Path.MakeFromSVGString(pathData(source))
  if (!path) return
  let result:Path|null|undefined
  try {
    if (source.evenOdd) path.setFillType(kit.FillType.EvenOdd)
    const style={fill:source.fill,appearance:source.appearance,width:source.width,links:source.links}
    if (effect.kind==="outline") {
      const stack=appearance(source)
      const visible=layers(stack).filter(l=>l.visible)
      const top=visible.slice().reverse().find(l=>l instanceof Stroke)
      const layer=top ?? stroke("outline",visible.at(-1)?.paint ?? "#2a2633",4)
      result=strokeOutline(kit,path,source,effect.width ? layer.with({width:effect.width}) : layer)
      const fill=new Fill({id:layer.id,paint:layer.paint,opacity:layer.opacity,blendMode:layer.blendMode})
      style.appearance=new Appearance([fill,...stack.items.filter(i=>i.kind==="effect")])
      style.fill=true
      style.width=undefined
      style.links=undefined
    } else result=offset(kit,path,effect.distance!)
    if (!result || result.isEmpty()) return
    const paths=decodeCommands(kit,result.toCmds())
    if (!paths.length) return
    return {type:"vector",id:group.id,parentId:group.parentId,paths,evenOdd:result.getFillType()===kit.FillType.EvenOdd,...style}
  } finally {result?.delete();path.delete()}
}
