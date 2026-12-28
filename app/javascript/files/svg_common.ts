import { Point } from "@agasyanc/palka/geometry"
import type { FrameObject } from "../document"
import type { ImportResult, ImportWarning } from "./import_plan"
export type Warn=(feature:string,el:Element,code?:ImportWarning["code"])=>void
type Failure=Extract<ImportResult,{status:"failed"}>
export class InvalidSVG extends Error {
  constructor(readonly code:Failure["code"],message:string){super(message)}
}
export function limit(exceeded:boolean){
  if(exceeded) throw new InvalidSVG("limit","SVG exceeds the import limits.")
}

export type Size={width:number,height:number}
const units:Record<string,number>={px:1,in:96,cm:96/2.54,mm:96/25.4,q:96/101.6,pt:96/72,pc:16}
export function length(value:string|null,base:number,fallback=0){
  if(value===null || value.trim()==="auto") return fallback
  const match=value.trim().match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%|px|mm|cm|in|q|pt|pc)?$/i)
  if(!match) return NaN
  const unit=match[2]?.toLowerCase() ?? "px"
  return Number(match[1])*(unit==="%" ? base/100 : units[unit])
}

export function basis(m:DOMMatrix){
  const rotation=Math.atan2(m.b,m.a)
  const shear=(m.a*m.c+m.b*m.d)/(m.a*m.d-m.b*m.c)
  return {rotation,shear:Math.abs(shear)>1e-10 ? shear : undefined}
}

export function geometry(m:DOMMatrix,w:number,h:number){
  const {x,y}=m.transformPoint({x:w/2,y:h/2})
  const scale=Math.hypot(m.a,m.b)
  const width=w*scale,height=h*Math.abs(m.a*m.d-m.b*m.c)/scale
  if(!Number.isFinite(x+y+width+height) || !(width>0 && height>0)) throw new InvalidSVG("malformed","Invalid SVG frame.")
  return {center:new Point(x,y),width,height,...basis(m),flipY:m.a*m.d-m.b*m.c<0 || undefined}
}

export function frame(id:string,name:string,m:DOMMatrix,size:Size,clip:boolean):FrameObject{
  return {type:"frame",id,name,...geometry(m,size.width,size.height),color:"#00000000",clip}
}
