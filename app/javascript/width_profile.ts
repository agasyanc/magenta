import { ArcLengthTable, cubicPoint, cubicTangent, newtonNearestT, type BezierSegment } from "@agasyanc/palka/bezier"
import { Point } from "@agasyanc/palka/geometry"
import type { Contour } from "./geometry"
import { roundedPath } from "./corners"

// Normalized arc length and multipliers of the two half widths. Changing
// the stroke weight in Appearance scales the entire profile.
export type WidthPoint={id:string,at:number,left:number,right:number}
export const maxWidthFactor=1000
export const clampUnit=(t:number)=>Math.max(0,Math.min(1,t))

export function widthAxis(path:Contour) {
  const {nodes,closed}=roundedPath(path)
  let length=0
  const parts:{curve:BezierSegment,table:ArcLengthTable,start:number,end:number}[]=[]
  for (let i=0;i<nodes.length-Number(!closed);i++) {
    const a=nodes[i],b=nodes[(i+1)%nodes.length],edge=b.p.subtract(a.p)
    const line=!a.right && !b.left
    const curve={p0:a.p,p1:a.p.add(line ? edge.multiply(1/3) : a.right ?? Point.zero()),
      p2:b.p.add(line ? edge.multiply(-1/3) : b.left ?? Point.zero()),p3:b.p}
    const table=new ArcLengthTable(curve)
    if (table.length<1e-8) continue
    const start=length
    length+=table.length
    parts.push({curve,table,start,end:length})
  }
  if (!parts.length) return
  function nearest(p:Point) {
    let best=Infinity,at=0
    for (const {curve,table,start} of parts) {
      let t=0,d=Infinity
      for (let i=0;i<=16;i++) {
        const distance=p.distance(cubicPoint(curve,i/16))
        if (distance<d) {d=distance;t=i/16}
      }
      for (let i=0;i<6;i++) {
        const u=clampUnit(newtonNearestT(curve,p,t))
        if (!Number.isFinite(u)) break
        const distance=p.distance(cubicPoint(curve,u))
        if (distance>=d) break
        d=distance
        t=u
      }
      if (d>=best) continue
      best=d
      let lo=0,hi=table.length
      for (let j=0;j<28 && t>0 && t<1;j++) {
        const mid=(lo+hi)/2
        if (table.parameterAt(mid)<t) lo=mid
        else hi=mid
      }
      at=(start+(t===0 ? 0 : t===1 ? table.length : (lo+hi)/2))/length
    }
    return {at,distance:best}
  }
  function frame(at:number,part?:number) {
    const d=at*length
    let lo=part ?? 0,hi=part ?? parts.length-1
    while (lo<hi) {
      const i=(lo+hi)>>1
      if (parts[i].end<d) lo=i+1
      else hi=i
    }
    const {curve,table,start}=parts[lo]
    const t=table.parameterAt(Math.max(0,Math.min(table.length,d-start)))
    const p=cubicPoint(curve,t)
    const v=cubicTangent(curve,t) ?? cubicTangent(curve,Math.min(1,t+(t>.5 ? -1e-5 : 1e-5))) ?? new Point(1,0)
    return {p,normal:new Point(v.y,-v.x)}
  }
  return {length,parts,nearest,frame}
}

const uniform={left:1,right:1}
export function widthAt(points:WidthPoint[],at:number,closed=false) {
  // A single handle has an implicit uniform stop opposite it. Additional
  // handles interpolate periodically across the first anchor.
  if (closed && points.length) {
    const first=points[0],last=points.at(-1)!
    if (points.length===1) {
      const distance=Math.abs(at-first.at)
      const t=2*Math.min(distance,1-distance),s=t*t*(3-2*t)
      return {left:first.left+(1-first.left)*s,right:first.right+(1-first.right)*s}
    }
    if (at<first.at || at>last.at) {
      return widthAt([{...last,at:last.at-1},first],at>last.at ? at-1 : at)
    }
  }
  let lo=0,hi=points.length
  while (lo<hi) {
    const i=(lo+hi)>>1
    if (points[i].at<at) lo=i+1
    else hi=i
  }
  const a=points[lo-1] ?? {...uniform,at:0}
  const b=points[lo] ?? {...uniform,at:1}
  if (b.at===at) return {left:b.left,right:b.right}
  const t=(at-a.at)/(b.at-a.at),s=t*t*(3-2*t)
  return {left:a.left+(b.left-a.left)*s,right:a.right+(b.right-a.right)*s}
}

