import { applyPreset, hasPreset, validPreset } from "./envelope_presets"
import { Point, Matrix } from "@agasyanc/palka/geometry"
import { cubicPoint, splitCubic } from "@agasyanc/palka/bezier"
import { roundedPath } from "./corners"
import type { Anchor, Contour } from "./geometry"
import type { VectorEffect } from "./vector_effects"

export type Direction="L"|"R"|"U"|"D"
export type MeshField=`${"x"|"y"}${Direction|""}${number}`
export const opposite={L:"R",R:"L",U:"D",D:"U"} as const
export function directions(index:number,rows:number,columns:number) {
  const result:Direction[]=[]
  if (index%columns) result.push("L")
  if (index%columns<columns-1) result.push("R")
  if (index>=columns) result.push("U")
  if (index<(rows-1)*columns) result.push("D")
  return result
}
export function meshFields({rows=3,columns=3}:VectorEffect) {
  const fields:MeshField[]=[]
  for (let i=0;i<rows*columns;i++) {
    fields.push(`x${i}`,`y${i}`)
    for (const d of directions(i,rows,columns)) fields.push(`x${d}${i}`,`y${d}${i}`)
  }
  return fields
}
export function regularMesh(kind:VectorEffect["kind"],rows=3,columns=3) {
  const result:VectorEffect={kind}
  if (rows!==3 || columns!==3) Object.assign(result,{rows,columns})
  for (let i=0;i<rows*columns;i++) result[`x${i}`]=result[`y${i}`]=0
  return result
}
export function validMesh(e:VectorEffect) {
  if ("rows" in e || "columns" in e) {
    for (const n of [e.rows,e.columns]) if (n===undefined || !Number.isInteger(n) || n<2 || n>9) return false
  }
  if (!validPreset(e)) return false
  const keys=meshFields(e)
  const fields=new Set<string>(["kind","rows","columns","preset","intensity",...keys])
  if (!Object.keys(e).every(k=>fields.has(k))) return false
  return keys.every(k=>{
    const v=e[k]
    return v===undefined ? /^[xy][LRUD]/.test(k) : Number.isFinite(v) && Math.abs(v)<=1e6
  })
}

// Automatic tangents interpolate adjacent knots. The one-sided endpoint
// derivatives reproduce the quadratic used by the original 3×3 envelopes.
function controls(points:Point[]) {
  const n=points.length-1
  const result:Point[]=[]
  for (let i=0;i<=n;i++) {
    const p=points[i]
    const handle=n===1 ? points[1].subtract(points[0]).multiply(1/3) :
      i===0 ? points[1].multiply(4).subtract(p.multiply(3)).subtract(points[2]).multiply(1/6) :
      i===n ? p.multiply(3).subtract(points[n-1].multiply(4)).add(points[n-2]).multiply(1/6) :
      points[i+1].subtract(points[i-1]).multiply(1/6)
    if (i) result.push(p.subtract(handle))
    result.push(p)
    if (i<n) result.push(p.add(handle))
  }
  return result
}
function weights(t:number) {
  const s=1-t
  return [s*s*s,3*s*s*t,3*s*t*t,t*t*t]
}

