import { Point } from "@agasyanc/palka/geometry"
import type { CanvasKit, TypefaceFontProvider } from "canvaskit-wasm"
import type { CharacterStyle, ImageAsset, ImageObject, TextObject, TextRun } from "../document"
import { binaryAsset } from "../binary_asset"
import { decodeBytes } from "../images"
import { baseStyle } from "../text_runs"
import { textLayout } from "../text"
import { dimensions, pixels } from "./package/images"
import { frame, geometry, InvalidSVG, length, limit, type Size, type Warn } from "./svg_common"
import type { ImportAdapter } from "./import_plan"
import type { Style, svgPaints } from "./svg_paints"

type Limits=Parameters<ImportAdapter["prepare"]>[1]["limits"]
type Original=Size & {id:string}
const xlink="http://www.w3.org/1999/xlink"

// Texture definitions and visible images share the same budgets and bytes.
export function svgOriginals(kit:CanvasKit,assets:ImageAsset[],nextId:()=>string,limits:Limits,warn:Warn){
  const originals=new Map<string,Original>()
  let bytes=0,area=0
  return (el:Element,texture=false)=>{
    const href=(el.getAttribute("href") ?? el.getAttributeNS(xlink,"href") ?? "").trim()
    const match=href.match(/^data:image\/(?:png|jpeg|webp|gif);base64,([A-Za-z0-9+/\s]+={0,2})$/i)
    if(!match){
      if(texture || /^data:image\/(png|jpeg|webp|gif);base64,/i.test(href)) throw new InvalidSVG("asset","Invalid SVG image.")
      warn("external or unsupported image",el)
      return
    }
    const data=match[1].replace(/\s/g,"")
    const cached=originals.get(data)
    if(cached) return cached
    try {
      const decoded=decodeBytes(data)
      bytes+=decoded.length
      area+=pixels(decoded)
      limit(bytes>limits.originalBytes || area>limits.decodedPixels)
      const [width,height]=dimensions(decoded)
      const image=kit.MakeImageFromEncoded(decoded)
      if(!image) throw Error()
      try {
        if(image.width()!==width || image.height()!==height) throw Error()
      } finally {image.delete()}
      const result={id:nextId(),width,height}
      originals.set(data,result)
      assets.push(binaryAsset(result.id,decoded))
      return result
    } catch(error){
      if(error instanceof InvalidSVG) throw error
      throw new InvalidSVG("asset","Invalid SVG image.")
    }
  }
}

export function svgImage(el:Element,original:Original,matrix:DOMMatrix,size:Size,nextId:()=>string,name:string){
  const x=length(el.getAttribute("x"),size.width),y=length(el.getAttribute("y"),size.height)
  const w=el.getAttribute("width"),h=el.getAttribute("height")
  const ratio=original.width/original.height
  const autoW=!w || w==="auto",autoH=!h || h==="auto"
  const width=autoW ? autoH ? original.width : length(h,size.height)*ratio : length(w,size.width)
  const height=autoH ? width/ratio : length(h,size.height)
  if(!Number.isFinite(x+y+width+height) || width<0 || height<0) throw new InvalidSVG("malformed","Invalid SVG image bounds.")
  if(!width || !height) return []
  const viewport=matrix.translate(x,y)
  const [align,mode]=(el.getAttribute("preserveAspectRatio") ?? "xMidYMid meet").trim().replace(/^defer\s+/,"").split(/\s+/)
  let dw=width,dh=height,dx=0,dy=0
  if(align!=="none"){
    const match=align.match(/^x(Min|Mid|Max)Y(Min|Mid|Max)$/)
    if(!match) throw new InvalidSVG("malformed","Invalid image aspect ratio.")
    const scale=(mode==="slice" ? Math.max : Math.min)(width/original.width,height/original.height)
    dw=original.width*scale
    dh=original.height*scale
    const factor=(s:string)=>s==="Min" ? 0 : s==="Max" ? 1 : .5
    dx=(width-dw)*factor(match[1])
    dy=(height-dh)*factor(match[2])
  }
  const image:ImageObject={id:nextId(),type:"image",assetId:original.id,...geometry(viewport.translate(dx,dy),dw,dh)}
  if(name) image.layerName=name
  if(mode!=="slice" || align==="none" || el.getAttribute("overflow")==="visible") return [image]
  const crop=frame(nextId(),name || "Image",viewport,{width,height},true)
  image.parentId=crop.id
  return [crop,image]
}

type Paints=ReturnType<typeof svgPaints>
function distance(value:string|null,base:number,em:number){
  if(value?.endsWith("em")) return parseFloat(value)*em
  return length(value,base)
}

