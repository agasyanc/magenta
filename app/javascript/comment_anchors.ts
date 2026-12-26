import { firstPage } from "./document"
import type { Canvas, CanvasKit } from "canvaskit-wasm"
import { Point } from "@agasyanc/palka/geometry"
import type { Camera } from "@agasyanc/palka/camera"
import { extent, type Item } from "./frames"
import { pathData, segmentAt } from "./geometry"

type Coordinates = { x:number, y:number }
export type Pin = Coordinates & {pageId?:string} & ({kind:"canvas"} | {
  kind:"object"|"frame", target:string, u:number, v:number, a:number, b:number, originId?:string, axisId?:string, sideId?:string
})

const cross = (a:Point,b:Point) => a.x*b.y-a.y*b.x

// Retain the same two axes through rotations and reflections. A line has
// only one independent axis, so use its perpendicular for the second.
export function basis(points:Point[], indices?:{a:number,b:number}) {
  const origin = points[0]
  if (!origin) return
  const offsets = points.map(p=>p.subtract(origin))
  function maximum(score:(p:Point)=>number) {
    return offsets.reduce((best,p,i)=>score(p)>score(offsets[best]) ? i : best,0)
  }
  const a = indices?.a ?? maximum(p=>p.x*p.x+p.y*p.y)
  const x = offsets[a]
  if (!x) return
  const b = indices?.b ?? maximum(p=>Math.abs(cross(x,p)))
  const y = b===0 ? new Point(-x.y,x.x) : offsets[b]
  if (!y) return
  const det = cross(x,y)
  return {
    at:(u:number,v:number)=>origin.add(x.multiply(u)).add(y.multiply(v)),
    local(p:Point) {
      const delta = p.subtract(origin)
      return {a,b,u:det ? cross(delta,y)/det : 0,v:det ? cross(x,delta)/det : 0}
    }
  }
}

// A node keeps its identity when handles change or its contour is reversed.
function geometry(item:Item,pin?:Exclude<Pin,{kind:"canvas"}>) {
  if (item.type!=="vector") {
    const points = extent(item)
    if (item.flipY) points.reverse()
    return basis(points,{a:1,b:3})
  }
  const nodes = item.paths.flatMap(path=>path.nodes)
  if (pin?.originId && pin.axisId && pin.sideId) {
    const node = (id:string)=>nodes.find(n=>n.id===id)?.p
    const o = node(pin.originId), a = node(pin.axisId), b = node(pin.sideId)
    if (o && a && b) return basis([o,a,b],{a:1,b:pin.originId===pin.sideId ? 0 : 2})
  }
  const frame = basis(nodes.map(n=>n.p),pin)
  if (!frame) return
  return {at:frame.at,local(p:Point) {
    const coords = frame.local(p)
    return {...coords,originId:nodes[0].id,axisId:nodes[coords.a].id,sideId:nodes[coords.b].id}
  }}
}

function projection(matrix:number[],ratio:number) {
  const [a,b,x,c,d,y] = matrix.map(n=>n/ratio)
  const det = a*d-b*c
  if (!det) return
  return {
    matrix:"matrix("+[a,c,b,d,x,y].join(" ")+")",
    screen:(p:Point)=>new Point(a*p.x+b*p.y+x,c*p.x+d*p.y+y),
    local:(p:Point)=>new Point(((p.x-x)*d-(p.y-y)*b)/det,((p.y-y)*a-(p.x-x)*c)/det),
    scale:Math.sqrt(Math.abs(det))
  }
}

export function commentScene(kit:CanvasKit,camera:Camera,page:()=>string=()=>firstPage) {
  const rendered = new Map<string,{item:Item, transform:NonNullable<ReturnType<typeof projection>>}>()
  return {
    page, enabled:false,
    highlighted:new Set<string>(),
    outline(id:string,points:string[]) {
      const entry = rendered.get(id)
      if (!entry) return
      const {item,transform} = entry
      const path = item.type==="vector" ? pathData(item) : "M"+extent(item).map(p=>p.x+" "+p.y).join("L")+"Z"
      const dots = item.type==="vector" && points.length ? item.paths.flatMap(path=>path.nodes
        .filter(n=>n.id && points.includes(n.id)).map(n=>transform.screen(n.p))) : []
      return {path,matrix:transform.matrix,dots}
    },
    begin() { rendered.clear() },
    collect(item:Item,ctx:Canvas,ratio:number) {
      if (!this.enabled && !this.highlighted.has(item.id)) return
      const transform = projection(ctx.getTotalMatrix(),ratio)
      if (transform) rendered.set(item.id,{item,transform})
    },
    position(pin:Pin) {
      if (pin.kind!=="canvas") {
        const entry = rendered.get(pin.target)
        if (entry) {
          const point = geometry(entry.item,pin)?.at(pin.u,pin.v)
          if (point) return entry.transform.screen(point)
        }
      }
      return camera.toScreen(pin.x,pin.y)
    },
    choices(screen:Point) {
      const {x,y} = camera.toWorld(screen.x,screen.y)
      const options:{label:string,pin:Pin}[] = []
      const clipped = new Set<string>()
      for (const {item,transform} of rendered.values()) {
        if (item.parentId && clipped.has(item.parentId)) {
          clipped.add(item.id)
          continue
        }
        const p = transform.local(screen)
        if (item.type==="vector") {
          const path = kit.Path.MakeFromSVGString(pathData(item))
          if (item.evenOdd) path?.setFillType(kit.FillType.EvenOdd)
          const inside = path?.contains(p.x,p.y)
          path?.delete()
          if (!inside && !item.paths.some(path=>segmentAt(path,p,5/transform.scale))) continue
        }
        const coords = geometry(item)?.local(p)
        if (!coords) continue
        if (item.type!=="vector" && (coords.u<0 || coords.u>1 || coords.v<0 || coords.v>1)) {
          if (item.type==="frame" && item.clip) clipped.add(item.id)
          continue
        }
        const kind = item.type==="frame" ? "frame" : "object"
        const label = item.type==="frame" || item.type==="group" ? item.name : item.type[0].toUpperCase()+item.type.slice(1)
        options.unshift({label, pin:{x,y,kind,target:item.id,...coords}})
      }
      options.push({label:"Canvas",pin:{kind:"canvas",x,y}})
      if (page()!==firstPage) for (const {pin} of options) pin.pageId = page()
      return options
    }
  }
}
