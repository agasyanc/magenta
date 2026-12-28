import { SaxesParser } from "saxes"
import { InvalidSVG, limit } from "./svg_common"

export type XMLRequest={xml:string|Blob,wasm:string,maxBytes:number,maxElements:number,maxDepth:number,maxCommands:number}
export type XMLChunk={tokens:(number|string)[],count:number}
export type XMLDone={xmlMs:number}
// A flat sequence avoids cloning entire node graphs. Open tags carry their
// qualified name, namespace and attribute triples. Other records are close
// (0), text (3) and CDATA (4). No scripts, DTDs or external resources run.
export async function parseXML(request:XMLRequest,send:(chunk:XMLChunk)=>void,warm:(d:string)=>void){
  const {xml,maxBytes,maxElements,maxDepth}=request
  const source=typeof xml==="string" ? xml : await xml.text()
  limit(source.length>maxBytes || new TextEncoder().encode(source).length>maxBytes)
  const start=performance.now()
  const markup=source.trim()
  const malformed=()=>{throw new InvalidSVG("malformed","Invalid SVG document.")}
  if(/<!ENTITY\b|<!DOCTYPE[^>]*\[/i.test(markup)) malformed()
  let tokens:XMLChunk["tokens"]=[]
  let count=0,depth=0
  function flush(){
    if(tokens.length) send({tokens,count})
    tokens=[]
  }
  const parser=new SaxesParser({xmlns:true,position:false})
  parser.on("error",malformed)
  parser.on("doctype",value=>{if(value.includes("[")) malformed()})
  parser.on("opentag",tag=>{
    limit(++count>maxElements || ++depth>maxDepth)
    if(count===1 && (tag.local!=="svg" || tag.uri && tag.uri!=="http://www.w3.org/2000/svg")) malformed()
    const attrs=tag.attributes
    const index=tokens.push(1,tag.name,tag.uri,0)-1
    let size=0
    for(const key in attrs){
      const attr=attrs[key]
      tokens.push(attr.name,attr.uri,attr.value)
      size++
    }
    tokens[index]=size
    if(tag.local==="path" && attrs.d && /[CcSsTtQqAa]/.test(attrs.d.value)) warm(attrs.d.value)
    if(tokens.length>=4096) flush()
  })
  parser.on("closetag",()=>{depth--;tokens.push(0)})
  function characters(type:3|4,text:string){
    if(depth) tokens.push(type,text)
    if(tokens.length>=4096) flush()
  }
  parser.on("text",text=>characters(3,text))
  parser.on("cdata",text=>characters(4,text))
  parser.write(markup).close()
  flush()
  return {xmlMs:performance.now()-start}
}