function characters(el:Element,style:Style,paints:Paints,warn:Warn,alpha:number):CharacterStyle{
  const face=style["font-family"].split(",")[0].replace(/['"\s]/g,"").toLowerCase()
  const serif=["serif","notoserif","times","timesnewroman","georgia"].includes(face)
  if(!["serif","sans-serif","inter","notoserif","system-ui"].includes(face))
    warn(serif ? "font replaced by Noto Serif" : "font replaced by Inter",el,"font-substitution")
  const weight=style["font-weight"]==="bold" ? 700 : Number(style["font-weight"]) || 400
  const size=Number(style["font-size"])
  const spacing=distance(style["letter-spacing"],size,size)
  const fill=style.fill
  if(fill.startsWith("url(") || style.stroke!=="none") warn("text paint",el,"approximation")
  const color=paints.color(fill==="none" || fill.startsWith("url(") ? "black" : fill,style,el)
  const opacity=fill==="none" ? 0 : length(style["fill-opacity"],1)
  const a=alpha*color.alpha*(Number.isFinite(opacity) ? Math.max(0,Math.min(1,opacity)) : 1)
  return {family:serif ? "NotoSerif" : "Inter",bold:weight>=600,
    weight:weight===400 || weight===700 ? undefined : Math.max(100,Math.min(900,weight)),
    italic:/^(italic|oblique)/.test(style["font-style"]) || undefined,size,leading:120,
    tracking:Number.isFinite(spacing) ? spacing*100/size : 0,color:color.opacify(a).toRgbaString()}
}

// Positioned spans start a new editable block. Inline spans stay in the
// paragraph and use the same UTF-16 run boundaries as the text editor.
export function svgText(kit:CanvasKit,fonts:TypefaceFontProvider|undefined,nextId:()=>string,limits:Limits,warn:Warn){
  const layout=fonts && textLayout(kit,fonts)
  let total=0,visited=0
  return (el:Element,style:Style,matrix:DOMMatrix,size:Size,paints:Paints,name:string)=>{
    const items:TextObject[]=[]
    if(!layout){warn("text fonts unavailable",el);return items}
    let x=0,y=0,text="",runs:TextRun[]=[],anchor=style["text-anchor"],baseline=style["dominant-baseline"]
    let space=false
    function flush(){
      if(!text || !layout) return
      const item:TextObject={...baseStyle(runs[0]),type:"text",text,id:nextId(),center:new Point(),width:1,height:1,rotation:0,
        align:anchor==="middle" ? "Center" : anchor==="end" ? "Right" : "Left"}
      if(name) item.layerName=name
      if(runs.length>1) item.runs=runs
      try {
        const {paragraph,width,height}=layout.layout(item)
        const top=baseline==="middle" || baseline==="central" ? height/2 :
          baseline==="hanging" || baseline==="text-before-edge" ? 0 : paragraph.getAlphabeticBaseline()
        const left=anchor==="middle" ? width/2 : anchor==="end" ? width : 0
        Object.assign(item,geometry(matrix.translate(x-left,y-top),width,height))
        x+=paragraph.getMaxIntrinsicWidth()-left
      } finally {layout.retain(new Set())}
      items.push(item)
      text=""
      runs=[]
      space=false
    }
    function visit(node:Element,current:Style,depth:number,alpha:number){
      limit(depth>limits.depth || ++visited>limits.expandedElements)
      if(current.display==="none" || current.visibility==="hidden") return
      const em=Number(current["font-size"])
      if(["x","y","dx","dy"].some(key=>node.hasAttribute(key))){
        flush()
        function read(key:string,base:number,fallback:number){
          const value=node.getAttribute(key)
          if(!value) return fallback
          const list=value.trim().split(/[\s,]+/)
          if(list.length>1) warn("per-character positions",node,"approximation")
          const n=distance(list[0],base,em)
          return Number.isFinite(n) ? n : fallback
        }
        x=read("x",size.width,x)+read("dx",size.width,0)
        y=read("y",size.height,y)+read("dy",size.height,0)
        anchor=current["text-anchor"]
        baseline=current["dominant-baseline"]
      }
      if(node.hasAttribute("rotate") || node.hasAttribute("textLength")) warn("text positioning",node,"approximation")
      for(const child of node.childNodes){
        if(child instanceof Element){
          if(child.localName!=="tspan" && child.localName!=="a"){if(child.localName!=="title" && child.localName!=="desc") warn("text element",child);continue}
          const nested=paints.resolve(child,current)
          visit(child,nested,depth+1,alpha*nested.alpha)
        } else if(child.nodeType===3 || child.nodeType===4){
          const raw=child.nodeValue ?? ""
          total+=raw.length
          limit(total>1_000_000 || runs.length>=8192)
          const preserve=node.closest('[xml\\:space]')?.getAttribute("xml:space")==="preserve"
          const chunk=preserve ? raw.replace(/[\t\r\n]/g," ") : raw.replace(/[\t\r\n ]+/g," ").trim()
          if(!chunk){space ||= !!raw;continue}
          if(!preserve && text && (space || /^\s/.test(raw))) text+=" "
          text+=chunk
          space=!preserve && /\s$/.test(raw)
          runs.push({...characters(node,current,paints,warn,alpha),id:nextId(),end:text.length})
        }
      }
    }
    visit(el,style,1,1)
    flush()
    return items
  }
}