export function profilePadding(path:Contour,width:number) {
  let factor=1
  for (const sample of path.widths ?? []) factor=Math.max(factor,sample.left,sample.right)
  return factor*width/2
}

// Distances stay in document units, independent of the local thickness.
// Zero-length on intervals are meaningful for round and square caps.
type Span={from:number,to:number}
function dashSpans(length:number,dash:readonly number[],offset:number,closed:boolean):Span[] {
  const pattern=dash.length%2 ? [...dash,...dash] : dash
  const cycle=pattern.reduce((sum,n)=>sum+n,0)
  const whole=[{from:0,to:1}]
  if (!cycle || !Number.isFinite(cycle)) return whole
  const spans:Span[]=[]
  let pos=-(offset%cycle)
  if (pos>0) pos-=cycle
  for (let i=0;pos<length;i++) {
    // Keep an extremely small animated cycle from stalling the renderer.
    if (i>=100000) return whole
    const size=pattern[i%pattern.length]
    const end=pos+size
    if (i%2===0 && (end>0 || size===0 && pos===0)) {
      const from=Math.max(0,pos)/length,to=Math.min(length,end)/length
      const previous=spans.at(-1)
      if (previous?.to===from) previous.to=to
      else spans.push({from,to})
    }
    pos=end
  }
  // A dash spanning the first anchor has a join there, not a pair of caps.
  if (closed && spans.length>1 && spans[0].from===0 && spans.at(-1)!.to===1) {
    const first=spans.shift()!
    spans.at(-1)!.to+=first.to
  }
  return spans
}

