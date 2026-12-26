import { blendSources } from "./blend"
import { hasPreset } from "./envelope_presets"
import { envelope, warpContour, meshFields } from "./envelope"
import { effectFrame, pathEffect, type VectorEffect } from "./vector_effects"
import { applyPathEffect } from "./path_effects"
import type { CanvasKit, Path } from "canvaskit-wasm"
import { Point } from "@agasyanc/palka/geometry"
import type { Pose } from "./animation"
import { extent, type Item } from "./frames"
import { roundedPath } from "./corners"
import type { GroupObject, VectorObject } from "./document"
import { decodeCommands, pathData } from "./geometry"

export const operations=["Union","Subtract","Intersect","Exclude"] as const
export type PathOperation=typeof operations[number]

// Keep only the accumulator and the next operand in the WASM heap.
// The decoded contours are independent of all temporary Skia paths.
function combinePaths(kit:CanvasKit,shapes:VectorObject[],operation:PathOperation) {
  const op={Union:kit.PathOp.Union,Subtract:kit.PathOp.Difference,
    Intersect:kit.PathOp.Intersect,Exclude:kit.PathOp.XOR}[operation]
  function load(shape:VectorObject) {
    const path=kit.Path.MakeFromSVGString(pathData(shape))
    if (!path) throw new Error("Invalid operand")
    if (shape.evenOdd) path.setFillType(kit.FillType.EvenOdd)
    return path
  }
  let result=load(shapes[0])
  try {
    for (let i=1;i<shapes.length;i++) {
      const operand=load(shapes[i])
      try {
        const next=kit.Path.MakeFromOp(result,operand,op)
        if (!next) throw new Error("Could not combine paths")
        result.delete()
        result=next
      } finally {operand.delete()}
    }
    const paths=decodeCommands(kit,result.toCmds())
    if (!paths.length) return
    if (paths.some(p=>!p.closed)) throw new Error("Incomplete path")
    return {paths,evenOdd:result.getFillType()===kit.FillType.EvenOdd}
  } finally {result.delete()}
}

export type Operand=VectorObject|GroupObject
export function isOperand(item:Item):item is Operand {
  return item.type==="group" ? !!item.operation || pathEffect(item.vectorEffect) :
    item.type==="vector" && item.paths.length>0 && item.paths.every(path=>path.closed)
}

export function validEffectSources(effect:VectorEffect,members:Item[]) {
  if (effect.kind==="blend") return !!blendSources(members)
  if (!pathEffect(effect)) return members.length>0
  return members.length===1 && (effect.kind!=="offset" && members[0].type==="vector" || isOperand(members[0]))
}

type Sample=(item:Operand)=>{item:Operand,pose:Pose,pivot:Point}|undefined

// Bake an operand's local animation into the coordinate space of its parent
// before applying the path operation. The group's own pose is applied later.
export function transformOperand(shape:VectorObject,pose:Pose,pivot:Point) {
  if (!pose.x && !pose.y && !pose.rotation && pose.scaleX===1 && pose.scaleY===1 && !pose.shear) return shape
  const linear=(p:Point)=>new Point(p.x*pose.scaleX+p.y*pose.shear,p.y*pose.scaleY).rotate(pose.rotation)
  const origin=pivot.add(new Point(pose.x,pose.y))
  return {...shape,paths:shape.paths.map(path=>({...path,nodes:roundedPath(path).nodes.map(n=>({
    p:origin.add(linear(n.p.subtract(pivot))),left:n.left && linear(n.left),right:n.right && linear(n.right)
  }))}))}
}

// Only the ordered source layers are persisted. A nested empty result is
// the empty set, while a hidden layer is omitted from the operation.
export function booleanResult(kit:CanvasKit,group:GroupObject,children:Map<string|undefined,Item[]>,sample?:Sample,opacity?:(value:number)=>void):VectorObject|undefined {
  const operation=group.operation
  if (!operation && !pathEffect(group.vectorEffect)) return
  const shapes:VectorObject[]=[]
  let empty=false,first=true
  const members=children.get(group.id) ?? []
  for (const child of members) {
    if (child.hidden || !(!operation && group.vectorEffect?.kind!=="offset" && child.type==="vector" || isOperand(child))) continue
    const frame=sample?.(child)
    if (sample && !frame) continue
    if (first && frame) opacity?.(frame.pose.opacity)
    const item=frame?.item ?? child
    const source=item.type==="group" ? booleanResult(kit,item,children,sample,first ? opacity : undefined) : item
    if (source) shapes.push(frame ? transformOperand(source,frame.pose,frame.pivot) : source)
    else if (operation==="Intersect" || first && operation==="Subtract") empty=true
    first=false
  }
  if (empty || !shapes.length) return
  if (group.vectorEffect?.kind==="envelope") {
    const {paths,fill,evenOdd,width,lastWidth,appearance,links}=shapes[0]
    const effect=group.vectorEffect
    const mesh=envelope(effect,effectFrame(group,extent(members[0])))
    const warped=(hasPreset(effect) || meshFields(effect).some(key=>effect[key])) ? paths.map(path=>warpContour(path,mesh)) : paths.map(path=>({...path,nodes:path.nodes.map(n=>({...n}))}))
    return {type:"vector",id:group.id,parentId:group.parentId,paths:warped,fill,evenOdd,width,lastWidth,appearance,links}
  }
  if (!operation) return applyPathEffect(kit,group,shapes[0])
  const geometry=combinePaths(kit,shapes,operation)
  if (!geometry) return
  const base=shapes[0]
  return {type:"vector",id:group.id,parentId:group.parentId,...geometry,
    fill:base.fill,width:base.width,lastWidth:base.lastWidth,appearance:base.appearance,links:base.links}
}
