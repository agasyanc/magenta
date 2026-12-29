import { Appearance, Fill } from "@agasyanc/palka/appearance"
import { Color } from "@agasyanc/palka/color"
import { Matrix } from "@agasyanc/palka/geometry"
import { GradientStop, LinearGradient, RadialGradient, SolidPaint, type Paint } from "@agasyanc/palka/paint"
import { ink } from "../appearance"
import type { VectorObject } from "../document"
import { preparePaint, unit, type PaintInput, type PaintResult, type RampInput } from "./svg_paint_plan"
import { EditorStroke } from "../strokes"
import type { ImportAdapter } from "./import_plan"
import { InvalidSVG, length, limit, type Size, type Warn } from "./svg_common"

const initial={
  color:"black",fill:"black",stroke:"none","fill-rule":"nonzero","fill-opacity":"1","stroke-opacity":"1",
  "stroke-width":"1","stroke-linecap":"butt","stroke-linejoin":"miter","stroke-miterlimit":"4",
  "stroke-dasharray":"none","stroke-dashoffset":"0",visibility:"visible","paint-order":"normal",
  filter:"none",mask:"none","clip-path":"none","clip-rule":"nonzero","font-family":"serif","font-size":"16","font-weight":"400",
  "font-style":"normal","letter-spacing":"normal","text-anchor":"start","dominant-baseline":"auto",
  "stop-color":"black","stop-opacity":"1",opacity:"1",display:"inline","vector-effect":"none"
}
type Property=keyof typeof initial
const properties=Object.keys(initial) as Property[]
const local=new Set<Property>(["filter","mask","clip-path","stop-color","stop-opacity","opacity","display","vector-effect"])
export type Style=Record<Property,string> & {alpha:number}
const defaults:Style={...initial,alpha:1}
const reference=/^url\(\s*["']?#([^\s"')]+)["']?\s*\)\s*(.*)$/i