// Tessellate each visible span in the original path's arc-length space.
// Use both sides of each section for the cap, including asymmetric profiles.
export function widthRings(path:Contour,width:number,cap:string,join:string,miterLimit:number,
  dash:readonly number[]=[],offset=0,keepLeft?:(p:Point,normal:Point)=>boolean) {
  const points=path.widths ?? []
  if (!points.length && !dash.length) return
  const axis=widthAxis(path)
  if (!axis) return
  const spans=dashSpans(axis.length,dash,offset,path.closed)
  const probe=keepLeft && axis.frame(axis.parts[0].end/(2*axis.length))
  const side=probe && keepLeft!(probe.p,probe.normal)
  let part=0
  function sample(at:number) {
    const {p,normal}=axis!.frame(at,part)
    const {left,right}=widthAt(points,at,path.closed)
    return {at,p,normal,left:p.add(normal.multiply(side===false ? 0 : width*left/2)),right:p.subtract(normal.multiply(side===true ? 0 : width*right/2))}
  }
  type Section=ReturnType<typeof sample>
  let start:Section,left:Point[],right:Point[]
  function refine(a:Section,b:Section,depth:number) {
    if (depth<10) {
      const mid=sample((a.at+b.at)/2)
      if (depth<2 || mid.left.distance(a.left.add(b.left).multiply(.5))>.15 ||
          mid.right.distance(a.right.add(b.right).multiply(.5))>.15) {
        refine(a,mid,depth+1)
        refine(mid,b,depth+1)
        return
      }
    }
    left.push(b.left)
    right.push(b.right)
  }
  function corner(a:Section,b:Section) {
    const u=a.normal,v=b.normal
    const turn=u.x*v.y-u.y*v.x,dot=u.dot(v)
    for (const side of ["left","right"] as const) {
      const ring=side==="left" ? left : right
      const outer=side==="left" ? turn>0 : turn<0
      const radius=a[side].subtract(a.p)
      if (dot>.999999 || radius.length()<1e-8) continue
      if (dot>-.99999 && (!outer || join==="miter") && 2/(1+dot)<=Math.pow(outer ? miterLimit : 4,2)) {
        ring[ring.length-1]=a.p.add(radius.add(b[side].subtract(b.p)).multiply(1/(1+dot)))
        if (b===start) ring[0]=ring.at(-1)!
        continue
      }
      if (outer && join==="round") {
        const angle=Math.atan2(turn,dot)
        const n=Math.min(128,Math.ceil(Math.abs(angle)*Math.sqrt(radius.length()+1)))
        for (let i=1;i<n;i++) ring.push(a.p.add(radius.rotate(angle*i/n)))
      }
      ring.push(b[side])
    }
  }
  function end(a:Point,b:Point) {
    const center=a.add(b).multiply(.5),radius=a.subtract(center)
    if (cap==="square") {
      const delta=radius.rotate(Math.PI/2)
      return [a.add(delta),b.add(delta)]
    }
    if (cap!=="round") return []
    const steps=Math.min(128,Math.max(8,Math.ceil(Math.PI*Math.sqrt(radius.length()))))
    return Array.from({length:steps-1},(_,i)=>center.add(radius.rotate(Math.PI*(i+1)/steps)))
  }
  const rings:Point[][]=[]
  let index=0
  for (const {from,to} of spans) {
    if (from===to && cap==="butt") continue
    while (part+1<axis.parts.length && axis.parts[part].end/axis.length<=from) part++
    start=sample(from)
    left=[start.left]
    right=[start.right]
    let prev=start
    function trace(limit:number) {
      while (prev.at<limit) {
        const until=Math.min(limit,axis!.parts[part].end/axis!.length)
        while (index<points.length && points[index].at<=until) {
          const at=points[index++].at
          if (at<=prev.at) continue
          const next=sample(at)
          refine(prev,next,0)
          prev=next
        }
        if (prev.at<until) {
          const next=sample(until)
          refine(prev,next,0)
          prev=next
        }
        if (until>=limit) break
        part++
        const outgoing=sample(until)
        corner(prev,outgoing)
        prev=outgoing
      }
    }
    trace(Math.min(1,to))
    if (to>1) {
      part=index=0
      const outgoing=sample(0)
      corner(prev,outgoing)
      prev=outgoing
      trace(to-1)
    }
    if (path.closed && from===0 && to===1) {
      corner(prev,start)
      rings.push(left,right.reverse())
    } else {
      rings.push([...left,...end(prev.left,prev.right),...right.reverse(),...end(start.right,start.left)])
    }
  }
  return rings
}

// A cut samples the shared boundary twice, with a distinct ID on each side.
export function divideWidths(points:WidthPoint[],pieces:Contour[],id:()=>string) {
  const lengths=pieces.map(path=>widthAxis(path)?.length ?? 0)
  const total=lengths.reduce((sum,n)=>sum+n,0)
  let distance=0,end=0
  for (const [i,path] of pieces.entries()) {
    delete path.widths
    if (!lengths[i]) continue
    const start=end
    distance+=lengths[i]
    const cut=distance/total
    // Projection and subdivision can round a coincident stop differently.
    end=cut===1 ? 1 : points.find(p=>p.at>start && p.at<1 && Math.abs(p.at-cut)<1e-7)?.at ?? cut
    if (end<=start) {end=start;continue}
    const list=points.filter(p=>p.at>=start && (p.at<end || end===1))
      .map(p=>({...p,at:(p.at-start)/(end-start)}))
    if (start>0 && list[0]?.at!==0 && list.length<1024) list.unshift({id:id(),at:0,...widthAt(points,start)})
    if (end<1 && list.length<1024) list.push({id:id(),at:1,...widthAt(points,end)})
    if (list.length) path.widths=list
  }
}

