import { Matrix, Point } from "@agasyanc/palka/geometry"
import { fillBounds } from "../fill_bounds"
import { gradientFrame } from "../gradients"
import type { Contour } from "../geometry"
import { length, type Size } from "./svg_common"

// Structured-cloneable inputs. CSS resolution and local resource references
// stay with the XML document. No DOM nodes or Palka instances cross threads.
export type RampInput={linear:boolean,attrs:Record<string,string>,transformMatrix?:DOMMatrix}
export type PaintInput={
  size:Size,fill?:RampInput,stroke?:RampInput,fillAlpha:string,strokeAlpha:string,
  line?:{fixed:boolean,width:string,cap:string,join:string,miter:string,dash:string,offset:string}
}
export type PaintResult=ReturnType<typeof preparePaint>
export function unit(s:string,fallback=1){
  const n=length(s,1)
  return Number.isFinite(n) ? Math.min(1,Math.max(0,n)) : fallback
}

function gradient({linear,attrs,transformMatrix}:RampInput,item:{paths:Contour[]},world:DOMMatrix,size:Size,width:number){
  const frame=gradientFrame(item,width)
  const bounds=attrs.gradientUnits!=="userSpaceOnUse"
  let map=world
  if(bounds){
    const {a,b,c,d,e,f}=world
    const rect=fillBounds(item,new Matrix(a,b,c,d,e,f).inverted())
    if(!rect) return
    map=world.translate(rect.x,rect.y).scale(rect.width,rect.height)
  }
  if(transformMatrix) map=map.multiply(transformMatrix)
  const {a,b,c,d}=map,det=a*d-b*c
  if(!det) return {kind:"last"} as const
  const coord=(key:string,base:number,fallback:string)=>length(attrs[key] ?? fallback,bounds ? 1 : base)
  function point(x:string,y:string,dx:string,dy:string){
    const p=map.transformPoint({x:coord(x,size.width,dx),y:coord(y,size.height,dy)})
    return new Point(p.x,p.y)
  }
  if(linear){
    const start=point("x1","y1","0","0")
    const vx=coord("x2",size.width,"100%")-coord("x1",size.width,"0")
    const vy=coord("y2",size.height,"0")-coord("y1",size.height,"0")
    // Transform the normal to the equal-color lines by inverse transpose.
    const normal=new Point((d*vx-b*vy)/det,(a*vy-c*vx)/det)
    const n=normal.length()
    if(!n) return {kind:"last"} as const
    const handle=start.add(normal.multiply((vx*vx+vy*vy)/(n*n)))
    return {kind:"linear",start:frame.local(start),end:frame.local(handle)} as const
  }
  const center=point("cx","cy","50%","50%")
  const focal=point("fx","fy",attrs.cx ?? "50%",attrs.cy ?? "50%")
  const r=coord("r",Math.hypot(size.width,size.height)/Math.SQRT2,"50%")
  if(!(r>0)) return {kind:"last"} as const
  // Factor out rotation of the source disk. The remaining ellipse has
  // a horizontal first radius, matching Magenta's on-canvas handle.
  const sy=Math.hypot(b,d),sx=Math.abs(det)/sy
  const shear=(a*b+c*d)/Math.abs(det),ratio=sy/sx
  const transform=new Matrix(1,0,shear,ratio)
  const focus=transform.inverted().transformPoint(focal.subtract(center))
  const radius=r*sx
  const scale=focus.length()>radius ? radius/focus.length() : 1
  return {kind:"radial",center:frame.local(center),radius:radius/frame.scale,ratio,shear,
    focal:frame.local(center.add(focus.multiply(scale)))} as const
}


function stroke(line:NonNullable<PaintInput["line"]>,matrix:DOMMatrix,size:Size){
  const diagonal=Math.hypot(size.width,size.height)/Math.SQRT2
  const scale=line.fixed ? 1 : Math.sqrt(Math.abs(matrix.a*matrix.d-matrix.b*matrix.c))
  const width=length(line.width,diagonal)*scale
  if(!(width>0 && Number.isFinite(width))) return
  const approximate=!line.fixed &&
    (Math.abs(Math.hypot(matrix.a,matrix.b)-Math.hypot(matrix.c,matrix.d))>1e-5*scale ||
     Math.abs(matrix.a*matrix.c+matrix.b*matrix.d)>1e-5*scale*scale)
  const pattern=line.dash==="none" ? [] : line.dash.split(/[\s,]+/).map(s=>length(s,diagonal)*scale)
  const dash=pattern.every(n=>Number.isFinite(n) && n>=0) && pattern.some(n=>n>0) ? pattern : []
  const offset=length(line.offset,diagonal)*scale,miter=Number(line.miter)
  return {approximate,width,cap:line.cap==="round" || line.cap==="square" ? line.cap : "butt",
    join:line.join==="round" || line.join==="bevel" ? line.join : "miter",
    miterLimit:Number.isFinite(miter) && miter>=1 ? miter : 4,dash,dashOffset:Number.isFinite(offset) ? offset : 0} as const
}

// A worker batch preserves shared references during structured clone.
// Reuse only shape-independent values, including the resolved dash array.
export function paintBatch(){
  let previous:PaintInput|undefined,world:DOMMatrix|undefined
  let common:ReturnType<typeof resolveStyle>|undefined
  return (input:PaintInput,paths:Contour[],matrix:DOMMatrix)=>{
    if(!common || world!==matrix || previous?.line!==input.line || previous?.size!==input.size ||
       previous.fillAlpha!==input.fillAlpha || previous.strokeAlpha!==input.strokeAlpha){
      previous=input
      world=matrix
      common=resolveStyle(input,matrix)
    }
    return preparePaint(input,paths,matrix,common)
  }
}

function resolveStyle(input:PaintInput,matrix:DOMMatrix){
  return {line:input.line && stroke(input.line,matrix,input.size),
    fillAlpha:unit(input.fillAlpha),strokeAlpha:unit(input.strokeAlpha)}
}

export function preparePaint(input:PaintInput,paths:Contour[],matrix:DOMMatrix,style=resolveStyle(input,matrix)){
  const {size}=input
  const {line,fillAlpha,strokeAlpha}=style
  return {line,fillAlpha,strokeAlpha,
    fill:input.fill && gradient(input.fill,{paths},matrix,size,1),
    stroke:line && input.stroke && gradient(input.stroke,{paths},matrix,size,line.width)}
}
