import { cubicExtrema, cubicPoint, splitCubic } from "@agasyanc/palka/bezier"
import { Point } from "@agasyanc/palka/geometry"
import { newId, type VectorObject } from "./document"
import { divideWidths, openWidths, widthAxis } from "./width_profile"
import { segmentAt, type Anchor, type Contour } from "./geometry"

export type Cut = {shape:VectorObject,path:Contour,i:number,t:number,p:Point}
const epsilon=1e-8

// Signed distance to the blade is itself a cubic. Its extrema partition
// the parameter domain into monotone intervals, even on looping curves.
function crossings(values:number[]) {
  const [a,b,c,d]=values.map(y=>new Point(0,y))
  const curve={p0:a,p1:b,p2:c,p3:d}
  const stops=[0,...cubicExtrema(curve,0).sort((a,b)=>a-b),1]
  const roots:number[]=[]
  for (let i=1;i<stops.length;i++) {
    let lo=stops[i-1], hi=stops[i]
    const y=cubicPoint(curve,lo).y
    if (y*cubicPoint(curve,hi).y>=0) continue
    for (let j=0;j<42;j++) {
      const mid=(lo+hi)/2
      if (cubicPoint(curve,mid).y*y>0) lo=mid
      else hi=mid
    }
    roots.push((lo+hi)/2)
  }
  return roots
}

export function knifeHits(shapes:VectorObject[],start:Point,end:Point,zoom:number,visible:(s:VectorObject,p:Point)=>boolean) {
  const delta=end.subtract(start), length=delta.length()
  const result:Cut[]=[]
  if (length*zoom<3) {
    for (const shape of shapes.slice().reverse()) {
      if (!visible(shape,start)) continue
      for (const path of shape.paths) {
        const i=path.nodes.findIndex(n=>n.p.distance(start)<=4/zoom)
        if (i>=0 && (path.closed || i>0 && i<path.nodes.length-1))
          return [{shape,path,i,t:0,p:path.nodes[i].p}]
        const match=segmentAt(path,start,5/zoom)
        if (match && match.t>epsilon && match.t<1-epsilon)
          return [{shape,path,i:match.i,t:match.t,p:match.node.p}]
      }
    }
    return result
  }
  const axis=delta.multiply(1/length)
  const distance=(p:Point)=>(p.y-start.y)*axis.x-(p.x-start.x)*axis.y
  for (const shape of shapes) for (const path of shape.paths) {
    const list=path.nodes
    for (let i=0;i<list.length-Number(!path.closed);i++) {
      const a=list[i], b=list[(i+1)%list.length]
      const add=(t:number,p:Point)=>{
        const along=p.subtract(start).dot(axis)
        if (along>=-epsilon && along<=length+epsilon && visible(shape,p)) result.push({shape,path,i,t,p})
      }
      const y=distance(a.p), z=distance(b.p)
      const curve={p0:a.p,p1:a.right ? a.p.add(a.right) : a.p,p2:b.left ? b.p.add(b.left) : b.p,p3:b.p}
      const values=[y,distance(curve.p1),distance(curve.p2),z]
      if (Math.abs(y)<epsilon && (i || path.closed)) {
        const prev=list[(i+list.length-1)%list.length]
        const before=[a.left && a.p.add(a.left),prev.right && prev.p.add(prev.right),prev.p]
          .map(p=>p ? distance(p) : 0).find(v=>Math.abs(v)>epsilon)
        const after=values.find(v=>Math.abs(v)>epsilon)
        if (before && after && before*after<0) add(0,a.p)
      }
      if (Math.min(...values)>=0 || Math.max(...values)<=0) continue
      if (a.right || b.left) {
        for (const t of crossings(values)) if (t>epsilon && t<1-epsilon) add(t,cubicPoint(curve,t))
      } else {
        const t=y/(y-z)
        if (t>epsilon && t<1-epsilon) add(t,a.p.add(b.p.subtract(a.p).multiply(t)))
      }
    }
  }
  return result
}

// Keep the original anchor on the incoming piece. Each outgoing piece
// gets an independent start point and inherits its position and handle keys.
function separate(shape:VectorObject,node:Anchor) {
  const next:Anchor={p:node.p,id:newId(),right:node.right,free:true}
  delete node.right
  node.free=true
  if (node.id && shape.tracks) {
    shape.tracks=shape.tracks.flatMap(track=>{
      const [kind,id,side,...rest]=track.path
      if (kind!=="node" || id!==node.id || side==="left") return [track]
      const copy={...track,path:[kind,next.id!,side,...rest]}
      return side==="p" ? [track,copy] : [copy]
    })
  }
  return next
}

export function cutPaths(hits:Cut[]) {
  const byPath=new Map<Contour,Cut[]>()
  for (const hit of hits) {
    if (!byPath.has(hit.path)) byPath.set(hit.path,[])
    byPath.get(hit.path)!.push(hit)
  }
  const ends:Anchor[]=[]
  for (const [path,cuts] of byPath) {
    const {shape}=cuts[0]
    const list=path.nodes
    const pieces:Anchor[][]=[[]]
    let index=0
    for (let i=0;i<list.length;i++) {
      let a=list[i],last=0
      const b=list[(i+1)%list.length]
      pieces.at(-1)!.push(a)
      while (cuts[index]?.i===i) {
        const {t,p}=cuts[index++]
        if (t>0) {
          const node:Anchor={p}
          if (a.right || b.left) {
            const [l,r]=splitCubic({p0:a.p,p1:a.right ? a.p.add(a.right) : a.p,
              p2:b.left ? b.p.add(b.left) : b.p,p3:b.p},(t-last)/(1-last))
            a.right=l.p1.subtract(a.p)
            node.left=l.p2.subtract(p)
            node.right=r.p1.subtract(p)
            b.left=r.p2.subtract(b.p)
          }
          pieces.at(-1)!.push(node)
          a=node
        }
        const next=separate(shape,a)
        ends.push(a,next)
        pieces.push([next])
        a=next
        last=t
      }
    }
    if (path.closed) {
      if (path.widths) {
        // The last piece also contains the closing segment to the first anchor.
        const lengths=pieces.map((nodes,i)=>widthAxis({
          nodes:i===pieces.length-1 ? [...nodes,list[0]] : nodes,closed:false
        })?.length ?? 0)
        const total=lengths.reduce((a,b)=>a+b,0)
        openWidths(path,total ? 1-lengths.at(-1)!/total : 0,newId)
      }
      const tail=pieces.pop()!
      pieces[0]=tail.concat(pieces[0])
    }
    path.closed=false
    path.nodes=pieces[0]
    const rest=pieces.slice(1).map(nodes=>({nodes,closed:false}))
    if (path.widths && rest.length) divideWidths(path.widths,[path,...rest],newId)
    shape.paths.push(...rest)
    if (!shape.paths.some(p=>p.closed)) shape.fill=false
  }
  return ends
}