export function envelope(effect:VectorEffect,basis:{frame:Matrix,width:number,height:number}) {
  const {frame}=basis
  const inverse=frame.inverted()
  const width=basis.width || Math.max(32,basis.height/2)
  const height=basis.height || Math.max(32,basis.width/2)
  const {rows=3,columns=3}=effect
  const grid=Array.from({length:rows},(_,j)=>controls(Array.from({length:columns},(_,i)=>{
    const index=j*columns+i
    return new Point(effect[`x${index}`]!,effect[`y${index}`]!)
  })))
  // The tensor product produces one 4×4 Bézier patch per grid cell.
  const net=grid[0].map((_,x)=>controls(grid.map(row=>row[x])))
  applyPreset(net,effect,width,height)
  const local=(x:number,y:number)=>new Point((x/(3*columns-3)-.5)*width,(y/(3*rows-3)-.5)*height)
  const world=(x:number,y:number)=>frame.transformPoint(local(x,y).add(net[x][y]))
  const knots:Point[]=[]
  const handles:{index:number,direction:Direction,p:Point}[]=[]
  for (let j=0;j<rows;j++) for (let i=0;i<columns;i++) {
    const index=j*columns+i
    knots.push(world(i*3,j*3))
    for (const direction of directions(index,rows,columns)) {
      const dx=direction==="L" ? -1 : direction==="R" ? 1 : 0
      const dy=direction==="U" ? -1 : direction==="D" ? 1 : 0
      const x=i*3+dx,y=j*3+dy
      const delta=new Point(effect[`x${direction}${index}`] ?? 0,effect[`y${direction}${index}`] ?? 0)
      // Carry the correction into the adjacent patch interiors so the
      // derivative perpendicular to this edge stays continuous.
      for (let k=-1;k<=1;k++) {
        const col=net[x+k*dy],row=y+k*dx
        if (col?.[row]) col[row]=col[row].add(delta)
      }
      handles.push({index,direction,p:world(x,y)})
    }
  }
  function position(u:number,v:number) {
    const a=Math.max(0,Math.min(1,u))*(columns-1),b=Math.max(0,Math.min(1,v))*(rows-1)
    const col=Math.min(columns-2,Math.floor(a)),row=Math.min(rows-2,Math.floor(b))
    const wx=weights(a-col),wy=weights(b-row)
    let x=(u-.5)*width,y=(v-.5)*height
    for (let i=0;i<4;i++) for (let j=0;j<4;j++) {
      const p=net[3*col+i][3*row+j],w=wx[i]*wy[j]
      x+=w*p.x
      y+=w*p.y
    }
    return frame.transformPoint(new Point(x,y))
  }
  function map(p:Point) {
    const local=inverse.transformPoint(p)
    return position(.5+local.x/width,.5+local.y/height)
  }
  function cell(p:Point) {
    const local=inverse.transformPoint(p)
    return new Point(local.x*(columns-1)/width,local.y*(rows-1)/height)
  }
  return {position,map,cell,knots,handles,world,rows,columns,preset:hasPreset(effect) ? effect.preset : undefined}
}

// Large preset tangents (especially Wave on a 2×2 grid) can sit far
// outside the artwork. Subdivide before taking the control hull.
function refine(line:Point[],minimum:number) {
  while (line.length-1<3*minimum) {
    const next=[line[0]]
    for (let i=0;i<line.length-1;i+=3) {
      const [l,r]=splitCubic({p0:line[i],p1:line[i+1],p2:line[i+2],p3:line[i+3]},.5)
      next.push(l.p1,l.p2,l.p3,r.p1,r.p2,r.p3)
    }
    line=next
  }
  return line
}

export function envelopeBounds(mesh:ReturnType<typeof envelope>) {
  const {world,columns,rows,preset}=mesh
  const across=preset==="Wave" || preset==="Flag" || preset==="Fish" ? 16 : preset ? 2 : 1
  const down=preset==="Bulge" || preset==="Fish" ? 2 : 1
  const lines=Array.from({length:3*rows-2},(_,y)=>
    refine(Array.from({length:3*columns-2},(_,x)=>world(x,y)),across))
  if (rows-1>=down) return lines.flat()
  return lines[0].flatMap((_,x)=>refine(lines.map(line=>line[x]),down))
}

