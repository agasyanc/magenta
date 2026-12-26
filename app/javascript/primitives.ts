import { Point } from "@agasyanc/palka/geometry"
import { EllipseGeometry, LineGeometry, RectGeometry } from "@agasyanc/palka/shapes"
import { arcSegments } from "@agasyanc/palka/bezier"
import type { Anchor, Contour, Shape } from "./geometry"

export const limits={
  start:[-360,360], sweep:[1,360], inner:[0,99], sides:[3,100],
  head:[1,95], shaft:[1,99]
} as const
export type Parameter=keyof typeof limits
export const defaults={
  ellipse:{start:-90,sweep:360,inner:0}, polygon:{sides:6}, star:{sides:5,inner:45},
  arrow:{head:30,shaft:35}, line:{}, path:{}
}
export type Kind=keyof typeof defaults
export type Primitive={kind:Kind} & Partial<Record<Parameter,number>>
export function primitive(kind:Kind):Primitive { return {kind,...defaults[kind]} }
export function parameters(spec:Primitive) { return Object.keys(defaults[spec.kind]) as Parameter[] }
export function clampParameter(key:Parameter,value:number) {
  const [min,max]=limits[key]
  return Math.min(max,Math.max(min,key==="sides" ? Math.round(value) : value))
}
export function validPrimitive(s:Primitive) {
  return !!s && typeof s.kind==="string" && Object.hasOwn(defaults,s.kind) &&
    Object.keys(s).length===parameters(s).length+1 &&
    parameters(s).every(k=>Number.isFinite(s[k]) && s[k]===clampParameter(k,s[k]!))
}

const rad=Math.PI/180
const zero=new Point()
const polar=(angle:number,r=1)=>new Point(Math.cos(angle*rad)*r,Math.sin(angle*rad)*r)
function simple(g:LineGeometry|RectGeometry|EllipseGeometry) {
  const path=g.toPath()
  return {closed:path.closed,nodes:Array.from({length:path.size},(_,i)=>{
    const v=path.vertex(i)
    return {p:v.position,left:v.incoming ?? undefined,right:v.outgoing ?? undefined}
  })}
}
export function rectanglePath(width:number,height:number) {
  return simple(new RectGeometry(Math.abs(width),Math.abs(height)))
}
function arc(start:number,sweep:number,r:number):Anchor[] {
  const nodes:Anchor[]=[{p:polar(start,r)}]
  for (const part of arcSegments(zero,r,start*rad,sweep*rad)) {
    nodes.at(-1)!.right=part.p1.subtract(part.p0)
    nodes.push({p:part.p3,left:part.p2.subtract(part.p3)})
  }
  if (Math.abs(sweep)===360) nodes[0].left=nodes.pop()!.left
  return nodes
}

// Templates use a unit circle or a directed baseline. Geometry in the
// document stays in world coordinates, including all ordinary point edits.
function template(spec:Primitive):Contour[] {
  const {kind,start=-90,sweep=360,inner=0,sides=0,head=30,shaft=35}=spec
  if (kind==="line") return [simple(new LineGeometry(1,0))]
  if (kind==="ellipse") {
    const full=sweep===360
    const outer:Anchor[]=full ? simple(new EllipseGeometry(2,2)).nodes.map(n=>({
      p:n.p.subtract(new Point(1,1)).rotate(start*rad),left:n.left?.rotate(start*rad),right:n.right?.rotate(start*rad)
    })) : arc(start,sweep,1)
    const hole=inner ? arc(start+sweep,-sweep,inner/100) : []
    if (full && inner) return [{closed:true,nodes:outer},{closed:true,nodes:hole}]
    if (!full) outer.push(...(inner ? hole : [{p:zero}]))
    return [{closed:true,nodes:outer}]
  }
  if (kind==="arrow") {
    const x=1-head/100,y=shaft/100
    return [{closed:true,nodes:[[0,-y],[x,-y],[x,-1],[1,0],[x,1],[x,y],[0,y]].map(([x,y])=>({p:new Point(x,y)}))}]
  }
  const count=kind==="star" ? sides*2 : sides
  return [{closed:true,nodes:Array.from({length:count},(_,i)=>({
    p:polar(i*360/count-90,kind==="star" && i%2 ? inner/100 : 1)
  }))}]
}