// Read only presentation declarations. Never attach the sheet or source
// elements to the active document, or resolve remote stylesheets.
function cascade(xml:XMLDocument,warn:Warn){
  const rules:{selector:string,rank:number,style:CSSStyleDeclaration}[]=[]
  for(const node of xml.querySelectorAll("style")){
    const css=node.textContent ?? ""
    if(css.includes("@")){warn("CSS at-rule",node);continue}
    const sheet=new CSSStyleSheet()
    sheet.replaceSync(css)
    for(const rule of sheet.cssRules) if(rule instanceof CSSStyleRule){
      for(const part of rule.selectorText.split(",")){
        const selector=part.trim()
        if(!/^[\w.#* >-]+$/.test(selector)){warn("CSS selector",node);continue}
        const rank=(selector.match(/#/g)?.length ?? 0)*10000+(selector.match(/\./g)?.length ?? 0)*100+
          (selector.match(/(?:^|[ >])[a-z]/gi)?.length ?? 0)
        rules.push({selector,rank,style:rule.style})
        limit(rules.length>512)
      }
    }
  }
  rules.sort((a,b)=>a.rank-b.rank)
  const cache=new WeakMap<Element,Partial<Record<Property,string>>>()
  function declarations(el:Element){
    const cached=cache.get(el)
    if(cached) return cached
    const values:Partial<Record<Property,string>>={}
    for(const attr of el.attributes) if(Object.hasOwn(initial,attr.name)) values[attr.name as Property]=attr.value.trim()
    const important=new Set<string>()
    function read(style:CSSStyleDeclaration){
      for(const key of properties){
        const value=style.getPropertyValue(key)
        if(!value) continue
        if(style.getPropertyPriority(key)) important.add(key)
        else if(important.has(key)) continue
        values[key]=value.trim()
      }
    }
    for(const rule of rules) if(el.matches(rule.selector)) read(rule.style)
    if(el.hasAttribute("style")){
      const proxy=document.createElement("span")
      proxy.style.cssText=el.getAttribute("style")!
      read(proxy.style)
    }
    cache.set(el,values)
    return values
  }
  return function resolve(el:Element,parent=defaults){
    // A path with only geometry inherits the same presentation as an
    // attribute-free child. Local effects must still reset at group boundaries.
    if(!rules.length && (!el.hasAttributes() || el.hasAttribute("d") && el.attributes.length<=2) &&
       parent.filter==="none" && parent.mask==="none" && parent["clip-path"]==="none" && parent.alpha===1 && parent.display==="inline" &&
       parent["vector-effect"]==="none" && parent["stop-color"]==="black" && parent["stop-opacity"]==="1"){
      if(el.attributes.length<2) return parent
      const fill=el.getAttribute("fill")?.trim()
      if(fill && !/^(inherit|unset|initial|revert)$/.test(fill)) return {...parent,fill}
    }
    const own=declarations(el)
    const style={...parent}
    for(const key of properties){
      const value=own[key]
      if(value==="inherit" || key==="color" && value?.toLowerCase()==="currentcolor") continue
      if(value==="initial" || value==="revert" || local.has(key) && (!value || value==="unset")) style[key]=initial[key]
      else if(value && value!=="unset") style[key]=value
    }
    const font=style["font-size"]
    if(font!==parent["font-size"] || own["font-size"]){
      const size=font.endsWith("em") ? parseFloat(font)*Number(parent["font-size"]) : length(font,Number(parent["font-size"]))
      style["font-size"]=size>0 && Number.isFinite(size) ? String(size) : parent["font-size"]
    }
    style.alpha=unit(style.opacity)
    return style
  }
}

type Limits=Parameters<ImportAdapter["prepare"]>[1]["limits"]
type Stop=GradientStop
export function svgPaints(xml:XMLDocument,ids:Map<string,Element>,warn:Warn,limits:Limits){
  const resolve=cascade(xml,warn)
  const colors=new Map<string,Color>()
  let context:CanvasRenderingContext2D|null=null
  function color(value:string,style:Style,el:Element){
    const text=value.toLowerCase()==="currentcolor" ? style.color : value
    const existing=colors.get(text)
    if(existing) return existing
    let result:Color
    try {
      const parsed=Color.parse(text)
      result=new Color(...new Color(parsed.r,parsed.g,parsed.b,parsed.a ?? 1).toArray())
    } catch {
      context ??= document.createElement("canvas").getContext("2d")
      if(!context || !CSS.supports("color",text) || /var\(|^inherit$|^unset$/i.test(text)){
        warn("color",el,"approximation")
        return new Color("#000")
      }
      context.fillStyle="#000"
      context.fillStyle=text
      try {result=new Color(context.fillStyle)}
      catch {
        context.clearRect(0,0,1,1)
        context.fillRect(0,0,1,1)
        const [r,g,b,a]=context.getImageData(0,0,1,1).data
        result=new Color(r,g,b,a/255)
      }
    }
    colors.set(text,result)
    return result
  }

  // Read only gradient properties. Iterating NamedNodeMap materializes
  // an Attr wrapper for each id, href and unrelated metadata attribute.
  const coordinates=["gradientUnits","x1","x2","y1","y2","cx","cy","fx","fy","r"]
  const gradientKeys=[...coordinates,"fr","spreadMethod","gradientTransform"]
  const definitions=new Map<Element,{attrs:Record<string,string>,stops:Stop[]}>()
  const palettes=new WeakMap<Element,Stop[]>()
  let totalStops=0
  function definition(el:Element){
    const cached=definitions.get(el)
    if(cached) return cached
    const attrs:Record<string,string>={}
    const seen=new Set<Element>()
    let source:Element|undefined
    let node:Element|undefined=el
    while(node){
      if(seen.has(node)) throw new InvalidSVG("cycle","Circular SVG gradient reference.")
      seen.add(node)
      limit(seen.size>limits.depth)
      for(const key of gradientKeys) if(attrs[key]===undefined){
        const value=node.getAttribute(key)
        if(value!==null) attrs[key]=value
      }
      if(!source && node.childElementCount && Array.from(node.children).some(child=>child.localName==="stop")) source=node
      const href:string|null=node.getAttribute("href") ?? node.getAttributeNS("http://www.w3.org/1999/xlink","href")
      if(!href) break
      node=href.startsWith("#") ? ids.get(href.slice(1)) : undefined
      if(!node || !["linearGradient","radialGradient"].includes(node.localName)){
        warn("gradient reference",el,"missing-reference")
        break
      }
    }
    const stops:Stop[]=source && palettes.get(source) || []
    if(source && !palettes.has(source)){
      palettes.set(source,stops)
      const ancestors:Element[]=[]
      for(let p:Element|null=source;p;p=p.parentElement){limit(ancestors.length>=limits.depth);ancestors.push(p)}
      const parent=ancestors.reverse().reduce((s,p)=>resolve(p,s),defaults)
      let offset=0
      for(const stop of source.children) if(stop.localName==="stop"){
        limit(stops.length>=4096)
        const style=resolve(stop,parent)
        const base=color(style["stop-color"],style,stop)
        offset=Math.max(offset,unit(stop.getAttribute("offset") ?? "0",0))
        stops.push(new GradientStop({id:"stop-"+stops.length,offset,color:base.opacify(base.alpha*unit(style["stop-opacity"]))}))
      }
    }
    const result={attrs,stops}
    definitions.set(el,result)
    return result
  }

  function ramp(value:string){
    const ref=value.match(reference)
    const el=ref && ids.get(ref[1])
    if(!el || !["linearGradient","radialGradient"].includes(el.localName)) return
    const {attrs,stops}=definition(el)
    totalStops+=stops.length
    limit(totalStops>limits.pathCommands)
    if(!stops.length) return
    const last=()=>new SolidPaint(stops.at(-1)!.color)
    if(stops.length===1) return {input:undefined,paint:last}
    if((attrs.spreadMethod ?? "pad")!=="pad") warn("gradient spread",el,"approximation")
    const input:RampInput={linear:el.localName==="linearGradient",attrs}
    if(!input.linear && length(attrs.fr ?? "0",1)) warn("gradient inner radius",el,"approximation")
    if(attrs.gradientTransform!==undefined){
      const proxy=document.createElementNS("http://www.w3.org/2000/svg","g")
      proxy.setAttribute("transform",attrs.gradientTransform)
      const t=proxy.transform.baseVal.consolidate()
      if(t){
        const {a,b,c,d,e,f}=t.matrix
        input.transformMatrix=new DOMMatrix([a,b,c,d,e,f])
      }else warn("gradient transform",el,"approximation")
    }
    function paint(plan:PaintResult["fill"]){
      if(!plan) return
      if(plan.kind==="last") return last()
      if(plan.kind==="linear") return new LinearGradient({start:plan.start,end:plan.end,stops})
      return new RadialGradient({center:plan.center,radius:plan.radius,focal:plan.focal,
        transform:new Matrix(1,0,plan.shear,plan.ratio),stops})
    }
    return {input,paint}
  }

  // Adjacent paths often inherit the same stroke. Share its immutable
  // request within the batch so structured clone visits it just once.
  let previous:PaintInput["line"]
  function line(style:Style){
    if(style.stroke==="none") return
    const fixed=style["vector-effect"]==="non-scaling-stroke"
    if(previous && previous.fixed===fixed && previous.width===style["stroke-width"] &&
      previous.cap===style["stroke-linecap"] && previous.join===style["stroke-linejoin"] &&
      previous.miter===style["stroke-miterlimit"] && previous.dash===style["stroke-dasharray"] &&
      previous.offset===style["stroke-dashoffset"]) return previous
    return previous={fixed,width:style["stroke-width"],cap:style["stroke-linecap"],join:style["stroke-linejoin"],
      miter:style["stroke-miterlimit"],dash:style["stroke-dasharray"],offset:style["stroke-dashoffset"]}
  }
  // The worker shares resolved stroke parameters within a batch. Palka
  // layers are immutable, so adjacent matching strokes need one stack item.
  let previousLine:PaintResult["line"]
  let sharedStroke:EditorStroke|undefined
  const solids=new WeakMap<Color,SolidPaint>()
  function plan(el:Element,style:Style,matrix:DOMMatrix,size:Size){
    const plain=style.stroke==="none" && style.fill===ink && style["fill-opacity"]==="1" && style.alpha===1
    const interior=plain ? undefined : ramp(style.fill)
    const edge=style.stroke==="none" ? undefined : ramp(style.stroke)
    const input:PaintInput|undefined=plain ? undefined : {
      size,fill:interior?.input,stroke:edge?.input,fillAlpha:style["fill-opacity"],strokeAlpha:style["stroke-opacity"],
      line:line(style)
    }
    function paint(value:string,prepared?:Paint){
      if(prepared) return prepared
      const match=value.match(reference)
      if(match){
        warn("paint reference",el,"missing-reference")
        value=match[2] || "none"
      }
      if(/^url\(/i.test(value)){warn("external paint",el);return}
      if(value!=="none"){
        const c=color(value,style,el)
        let solid=solids.get(c)
        if(!solid) solids.set(c,solid=new SolidPaint(c))
        return solid
      }
    }
    function apply(item:VectorObject,computed?:PaintResult){
      item.evenOdd=style["fill-rule"]==="evenodd"
      item.width=undefined
      if(!input){item.fill=true;return}
      const result=computed ?? preparePaint(input,item.paths,matrix)
      const fill=paint(style.fill,interior?.paint(result.fill))
      const stroke=result.line && paint(style.stroke,edge?.paint(result.stroke))
      item.fill=!!fill
      const layers:(Fill|EditorStroke)[]=[]
      const alpha=fill && stroke ? 1 : style.alpha
      if(fill && stroke && style.alpha<1) item.compositeOpacity=style.alpha
      if(fill) layers.push(new Fill({id:"fill",paint:fill,opacity:result.fillAlpha*alpha}))
      if(stroke && result.line){
        if(result.line.approximate) warn("nonuniform stroke scale",el,"approximation")
        const opacity=result.strokeAlpha*alpha
        if(!sharedStroke || previousLine!==result.line || sharedStroke.paint!==stroke || sharedStroke.opacity!==opacity){
          previousLine=result.line
          const {approximate,...line}=result.line
          sharedStroke=new EditorStroke({id:"stroke",paint:stroke,...line,opacity})
        }
        layers.push(sharedStroke)
        item.width=result.line.width
      }
      if(style["paint-order"].startsWith("stroke")) layers.reverse()
      if(!stroke && fill instanceof SolidPaint && fill.color.toHexString()===ink &&
         fill.color.alpha===1 && layers[0].opacity===1) return
      item.appearance=new Appearance(layers)
    }
    return {input,apply}
  }
  return {resolve,plan,color}
}