// Resample the displacement field in a unit frame. Fit each new edge at
// thirds so changing density retains manual handles as well as positions.
export function resizeMesh(effect:VectorEffect,rows:number,columns:number) {
  const basis={frame:new Matrix(),width:1,height:1}
  const {preset,intensity,...manual}=effect
  const source=envelope(manual,basis)
  const next=regularMesh(effect.kind,rows,columns)
  const limit=(v:number)=>Math.abs(v)<1e-9 ? 0 : Math.min(1e6,Math.max(-1e6,v))
  for (let i=0;i<rows*columns;i++) {
    const u=i%columns/(columns-1),v=Math.floor(i/columns)/(rows-1)
    const p=source.position(u,v)
    next[`x${i}`]=limit(p.x-u+.5)
    next[`y${i}`]=limit(p.y-v+.5)
  }
  const auto=envelope(next,basis)
  for (const {index,direction,p} of auto.handles) {
    const u=index%columns/(columns-1),v=Math.floor(index/columns)/(rows-1)
    const dx=(direction==="R" ? 1 : direction==="L" ? -1 : 0)/(columns-1)
    const dy=(direction==="D" ? 1 : direction==="U" ? -1 : 0)/(rows-1)
    const at=(t:number)=>source.position(u+t*dx,v+t*dy)
    const handle=at(1/3).multiply(54).subtract(at(2/3).multiply(27)).subtract(at(0).multiply(15)).add(at(1).multiply(6)).multiply(1/18)
    const delta=handle.subtract(p)
    if (limit(delta.x)) next[`x${direction}${index}`]=limit(delta.x)
    if (limit(delta.y)) next[`y${direction}${index}`]=limit(delta.y)
  }
  return preset ? {...next,preset,intensity} : next
}

// A nonlinear map bends even straight segments. Interpolate each mapped
// segment at thirds, refining until its cubic follows the warped source.
export function warpContour(contour:Contour,mesh:ReturnType<typeof envelope>):Contour {
  const {map,cell}=mesh
  const {closed,nodes:source}=roundedPath(contour)
  const nodes:Anchor[]=[{p:map(source[0].p)}]
  for (let i=0;i<source.length-Number(!closed);i++) {
    const a=source[i],b=source[(i+1)%source.length]
    const edge=b.p.subtract(a.p)
    const curved=a.right || b.left
    const curve={p0:a.p,p1:a.right ? a.p.add(a.right) : a.p,p2:b.left ? b.p.add(b.left) : b.p,p3:b.p}
    // A long edge can cross several cells. Sampling only the grid lines
    // would miss a deflection made by a single handle between two knots.
    const span=curved ? cell(curve.p0).distance(cell(curve.p1))+cell(curve.p1).distance(cell(curve.p2))+
      cell(curve.p2).distance(cell(curve.p3)) : cell(a.p).distance(cell(b.p))
    const at=(t:number)=>map(curved ? cubicPoint(curve,t) : a.p.add(edge.multiply(t)))
    function segment(start:number,end:number,p3:Point,depth:number) {
      const last=nodes[nodes.length-1],p0=last.p
      const sample=(t:number)=>at(start+(end-start)*t)
      const u=sample(1/3).multiply(27).subtract(p0.multiply(8)).subtract(p3)
      const v=sample(2/3).multiply(27).subtract(p0).subtract(p3.multiply(8))
      const p1=u.multiply(2).subtract(v).multiply(1/18)
      const p2=v.multiply(2).subtract(u).multiply(1/18)
      const fit={p0,p1,p2,p3}
      const probes=Math.max(8,Math.min(96,Math.ceil(span*(end-start)*6)))
      let split=false
      for (let k=1;depth<9 && k<probes;k++) {
        const t=k/probes
        if (sample(t).distance(cubicPoint(fit,t))>.025) {split=true;break}
      }
      if (split) {
        const mid=(start+end)/2
        segment(start,mid,at(mid),depth+1)
        segment(mid,end,p3,depth+1)
        return
      }
      const next:Anchor={p:p3}
      const step=p3.subtract(p0).multiply(1/3)
      if (p1.distance(p0.add(step))>1e-7 || p2.distance(p3.subtract(step))>1e-7) {
        last.right=p1.subtract(p0)
        next.left=p2.subtract(p3)
      }
      nodes.push(next)
    }
    segment(0,1,map(b.p),0)
  }
  if (closed) nodes[0].left=nodes.pop()!.left
  return {nodes,closed}
}
