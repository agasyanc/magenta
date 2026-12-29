import { paintBatch,type PaintInput,type PaintResult } from "./svg_paint_plan"
import { Point } from "@agasyanc/palka/geometry"
import type { CanvasKit } from "canvaskit-wasm"
import { closeContour, decode, decodeCommands, type Anchor, type Contour } from "../geometry"
import { InvalidSVG, limit } from "./svg_common"

export type PathInput={d:string,matrix?:DOMMatrix,paint?:PaintInput}
export type GeometrySetup={wasm:string,module:WebAssembly.Module}|{wasm:string,warm:true}
export type GeometryRequest={wasm:string,inputs:PathInput[],remaining:number}
export type GeometryReply={data:Float64Array,used:number,prefetched:number,paints?:(PaintResult|undefined)[]} | {error:"limit"|"malformed",message:string}

// Short polylines with explicit commands and exactly representable integer
// coordinates need no WASM. Delegate all other syntax to CanvasKit, including
// implicit repetitions, curves, multiple contours and ambiguous separators.
const command=/[ \t\r\n]*([MmLlHhVv])[ \t\r\n]*([+-]?\d{1,8})/y
const ordinate=/(?:[ \t\r\n]*,[ \t\r\n]*|[ \t\r\n]+)([+-]?\d{1,8})/y
export function straightPath({d,matrix}:PathInput){
  if(d.length>4096 || /[^MmLlHhVvZz0-9+, \t\r\n-]/.test(d)) return
  const path:Contour={closed:false,nodes:[]}
  const transform=matrix && !matrix.isIdentity
  let x=0,y=0,i=0
  while(i<d.length){
    command.lastIndex=i
    const match=command.exec(d)
    if(!match) break
    const [,op,value]=match
    if((i===0)!==(op==="M" || op==="m")) return
    const relative=op===op.toLowerCase()
    const a=Number(value)
    i=command.lastIndex
    if(op==="V" || op==="v") y=relative ? y+a : a
    else {
      x=relative ? x+a : a
      if(op!=="H" && op!=="h"){
        ordinate.lastIndex=i
        const second=ordinate.exec(d)
        if(!second) return
        const b=Number(second[1])
        if(Math.abs(b)>16777216) return
        y=relative ? y+b : b
        i=ordinate.lastIndex
      }
    }
    if(Math.max(Math.abs(a),Math.abs(x),Math.abs(y))>16777216) return
    const p=transform ? matrix.transformPoint({x,y}) : {x,y}
    if(!Number.isFinite(p.x+p.y)) throw new InvalidSVG("malformed","Invalid SVG coordinate.")
    path.nodes.push({p:new Point(p.x,p.y)})
  }
  if(path.nodes.length<2) return
  const tail=d.slice(i).trim()
  if(tail==="Z" || tail==="z") closeContour(path)
  else if(tail) return
  return [path]
}

// Both the worker and the synchronous compatibility reader use this budget.
// Repeated implicit commands count even when the path omits the verb.
export function readGeometry(kit:CanvasKit,{d,matrix}:PathInput,remaining:number){
  checkTokens(d,remaining)
  return validate(decode(kit,d,matrix),remaining)
}

function checkTokens(d:string,remaining:number){
  if(d.length>remaining){
    let operands=0,verbs=0
    for(const token of d.matchAll(/[a-df-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)){
      if(/^[a-z]/i.test(token[0])) limit(++verbs>remaining)
      limit(++operands>8*remaining)
    }
  }
}

function validate(paths:Contour[],remaining:number){
  let used=0
  for(const path of paths){
    used+=path.nodes.length+Number(path.closed)
    limit(used>remaining)
    for(const {left,right} of path.nodes){
      if(left && !Number.isFinite(left.x+left.y) || right && !Number.isFinite(right.x+right.y))
        throw new InvalidSVG("malformed","Invalid SVG control point.")
    }
  }
  return {paths,used}
}

// One transferable buffer per batch. Signed node counts encode closure.
// Float64 preserves transformed coordinates and relative cubic handles.
export function packGeometry(kit:CanvasKit|undefined,{inputs,remaining}:GeometryRequest,prefix?:Map<string,Float32Array>){
  const values:number[]=[]
  const paints=inputs.some(input=>input.paint) ? new Array<PaintResult|undefined>(inputs.length) : undefined
  const preparePaint=paintBatch()
  let used=0,prefetched=0
  for(let i=0;i<inputs.length;i++){
    const input=inputs[i]
    checkTokens(input.d,remaining-used)
    const commands=prefix?.get(input.d)
    if(commands) prefetched++
    const paths=commands && kit ? decodeCommands(kit,commands,input.matrix?.isIdentity ? undefined : input.matrix) :
      straightPath(input) ?? (kit && decode(kit,input.d,input.matrix))
    if(!paths) return
    const result=validate(paths,remaining-used)
    if(paints && input.paint && paths.length) paints[i]=preparePaint(input.paint,paths,input.matrix ?? new DOMMatrix())
    used+=result.used
    values.push(result.paths.length)
    for(const path of result.paths){
      values.push(path.closed ? -path.nodes.length : path.nodes.length)
      for(const {p,left,right,free} of path.nodes){
        values.push(p.x,p.y,(left?1:0)|(right?2:0)|(free?4:0))
        if(left) values.push(left.x,left.y)
        if(right) values.push(right.x,right.y)
      }
    }
  }
  return {data:new Float64Array(values),used,paints,prefetched}
}

export function geometryReader(data:Float64Array){
  let i=0
  const point=()=>new Point(data[i++],data[i++])
  function read(){
    const paths:Contour[]=[]
    for(let n=data[i++];n>0;n--){
      const count=data[i++]
      const nodes:Anchor[]=[]
      for(let j=0;j<Math.abs(count);j++){
        const node:Anchor={p:point()}
        const flags=data[i++]
        if(flags&1) node.left=point()
        if(flags&2) node.right=point()
        if(flags&3) node.free=!!(flags&4)
        nodes.push(node)
      }
      paths.push({nodes,closed:count<0})
    }
    return paths
  }
  read.done=()=>i===data.length
  return read
}
