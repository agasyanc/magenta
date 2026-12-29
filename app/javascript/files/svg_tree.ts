import { svgImage, type svgOriginals, type svgText } from "./svg_content"
import { fillBounds } from "../fill_bounds"
import { extent, type Item } from "../frames"
import { bounds } from "../selection"
import { Matrix, Point, Rectangle } from "@agasyanc/palka/geometry"
import type { FrameObject, GroupObject, VectorObject } from "../document"
import type { ImportAdapter, ImportPlan } from "./import_plan"
import { basis, frame, InvalidSVG, length, limit, type Size, type Warn } from "./svg_common"
import type { PaintInput, PaintResult } from "./svg_paint_plan"
import { svgPaints, type Style } from "./svg_paints"

function viewport(el:Element,parent:Size,root:boolean,use?:Element){
  const raw=el.getAttribute("viewBox")
  const box=raw===null ? undefined : raw.trim().split(/[\s,]+/).map(Number)
  if(box && (box.length!==4 || !box.every(Number.isFinite) || box[2]<=0 || box[3]<=0))
    throw new InvalidSVG("malformed","Invalid SVG viewBox.")
  const width=use?.getAttribute("width") ?? el.getAttribute("width")
  const height=use?.getAttribute("height") ?? el.getAttribute("height")
  const base=root && box ? {width:box[2],height:box[3]} : parent
  const w=length(width,base.width,base.width)
  const h=length(height,base.height,base.height)
  const ratio=box && box[2]/box[3]
  const size={
    width:root && ratio && !width && height ? h*ratio : w,
    height:root && ratio && !height && width ? w/ratio : h
  }
  if(!Number.isFinite(size.width+size.height) || size.width<0 || size.height<0)
    throw new InvalidSVG("malformed","Invalid SVG viewport.")
  const view=new DOMMatrix()
  if(box){
    const [x,y,bw,bh]=box
    const [align,mode]= (el.getAttribute("preserveAspectRatio") ?? "xMidYMid meet").trim().replace(/^defer\s+/,"").split(/\s+/)
    const sx=size.width/bw,sy=size.height/bh
    if(align==="none") view.scaleSelf(sx,sy)
    else {
      const match=align.match(/^x(Min|Mid|Max)Y(Min|Mid|Max)$/)
      if(!match || mode && !["meet","slice"].includes(mode)) throw new InvalidSVG("malformed","Invalid SVG aspect ratio.")
      const offset=(value:string)=>value==="Max" ? 1 : value==="Mid" ? .5 : 0
      const scale=mode==="slice" ? Math.max(sx,sy) : Math.min(sx,sy)
      view.translateSelf((size.width-bw*scale)*offset(match[1]),(size.height-bh*scale)*offset(match[2])).scaleSelf(scale)
    }
    view.translateSelf(-x,-y)
  }
  const user={width:size.width/(view.a || 1),height:size.height/(view.d || 1)}
  return {size,user,view,explicit:!!box || !!width && !!height}
}

function nameOf(el:Element){
  return (el.getAttribute("inkscape:label") || el.getAttribute("aria-label") ||
    (el.firstElementChild && Array.from(el.children).find(child=>child.localName==="title")?.textContent) || el.id || "").trim().slice(0,120)
}

type Context={
  objects:ImportPlan["objects"]
  nextId:()=>string
  warn:Warn
  original:ReturnType<typeof svgOriginals>
  textBlock:ReturnType<typeof svgText>
  ids?:Map<string,Element>
  total:number
  emit:(action:()=>void)=>void
  flush:(drain:boolean)=>Promise<void>
  viewport?:(rect:Rectangle)=>void
  convert:(el:Element,matrix:DOMMatrix,size:Size,finish:(item:VectorObject,result?:PaintResult)=>void,paint?:PaintInput)=>void
}
const ignored=new Set(["defs","filter","mask","pattern","marker","metadata","title","desc","style","linearGradient","radialGradient"])
const unsupported=new Set(["foreignObject","script"])
const xlink="http://www.w3.org/1999/xlink"