export function joinWidths(first:Contour,second:Contour,gap:number,id:()=>string) {
  if (!first.widths && !second.widths) return
  const a=widthAxis(first)?.length ?? 0,b=widthAxis(second)?.length ?? 0
  const total=a+gap+b
  if (!total) return
  const list:WidthPoint[]=[]
  function append(point:WidthPoint,at:number) {
    if (list.length && at<=list.at(-1)!.at) return
    list.push({...point,at})
  }
  for (const p of first.widths ?? []) append(p,p.at*a/total)
  let spare=1024-list.length-(second.widths?.length ?? 0)
  if (spare>0 && first.widths?.at(-1)?.at!==1 && (gap || second.widths?.[0]?.at!==0)) {
    append({id:id(),at:1,...uniform},a/total)
    spare--
  }
  if (gap && spare>0 && second.widths?.[0]?.at!==0) append({id:id(),at:0,...uniform},(a+gap)/total)
  for (const p of second.widths ?? []) append(p,(a+gap+p.at*b)/total)
  first.widths=list
}

// Presets materialize as ordinary editable stops, so no additional document
// state is needed when a user adjusts a handle or reverses a contour.
const presets={
  "Uniform":[],
  "Taper start":[[0,0],[.65,1]],
  "Taper end":[[.35,1],[1,0]],
  "Pointed":[[0,0],[.5,1],[1,0]],
  "Bulge":[[0,1],[.5,2],[1,1]],
  "Waist":[[0,1],[.5,.25],[1,1]],
  "Wave":[[0,1],[.25,1.75],[.5,1],[.75,.25],[1,1]]
}
export type WidthPreset=keyof typeof presets
export const widthPresets=Object.keys(presets) as WidthPreset[]
export function supportsPreset(path:Contour,name:WidthPreset) {
  return !path.closed || (name!=="Taper start" && name!=="Taper end")
}
function stops(path:Contour,name:WidthPreset) {
  const values=presets[name]
  return path.closed ? values.slice(0,-1) : values
}
export function widthPreset(path:Contour) {
  if (!path.widths?.length) return "Uniform"
  const list=path.widths
  return widthPresets.find(name=>{
    if (!supportsPreset(path,name)) return false
    const values=stops(path,name)
    return list.length===values.length && values.every(([at,w],i)=>
      list[i].at===at && list[i].left===w && list[i].right===w)
  }) ?? "Custom"
}
export function applyWidthPreset(path:Contour,name:WidthPreset,id:()=>string) {
  if (!supportsPreset(path,name) || widthPreset(path)===name) return
  if (name==="Uniform") delete path.widths
  else path.widths=stops(path,name).map(([at,w])=>({id:path.widths?.find(p=>p.at===at)?.id ?? id(),at,left:w,right:w}))
}

// A closed contour has one seam. Keep the start value if both endpoints
// were authored before closing the path.
export function closeWidths(path:Contour) {
  const list=path.widths
  if (!list || list.at(-1)?.at!==1) return
  const end=list.pop()!
  if (list[0]?.at!==0) list.unshift({...end,at:0})
}

export function openWidths(path:Contour,offset:number,id:()=>string) {
  closeWidths(path)
  const points=path.widths
  if (!points) return
  const seam=widthAt(points,offset,true)
  if (points.length===1) points.push({id:id(),at:(points[0].at+.5)%1,...uniform})
  for (const point of points) {
    point.at-=offset
    if (point.at<0) point.at++
    if (point.at===1) point.at=0
  }
  points.sort((a,b)=>a.at-b.at)
  if (points[0].at>0 && points.length<1024) points.unshift({id:id(),at:0,...seam})
  if (points.length<1024) points.push({id:id(),at:1,...seam})
}
