import { ArcLengthTable, cubicPoint, cubicTangent, newtonNearestT, splitCubic, type BezierSegment } from "@agasyanc/palka/bezier"
import { Point } from "@agasyanc/palka/geometry"
import type { GroupObject, VectorObject } from "./document"
import type { Item } from "./frames"
import type { Anchor, Contour } from "./geometry"
import { shapeKnots } from "./knots"
import { bounds } from "./selection"
import { roundedPath } from "./corners"
import { Curve } from "@agasyanc/palka/animation"
import { effectFrame, blendDefaults } from "./vector_effects"
import { blendAppearance } from "./blend_appearance"

export function blendSources(items:Item[]) {
  if (items.length!==2 && items.length!==3) return
  const vectors=items.filter(i=>i.type==="vector")
  if (vectors.length!==items.length || vectors.some(v=>!v.paths.length || v.paths.some(p=>p.nodes.length<2))) return
  const guide=vectors.length===3 ? vectors.find(v=>v.paths.length===1 && !v.paths[0].closed) : undefined
  if (vectors.length===3 && !guide) return
  const [a,b]=vectors.filter(v=>v!==guide)
  if (a.paths.length!==b.paths.length || a.paths.some((p,i)=>p.closed!==b.paths[i].closed || guide && !p.closed)) return
  return {a,b,guide}
}

function mix(a:Point,b:Point,t:number) {
  return a.add(b.subtract(a).multiply(t))
}

function segments(path:Contour) {
  const {nodes,closed}=roundedPath(path)
  const curves:BezierSegment[]=[]
  for (let i=0;i<nodes.length-Number(!closed);i++) {
    const a=nodes[i],b=nodes[(i+1)%nodes.length]
    const line=!a.right && !b.left
    curves.push({p0:a.p,p3:b.p,p1:line ? mix(a.p,b.p,1/3) : a.p.add(a.right ?? Point.zero()),
      p2:line ? mix(a.p,b.p,2/3) : b.p.add(b.left ?? Point.zero())})
  }
  return curves
}

function reverse(curves:BezierSegment[]) {
  return curves.reverse().map(({p0,p1,p2,p3})=>({p0:p3,p1:p2,p2:p1,p3:p0}))
}

function winding(curves:BezierSegment[]) {
  let area=0
  for (const curve of curves) {
    let prev=curve.p0
    for (let j=1;j<=4;j++) {
      const p=cubicPoint(curve,j/4)
      area+=prev.x*p.y-prev.y*p.x
      prev=p
    }
  }
  return Math.sign(area)
}

// Give closed contours a common seam, independent of pen start or winding.
// Split at the nearest point to the top-left corner of the control hull.
function align(curves:BezierSegment[]) {
  const box=bounds(curves.flatMap(c=>[c.p0,c.p1,c.p2,c.p3]))
  const target=new Point(box.x,box.y)
  let index=0,t=0,best=Infinity
  for (const [i,c] of curves.entries()) for (let j=0;j<=8;j++) {
    const distance=cubicPoint(c,j/8).distance(target)
    if (distance<best) {best=distance;index=i;t=j/8}
  }
  const c=curves[index]
  for (let i=0;i<5;i++) {
    const next=newtonNearestT(c,target,t)
    if (!Number.isFinite(next) || next<0 || next>1 || cubicPoint(c,next).distance(target)>best) break
    t=next
    best=cubicPoint(c,t).distance(target)
  }
  if (t>1e-6 && t<1-1e-6) curves.splice(index,1,...splitCubic(c,t))
  if (t>1e-6) index++
  return curves.slice(index).concat(curves.slice(0,index))
}

function measure(curves:BezierSegment[]) {
  let length=0
  const parts=curves.map(c=>{
    const table=new ArcLengthTable(c)
    const start=length
    length+=table.length
    return {start,end:length,table}
  }).filter(p=>p.end>p.start)
  return {parts,length}
}

// Split both paths at the union of their normalized arc-length boundaries.
// No original corner is lost, even when the knot counts differ.
function match(a:Contour,b:Contour) {
  let first=segments(a),second=segments(b)
  if (a.closed) {
    if (winding(first)!==winding(second)) second=reverse(second)
    first=align(first)
    second=align(second)
  } else {
    const start=first[0].p0,end=first.at(-1)!.p3
    if (end.subtract(start).dot(second.at(-1)!.p3.subtract(second[0].p0))<0) second=reverse(second)
  }
  const left=measure(first),right=measure(second)
  if (!left.length || !right.length) return
  const stops=[...left.parts.map(p=>p.end/left.length),...right.parts.map(p=>p.end/right.length)].sort((x,y)=>x-y)
  function divide({parts,length}:ReturnType<typeof measure>) {
    const split:BezierSegment[]=[]
    let index=0,last=0
    for (const stop of stops) {
      if (stop-last<1e-10) continue
      const mid=(last+stop)*length/2
      while (index+1<parts.length && parts[index].end<mid) index++
      const {table,start}=parts[index]
      const at=(s:number)=>table.parameterAt(Math.max(0,Math.min(table.length,s*length-start)))
      const from=at(last),to=at(stop)
      const [head]=splitCubic(table.curve,to)
      split.push(splitCubic(head,to ? from/to : 0)[1])
      last=stop
    }
    return split
  }
  const ac=divide(left),bc=divide(right)
  return (t:number,offset:Point):Contour=>{
    const nodes:Anchor[]=[]
    for (const [i,c] of ac.entries()) {
      const d=bc[i]
      const start=mix(c.p0,d.p0,t),end=mix(c.p3,d.p3,t)
      const current=nodes[i] ?? {p:start.add(offset)}
      nodes[i]=current
      const next=a.closed && i===ac.length-1 ? nodes[0] : nodes[i+1]={p:end.add(offset)}
      const p1=mix(c.p1,d.p1,t),p2=mix(c.p2,d.p2,t)
      if (p1.distance(mix(start,end,1/3))>1e-7 || p2.distance(mix(start,end,2/3))>1e-7) {
        current.right=p1.subtract(start)
        next.left=p2.subtract(end)
      }
    }
    return {nodes,closed:a.closed}
  }
}

