import { Point } from "@agasyanc/palka/geometry"
import { bounds } from "./selection"
import { extent, type Item } from "./frames"
import type { Measure } from "./spacing"

// Project onto each edge normal separately so rotated and sheared frames
// measure perpendicular to their actual borders. Keep labels screen-aligned.
function margins(points:Point[],corners:Point[]) {
  const measures:Measure[]=[]
  for (let i=0;i<4;i++) {
    const a=corners[i], b=corners[(i+1)%4]
    if (a.distance(b)<1e-8) continue
    const vertical=i%2===1
    const angle=Math.atan2(b.y-a.y,b.x-a.x)-i*Math.PI/2
    const axis=vertical ? "x" : "y", cross=vertical ? "y" : "x"
    const start=a.rotate(-angle)[axis]
    const inward=Math.sign(corners[(i+2)%4].rotate(-angle)[axis]-start)
    if (!inward) continue
    let nearest=Infinity, low=0, high=0
    for (const point of points) {
      const p=point.rotate(-angle)
      const d=(p[axis]-start)*inward
      if (d<nearest-1e-7) {
        nearest=d
        low=high=p[cross]
      } else if (Math.abs(d-nearest)<1e-7) {
        low=Math.min(low,p[cross])
        high=Math.max(high,p[cross])
      }
    }
    const end=start+nearest*inward
    measures.push({axis,angle,cross:(low+high)/2,gaps:[[Math.min(start,end),Math.max(start,end)]]})
  }
  return measures
}

export function distances(points:Point[],target:Point[],frame:boolean) {
  if (!points.length || !target.length) return []
  if (frame) return margins(points,target)
  const a=bounds(points), b=bounds(target)
  const x1=Math.min(a.right,b.right), x2=Math.max(a.left,b.left)
  const y1=Math.min(a.bottom,b.bottom), y2=Math.max(a.top,b.top)
  const measures:Measure[]=[]
  if (x2>=x1) measures.push({axis:"x",cross:y2>y1 ? (a.bottom<b.top ? y1 : y2) : (y1+y2)/2,gaps:[[x1,x2]]})
  if (y2>=y1) measures.push({axis:"y",cross:x2>x1 ? (a.right<b.left ? x2 : x1) : (x1+x2)/2,gaps:[[y1,y2]]})
  if (!measures.length) {
    // When both projections overlap, compare corresponding edges.
    for (const [from,to] of [[a.left,b.left],[a.right,b.right]]) {
      if (from!==to) measures.push({axis:"x",cross:(y1+y2)/2,gaps:[[Math.min(from,to),Math.max(from,to)]]})
    }
    for (const [from,to] of [[a.top,b.top],[a.bottom,b.bottom]]) {
      if (from!==to) measures.push({axis:"y",cross:(x1+x2)/2,gaps:[[Math.min(from,to),Math.max(from,to)]]})
    }
  }
  return measures
}

export function inspectDistances(items:Item[],owners:Item[],points:Point[],hit:Item|undefined,
  project:(item:Item,p:Point)=>Point=(_,p)=>p) {
  if (!hit || !owners.length || !points.length) return
  const byId=new Map(items.map(item=>[item.id,item]))
  const selected=new Set(owners)
  let target:Item|undefined=hit
  for (let item:Item|undefined=hit;item;item=item.parentId ? byId.get(item.parentId) : undefined) {
    if (selected.has(item)) {
      target=undefined
      break
    }
  }
  const parents=new Set(owners.map(item=>item.parentId))
  if (!target && parents.size===1 && owners[0].parentId) target=byId.get(owners[0].parentId)
  if (!target) return
  const corners=extent(target).map(p=>project(target,p))
  if (!corners.length) return
  const rect=bounds(corners)
  const frame=target.type==="frame" && (parents.has(target.id) || points.every(p=>rect.contains(p,1e-6)))
  const measures=distances(points,corners,frame)
  const outline=frame ? corners : [rect.a,rect.b,rect.c,rect.d]
  return {measures,outline}
}
