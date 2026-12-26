import { Curve } from "@agasyanc/palka/animation"
import { Button, NumberInput, Toggle } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import { blendDefaults, type Distribution } from "./vector_effects"
import type { createEditor } from "./editor"

type Handles=readonly [number,number,number,number]
const linear:Handles=[1/3,1/3,2/3,2/3]
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const patch=([easeX1,easeY1,easeX2,easeY2]:Handles)=>({easeX1,easeY1,easeX2,easeY2})

export function blendControls(editor:ReturnType<typeof createEditor>) {
  const modes=document.createElement("div"),graph=document.createElement("div")
  modes.className="blend-modes"
  graph.className="blend-curve"
  const buttons=["Steps","Distance"].map((label,i)=>{
    const button=new Button({label,onClick:()=>editor.distributeBlend({byDistance:!!i})})
    modes.append(button.element)
    return button.element
  })
  const reverse=new Toggle({label:"Reverse spine",controlled:true,onChange:reverseSpine=>editor.distributeBlend({reverseSpine})})
  reverse.element.title="Start at the opposite end without editing the guide"
  const offset=new NumberInput({label:"Rotation offset",prefix:"Offset",hideLabel:true,scrub:true,unit:"°",onCommit:change=>{
    const current=editor.effectSelection()?.effect
    if (!current?.alignToPath) return
    const next=applyNumberChange(current.rotationOffset ?? 0,change)
    if (next!==null) editor.distributeBlend({rotationOffset:next})
  }})
  offset.root.title="Rotation relative to the tangent (−360° to 360°)"
  const spacing=new NumberInput({label:"Distance",prefix:"Gap",hideLabel:true,scrub:true,unit:"px",onCommit:change=>{
    const current=editor.effectSelection()?.effect
    if (!current?.byDistance) return
    const next=applyNumberChange(current.spacing ?? blendDefaults.spacing,change)
    if (next!==null) editor.distributeBlend({spacing:next})
  }})
  spacing.root.title="Target center spacing before easing · 1–128 intermediate shapes"
  graph.innerHTML=`<small>Easing</small>
    <svg viewBox="0 0 200 112" aria-label="Blend distribution">
      <path d="M10 10H190V90H10Z M10 50H190 M100 10V90 M10 90L190 10" stroke="#e1dce4"/>
      <path class="arms" stroke="#9c8b99"/>
      <path class="curve" stroke="#db0075" stroke-width="2"/>
      <g fill="#746e79"></g>
      <circle r="5" tabindex="0" aria-label="Start handle"/>
      <circle r="5" tabindex="0" aria-label="End handle"/>
    </svg>`
  const svg=graph.querySelector("svg")!
  const arms=svg.querySelector(".arms")!,line=svg.querySelector(".curve")!
  const handles=svg.querySelectorAll("circle")
  const dots=Array.from({length:11},()=>{
    const dot=document.createElementNS("http://www.w3.org/2000/svg","circle")
    dot.setAttribute("r","2")
    dot.setAttribute("cy","103")
    svg.querySelector("g")!.append(dot)
    return dot
  })
  const presets:Record<string,Handles>={Linear:linear,In:Curve.easeIn.controls!,Out:Curve.easeOut.controls!,"In-out":Curve.easeInOut.controls!}
  const choices=Object.entries(presets).map(([label,values])=>{
    const button=new Button({label,onClick:()=>editor.distributeBlend(patch(values))})
    graph.append(button.element)
    return {element:button.element,values}
  })
  let current:Handles=linear
  function draw(values:Handles) {
    const [a,b,c,d]=values
    const x=10+180*a,y=90-80*b,u=10+180*c,v=90-80*d
    arms.setAttribute("d",`M10 90L${x} ${y}M190 10L${u} ${v}`)
    line.setAttribute("d",`M10 90C${x} ${y} ${u} ${v} 190 10`)
    handles.forEach((h,i)=>{
      h.setAttribute("cx",String(i ? u : x))
      h.setAttribute("cy",String(i ? v : y))
    })
    const curve=Curve.bezier(...values)
    dots.forEach((dot,i)=>dot.setAttribute("cx",String(10+180*curve.evaluate(i/10))))
    for (const choice of choices)
      choice.element.setAttribute("aria-pressed",String(choice.values.every((n,i)=>n===values[i])))
  }
  handles.forEach((handle,i)=>{
    function moved(x:number,y:number):Handles {
      const [a,b,c,d]=current
      return i ? [a,b,clamp(x),clamp(y)] : [clamp(x),clamp(y),c,d]
    }
    let pointer:number|undefined
    let start:DOMPoint
    function position(event:PointerEvent) {
      const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
      return moved(current[i*2]+(p.x-start.x)/180,current[i*2+1]+(start.y-p.y)/80)
    }
    handle.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0) return
      e.stopPropagation()
      pointer=e.pointerId
      start=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
      handle.focus({preventScroll:true})
      handle.setPointerCapture(e.pointerId)
    }
    handle.onpointermove=e=>{if (handle.hasPointerCapture(e.pointerId)) draw(position(e))}
    handle.onpointerup=e=>{
      if (!handle.hasPointerCapture(e.pointerId)) return
      const next=position(e)
      handle.releasePointerCapture(e.pointerId)
      editor.distributeBlend(patch(next))
    }
    handle.onlostpointercapture=()=>{pointer=undefined;draw(current)}
    handle.onkeydown=e=>{
      if (e.key==="Escape" && pointer!==undefined) {
        e.stopPropagation()
        handle.releasePointerCapture(pointer)
        draw(current)
        return
      }
      const dx=Number(e.key==="ArrowRight")-Number(e.key==="ArrowLeft")
      const dy=Number(e.key==="ArrowUp")-Number(e.key==="ArrowDown")
      if (!dx && !dy) return
      e.preventDefault()
      e.stopPropagation()
      const step=e.shiftKey ? .1 : .01
      editor.distributeBlend(patch(moved(current[i*2]+dx*step,current[i*2+1]+dy*step)))
    }
  })
  function sync(effect:Distribution & {alignToPath?:boolean},steps:NumberInput) {
    const {byDistance,spacing:gap,easeX1,easeY1,easeX2,easeY2}={...blendDefaults,...effect}
    buttons.forEach((button,i)=>button.setAttribute("aria-pressed",String(!!i===byDistance)))
    spacing.root.hidden=!byDistance
    steps.root.hidden=byDistance
    spacing.sync(gap)
    reverse.pressed=!!effect.reverseSpine
    offset.root.hidden=!effect.alignToPath
    offset.sync(effect.rotationOffset ?? 0)
    current=[easeX1,easeY1,easeX2,easeY2]
    draw(current)
  }
  return {modes,graph,reverse:reverse.element,offset:offset.root,spacing:spacing.root,sync}
}