function box(shape:VectorObject) {return bounds(shapeKnots(shape).map(n=>n.p))}

export function blendSpine(group:GroupObject,items:Item[]) {
  const sources=blendSources(items)
  if (!sources) return
  const {a,b,guide}=sources
  const start=box(a),end=box(b)
  const effect=group.vectorEffect!
  const {frame}=effectFrame(group,[start.center,end.center])
  const shift=(x:number,y:number)=>frame.transformPoint(new Point(x,y)).subtract(frame.transformPoint(Point.zero()))
  const p0=start.center,p3=end.center
  const curves=guide ? segments(guide.paths[0]) : [{p0,p3,
    p1:mix(p0,p3,1/3).add(shift(effect.x1!,effect.y1!)),
    p2:mix(p0,p3,2/3).add(shift(effect.x2!,effect.y2!))}]
  return {...sources,curves,start,end}
}

function layout(group:GroupObject,items:Item[]) {
  const spine=blendSpine(group,items)
  if (!spine) return
  const {start,end}=spine
  const effect=group.vectorEffect!
  // Reverse traversal only. Source order, control handles and easing stay intact.
  const curves=effect.reverseSpine ? reverse(spine.curves.slice()) : spine.curves
  const straight=!spine.guide && !effect.x1 && !effect.y1 && !effect.x2 && !effect.y2
  const {length,parts}=measure(straight ? [] : curves)
  const {byDistance,spacing,easeX1,easeY1,easeX2,easeY2}={...blendDefaults,...effect}
  const distance=straight ? start.center.distance(end.center) : length
  const intervals=byDistance ? Math.max(2,Math.min(129,Math.round(distance/spacing))) : effect.steps!+1
  const count=intervals+1
  const curveMap=easeX1===easeY1 && easeX2===easeY2 ? Curve.linear : Curve.bezier(easeX1,easeY1,easeX2,easeY2)
  let index=0
  const placements=Array.from({length:count},(_,i)=>{
    const t=i/intervals
    const progress=i===0 || i===intervals ? t : curveMap.evaluate(t)
    const d=progress*length
    while (index+1<parts.length && parts[index].end<d) index++
    const part=parts[index]
    const base=mix(start.center,end.center,t)
    const curve=part?.table.curve ?? curves[0]
    const u=!part || i===0 || i===count-1 ? t : part.table.parameterAt(d-part.start)
    const center=straight ? mix(curve.p0,curve.p3,progress) : cubicPoint(curve,u)
    // Keep the group's own rotation from being applied twice. At a cusp
    // use the outgoing direction. A collapsed spine has no orientation.
    let angle=0
    if (effect.alignToPath) {
      const tangent=cubicTangent(curve,u) ?? cubicTangent(curve,Math.min(1,u+1e-6))
      if (tangent) angle=Math.atan2(tangent.y,tangent.x)-group.rotation+(effect.rotationOffset ?? 0)*Math.PI/180
    }
    return {t,center,angle,offset:center.subtract(base)}
  })
  return {...spine,placements}
}

export function blendBounds(group:GroupObject,items:Item[]) {
  const plan=layout(group,items)
  if (!plan) return
  const {start,end,placements}=plan
  return placements.flatMap(({t,center,angle})=>{
    const x=(start.width*(1-t)+end.width*t)/2,y=(start.height*(1-t)+end.height*t)/2
    return [new Point(center.x-x,center.y-y),new Point(center.x+x,center.y-y),
      new Point(center.x+x,center.y+y),new Point(center.x-x,center.y+y)]
      .map(p=>angle ? center.add(p.subtract(center).rotate(angle)) : p)
  })
}

export function blendResult(group:GroupObject,items:Item[]):VectorObject[] {
  const plan=layout(group,items)
  if (!plan) return []
  const {a,b,placements}=plan
  if (a.hidden || b.hidden) return [a,b].filter(s=>!s.hidden)
  const pairs=a.paths.map((path,i)=>match(path,b.paths[i]))
  if (pairs.some(p=>!p)) return [a,b]
  const style=blendAppearance(a,b)
  return placements.map(({t,offset,center,angle},index)=>{
    const source=t===0 ? a : t===1 ? b : undefined
    const shape:VectorObject=source ?? {type:"vector",id:group.id+"-blend-"+index,parentId:group.id,
      paths:pairs.map(pair=>pair!(t,offset)),fill:a.fill || b.fill,
      evenOdd:t<.5 ? a.evenOdd : b.evenOdd,appearance:style(t)}
    if (!angle && (!source || !offset.length())) return shape
    return {...shape,paths:shape.paths.map(path=>({...path,nodes:path.nodes.map(n=>{
      const p=source ? n.p.add(offset) : n.p
      if (!angle) return {...n,p}
      return {...n,p:center.add(p.subtract(center).rotate(angle)),
        left:n.left?.rotate(angle),right:n.right?.rotate(angle)}
    })}))}
  })
}