export type Basis={origin:Point,x:Point,y:Point}
const cross=(a:Point,b:Point)=>a.x*b.y-a.y*b.x
const linear=(basis:Basis,p:Point)=>basis.x.multiply(p.x).add(basis.y.multiply(p.y))
export const project=(basis:Basis,p:Point)=>basis.origin.add(linear(basis,p))
export function local(b:Basis,p:Point) {
  const d=p.subtract(b.origin),det=cross(b.x,b.y)
  return new Point(cross(d,b.y)/det,cross(b.x,d)/det)
}
export function generate(spec:Primitive,basis:Basis,previous:Contour[]=[]):Contour[] {
  return template(spec).map((path,i)=>({id:previous[i]?.id,widths:previous[i]?.widths,closed:path.closed,nodes:path.nodes.map((n,j)=>{
    const old=previous[i]?.nodes[j]
    return {id:old?.id,p:project(basis,n.p),left:n.left && linear(basis,n.left),right:n.right && linear(basis,n.right),
      radius:old?.radius,smoothing:old?.smoothing}
  })}))
}
export function drawPrimitive(spec:Primitive,a:Point,b:Point) {
  const d=b.subtract(a)
  const basis=spec.kind==="line" || spec.kind==="arrow" ?
    {origin:a,x:d,y:new Point(-d.y,d.x).multiply(.16)} :
    {origin:a.add(b).multiply(.5),x:new Point(d.x/2,0),y:new Point(0,d.y/2)}
  return generate(spec,basis)
}

// Recover the affine placement after moving, nesting, scaling or shearing.
// A change that cannot be represented by that transform is a free path edit.
export function basisOf(shape:Shape):Basis|undefined {
  const spec=shape.primitive
  if (!spec || spec.kind==="path") return
  const source=template(spec)
  if (source.length!==shape.paths.length || source.some((path,i)=>path.closed!==shape.paths[i].closed ||
      path.nodes.length!==shape.paths[i].nodes.length)) return
  const a=source.flatMap(path=>path.nodes),b=shape.paths.flatMap(path=>path.nodes)
  if (spec.kind==="line") {
    if (b[0].right || b[1].left) return
    const x=b[1].p.subtract(b[0].p)
    return {origin:b[0].p,x,y:new Point(-x.y,x.x)}
  }
  const p=a[0].p
  let j=1,k=2
  for (let i=2;i<a.length;i++) if (p.distance(a[i].p)>p.distance(a[j].p)) j=i
  const u=a[j].p.subtract(p)
  for (let i=1;i<a.length;i++)
    if (Math.abs(cross(u,a[i].p.subtract(p)))>Math.abs(cross(u,a[k].p.subtract(p)))) k=i
  const v=a[k].p.subtract(p),det=cross(u,v)
  if (Math.abs(det)<1e-10) return
  const U=b[j].p.subtract(b[0].p),V=b[k].p.subtract(b[0].p)
  const x=U.multiply(v.y).subtract(V.multiply(u.y)).multiply(1/det)
  const y=V.multiply(u.x).subtract(U.multiply(v.x)).multiply(1/det)
  const basis={origin:b[0].p.subtract(x.multiply(p.x)).subtract(y.multiply(p.y)),x,y}
  const tolerance=1e-6*Math.max(1,x.length(),y.length())
  for (const [i,n] of a.entries()) {
    if (project(basis,n.p).distance(b[i].p)>tolerance) return
    for (const side of ["left","right"] as const) {
      const t=n[side],w=b[i][side]
      if (t && w ? linear(basis,t).distance(w)>tolerance : !!t!==!!w) return
    }
  }
  return basis
}

export function grips(spec:Primitive,b:Basis,z:number) {
  const hits:{key:Parameter,p:Point,value:(p:Point)=>number}[]=[]
  const add=(key:Parameter,p:Point,value:(p:Point)=>number)=>hits.push({key,p:project(b,p),value})
  if (spec.kind==="ellipse") {
    const {start=-90,sweep=360,inner=0}=spec
    const angle=(p:Point)=>Math.atan2(p.y,p.x)/rad
    add("start",polar(start,.8),angle)
    add("sweep",polar(start+sweep,1+14/(z*b.x.length())),p=>(angle(p)-start+360)%360 || 360)
    add("inner",polar(start+sweep/2,inner/100),p=>100*p.length())
  }
  if (spec.sides) {
    const distance=16/z
    hits.push({key:"sides",p:project(b,new Point(0,-1)).subtract(new Point(0,distance)),value:p=>
      spec.sides!+project(b,p).subtract(project(b,new Point(0,-1))).x*z/10})
    if (spec.kind==="star") add("inner",polar(-90+180/spec.sides,spec.inner!*.007),p=>p.length()/.007)
  }
  if (spec.kind==="arrow") {
    add("head",new Point(1-spec.head!/100,-.7),p=>(1-p.x)*100)
    add("shaft",new Point(.3,spec.shaft!/100),p=>Math.abs(p.y)*100)
  }
  return hits
}

// Rectangles already carry their independent corner settings on the four
// anchors. Recognise their affine image without upgrading older documents.
export function primitiveKind(shape:Shape) {
  if (shape.primitive) return shape.primitive.kind==="path" ? undefined : shape.primitive.kind
  const path=shape.paths[0]
  if (shape.paths.length!==1 || !path.closed || path.nodes.length!==4 || path.nodes.some(n=>n.left || n.right)) return
  const [a,b,c,d]=path.nodes
  if (a.p.add(c.p).distance(b.p.add(d.p))<1e-6) return "rectangle"
}