// Traverse the expanded tree in paint order. Only the current chain of
// references is active, so sibling uses of the same symbol remain independent.
export async function svgTree(xml:XMLDocument,ctx:Context,{signal,limits,progress,metrics}:Parameters<ImportAdapter["prepare"]>[1]){
  const {objects,nextId,warn,convert,emit}=ctx
  const root=xml.documentElement
  const ids=ctx.ids ?? new Map<string,Element>()
  const active=new Set<Element>([root])
  const transforms=new WeakMap<Element,DOMMatrix>()
  let clipping=0
  let count=0,expanded=0,last=performance.now()
  const weights=new WeakMap<Element,number>()
  if(!ctx.ids) for(const el of xml.querySelectorAll("[id]")){
    if(!el.id) continue
    if(ids.has(el.id)) throw new InvalidSVG("malformed","Duplicate SVG identifier.")
    ids.set(el.id,el)
  }
  const paints=svgPaints(xml,ids,warn,limits)
  let viewportRect:Rectangle|undefined,rootFrame:FrameObject|undefined
  function* visit(el:Element,parent:DOMMatrix,size:Size,depth:number,inherited?:Style,parentId?:string,use?:Element):Generator<boolean>{
    limit(depth>limits.depth || ++count>limits.expandedElements)
    if(count%256===0) yield false
    // Bound repeated large attributes as well as the number of instances.
    if(active.size>1){
      let weight=weights.get(el)
      if(weight===undefined){
        weight=0
        for(const attribute of el.attributes) weight+=attribute.value.length
        weights.set(el,weight)
      }
      expanded+=weight
      limit(expanded>limits.inputBytes)
    }
    const tag=el.localName
    if(el.namespaceURI && el.namespaceURI!=="http://www.w3.org/2000/svg"){warn("foreign element",el);return}
    if(ignored.has(tag) || tag==="clipPath" && !clipping || tag==="symbol" && !use || el.hasAttribute("data-magenta-layer")) return
    if(unsupported.has(tag)){ warn(tag,el); return }
    let matrix=parent
    if(el.hasAttribute("transform")){
      let transform=transforms.get(el)
      if(!transform){
        const proxy=document.createElementNS("http://www.w3.org/2000/svg","g")
        proxy.setAttribute("transform",el.getAttribute("transform")!)
        const parsed=proxy.transform.baseVal.consolidate()
        if(!parsed) throw new InvalidSVG("malformed","Invalid SVG transform.")
        const {a,b,c,d,e,f}=parsed.matrix
        transform=new DOMMatrix([a,b,c,d,e,f])
        transforms.set(el,transform)
      }
      matrix=parent.multiply(transform)
      const det=matrix.a*matrix.d-matrix.b*matrix.c
      if(!Number.isFinite(det+matrix.e+matrix.f)) throw new InvalidSVG("malformed","Invalid SVG transform.")
      if(!det) return
    }
    const style=paints.resolve(el,inherited)
    if(clipping && (style.display==="none" || style.visibility==="hidden")) return
    if(style.mask!=="none" && !el.hasAttribute("data-magenta-appearance")) warn("mask",el)
    // Clipboard paths carry native effects alongside the SVG fallback.
    if(style.filter!=="none" && !(style.filter.startsWith("url(#magenta-fx-") &&
      el.querySelector(":scope > [data-magenta-appearance]"))) warn("filter",el)
    const ref=style["clip-path"]
    // Replay structural changes in source order alongside worker results.
    // Only object-relative clip coordinates need a synchronous bounds read.
    let start=0
    if(ref!=="none") emit(()=>{start=objects.length})
    yield* content(el,matrix,size,depth,style,parentId,use)
    if(ref==="none") return
    const resolving=metrics && performance.now()
    const id=ref.match(/^url\(\s*["']?#([^"')\s]+)["']?\s*\)$/i)?.[1]
    const clip=id && ids.get(id)
    if(!clip || clip.localName!=="clipPath"){
      warn("clipPath",el,"missing-reference")
      return
    }
    if(active.has(clip)) throw new InvalidSVG("cycle","Circular SVG clip reference.")
    let map=matrix
    if(tag==="svg" || tag==="symbol"){
      const vp=viewport(el,size,el===root,use)
      if(el!==root && tag==="svg") map=map.translate(length(el.getAttribute("x"),size.width),length(el.getAttribute("y"),size.height))
      map=map.multiply(vp.view)
      size=vp.user
    }
    if(clip.getAttribute("clipPathUnits")==="objectBoundingBox"){
      yield true
      if(objects.length===start) return
      const rect=localBounds(objects.slice(start),map)
      if(!rect || !rect.width || !rect.height){objects.length=start;return}
      map=map.translate(rect.x,rect.y).scale(rect.width,rect.height)
      size={width:1,height:1}
    }
    const group:GroupObject={type:"group",id:nextId(),name:"Clip",parentId,center:new Point(),width:1,height:1,rotation:0}
    if(metrics){
      metrics.clipCount=(metrics.clipCount ?? 0)+1
      metrics.clipResolveMs=(metrics.clipResolveMs ?? 0)+performance.now()-resolving!
    }
    let maskStart=0
    emit(()=>{maskStart=objects.length})
    active.add(clip)
    clipping++
    try {yield* visit(clip,map,size,depth+1,undefined,group.id)}
    finally {clipping--;active.delete(clip)}
    emit(()=>{
      if(start===maskStart){objects.length=start;return}
      if(objects.length===maskStart){
        // An empty clip hides its contents. Keep the source editable.
        for(let i=start;i<maskStart;i++) if(objects[i].parentId===parentId) objects[i].hidden=true
        return
      }
      const grouping=metrics && performance.now()
      const mask=objects[maskStart]
      group.maskId=mask.id
      for(let i=start;i<maskStart;i++) if(objects[i].parentId===parentId) objects[i].parentId=group.id
      objects.splice(start,0,group)
      if(metrics) metrics.clipGroupMs=(metrics.clipGroupMs ?? 0)+performance.now()-grouping!
    })
  }
  function* content(el:Element,matrix:DOMMatrix,size:Size,depth:number,style:Style,parentId?:string,use?:Element):Generator<boolean>{
    const tag=el.localName
    const hidden=style.display==="none" || style.visibility==="hidden"
    const name=nameOf(el)
    if(el!==root && (tag==="svg" || tag==="use")){
      const x=length(el.getAttribute("x"),size.width),y=length(el.getAttribute("y"),size.height)
      if(!Number.isFinite(x+y)) throw new InvalidSVG("malformed","Invalid SVG position.")
      matrix=matrix.translate(x,y)
    }
    let start=0
    let container:GroupObject|FrameObject|undefined
    if(tag==="svg" || tag==="symbol"){
      const vp=viewport(el,size,el===root,use)
      if(!vp.size.width || !vp.size.height) return
      const clip=el.getAttribute("overflow")!=="visible"
      if(el===root){
        if(vp.explicit){
          viewportRect=new Rectangle(0,0,vp.size.width,vp.size.height)
          ctx.viewport?.(viewportRect)
          rootFrame=frame(nextId(),name || "SVG",new DOMMatrix(),vp.size,clip)
        }
        if(style.alpha<1 || hidden) container={type:"group",id:nextId(),name:name || "SVG",rotation:0,center:new Point(),width:1,height:1}
      } else container=frame(nextId(),name || "SVG",matrix,vp.size,clip)
      size=vp.user
      matrix=matrix.multiply(vp.view)
    } else if(tag==="image" || tag==="text"){
      if(clipping && tag==="image"){warn("image in clipPath",el);return}
      const original=tag==="image" && ctx.original(el)
      const items=tag==="text" ? ctx.textBlock(el,style,matrix,size,paints,name) :
        original ? svgImage(el,original,matrix,size,nextId,name) : []
      const grouped=tag==="text" && items.length>1
      if(grouped){
        const group:GroupObject={type:"group",name:name || "Text",id:nextId(),parentId,center:new Point(),width:1,height:1,...basis(matrix)}
        if(hidden) group.hidden=true
        if(style.alpha<1 && !clipping) group.compositeOpacity=style.alpha
        emit(()=>objects.push(group))
        parentId=group.id
      }
      for(const item of items){
        if(clipping && item.type==="text"){
          item.color="#000000"
          for(const run of item.runs ?? []) run.color="#000000"
        }
        if(!item.parentId){
          item.parentId=parentId
          if(hidden && !grouped) item.hidden=true
          if(style.alpha<1 && !clipping && !grouped) item.compositeOpacity=style.alpha
        }
        emit(()=>objects.push(item))
      }
      return
    } else if(tag==="g" || tag==="a" || tag==="use" || tag==="clipPath"){
      container={type:"group",id:nextId(),name:name || (tag==="use" ? "Use" : "Group"),
        ...basis(matrix),center:new Point(),width:1,height:1}
    } else {
      const native=el.hasAttribute("data-magenta-open") || el.hasAttribute("data-magenta-appearance")
      const inClip=!!clipping
      const plan=inClip || native ? undefined : paints.plan(el,style,matrix,size)
      convert(el,matrix,size,(item,result)=>{
        if(inClip){
          item.fill=true
          item.evenOdd=style["clip-rule"]==="evenodd"
          delete item.width
          delete item.appearance
          delete item.compositeOpacity
        } else if(!item.appearance && !el.hasAttribute("data-magenta-open")) (plan ?? paints.plan(el,style,matrix,size)).apply(item,result)
        item.parentId=parentId
        if(hidden) item.hidden=true
        if(name) item.layerName=name
      },plan?.input)
      return
    }
    if(container){
      if(!clipping && style.alpha<1) container.compositeOpacity=style.alpha
      container.parentId=parentId
      if(hidden) container.hidden=true
      emit(()=>{start=objects.length;objects.push(container!)})
      parentId=container.id
    }
    if(tag==="use"){
      const href=(el.getAttribute("href") ?? el.getAttributeNS(xlink,"href") ?? "").trim()
      const target=href.startsWith("#") && ids.get(href.slice(1))
      if(!target) warn("use",el,"missing-reference")
      else {
        if(active.has(target)) throw new InvalidSVG("cycle","Circular SVG reference.")
        active.add(target)
        yield* visit(target,matrix,size,depth+1,style,parentId,el)
        active.delete(target)
      }
    } else {
      for(let child=el.firstElementChild;child;child=child.nextElementSibling)
        yield* visit(child,matrix,size,depth+1,style,parentId)
    }
    if(container) emit(()=>{
      if(objects.length===start+1) objects.pop()
      else if(tag==="clipPath" && objects.length===start+2 && objects[start+1].type==="vector"){
        // A single contour can go straight into the mask editor.
        objects.splice(start,1)
        objects[start].parentId=container!.parentId
      }
    })
  }
  progress?.("convert",0,ctx.total)
  for(const drain of visit(root,new DOMMatrix(),{width:300,height:150},1)){
    await ctx.flush(drain)
    if(performance.now()-last>8){
      progress?.("convert",count,count<ctx.total ? ctx.total : undefined)
      // Use a timer task so queued input and timers can run between batches.
      await new Promise(resolve=>setTimeout(resolve,0))
      last=performance.now()
    }
    signal.throwIfAborted()
  }
  await ctx.flush(true)
  progress?.("convert",count,count)
  return {viewport:viewportRect,rootFrame}
}

// SVG objectBoundingBox is measured before the target transform, excluding
// stroke width. Project cubic extrema in that coordinate system.
function localBounds(items:Item[],matrix:DOMMatrix){
  const {a,b,c,d,e,f}=matrix
  const inverse=new Matrix(a,b,c,d,e,f).inverted()
  let rect:Rectangle|undefined
  for(const item of items){
    if(item.type==="group" || item.hidden) continue
    const box=item.type==="vector" ? fillBounds(item,inverse) : bounds(extent(item).map(p=>inverse.transformPoint(p)))
    if(box) rect=rect ? rect.expand(box) : box
  }
  return rect
}
