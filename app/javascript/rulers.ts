import { Toggle } from "@agasyanc/palka/ui"
import type { Camera } from "@agasyanc/palka/camera"
import type { createEditor } from "./editor"
import type { Guide } from "./grid"

const thickness=18

export function bindRulers(editor:ReturnType<typeof createEditor>,camera:Camera,refresh:()=>void) {
  const panel=document.createElement("div")
  panel.id="rulers"
  panel.hidden=true
  const canvas=document.querySelector("canvas")!
  canvas.after(panel)
  const nav=document.querySelector("nav")!
  function toggle(label:string,id:string,path:string,initial:boolean) {
    const control=new Toggle({label,pressed:initial,onChange:()=>visibility()})
    const button=control.element
    button.id=id
    button.title=label
    button.setAttribute("aria-label",label)
    const icon=document.createElementNS("http://www.w3.org/2000/svg","svg")
    icon.setAttribute("viewBox","0 0 24 24")
    const lines=document.createElementNS(icon.namespaceURI,"path")
    lines.setAttribute("d",path)
    icon.append(lines)
    button.replaceChildren(icon)
    nav.append(button)
    return control
  }
  const rulers=toggle("Rulers and guides (Shift+U)","rulers-toggle","M3 4H21V20H3ZM3 10H21M9 10V20M7 4V7M12 4V7M17 4V7M3 15H6",false)
  const grids=toggle("Layout grids (Shift+G)","grids-toggle","M3 3H21V21H3ZM9 3V21M15 3V21M3 9H21M3 15H21",true)
  function visibility() {
    panel.hidden=!rulers.pressed
    document.body.classList.toggle("with-rulers",rulers.pressed)
    editor.guideVisibility(rulers.pressed,grids.pressed)
  }
  function strip(axis:Guide["axis"]) {
    const node=document.createElement("div")
    node.className="ruler "+axis
    node.title=axis==="x"?"Drag down for a horizontal guide":"Drag right for a vertical guide"
    panel.append(node)
    return node
  }
  const strips={x:strip("x"),y:strip("y")}
  const marks=document.createElement("div")
  panel.append(marks)
  let draft:(Guide & {page:string,session:object,pointer:number})|undefined
  let lastView="",lastMarkers=""
  function cancel() {
    if (!draft) return
    if (panel.hasPointerCapture(draft.pointer)) panel.releasePointerCapture(draft.pointer)
    draft=undefined
    refresh()
  }
  function update(e:PointerEvent) {
    if (draft?.pointer!==e.pointerId) return
    const n=camera.toWorld(e.clientX,e.clientY)[draft.axis]
    draft.position=e.altKey?Math.round(n*100)/100:Math.round(n)
    refresh()
  }
  panel.onpointerdown=e=>{
    if (e.button!==0 || draft || !(e.target instanceof HTMLElement)) return
    const id=e.target.dataset.id
    const existing=editor.pageGuides().find(g=>g.id===id)
    const axis=existing?.axis ?? (e.target===strips.x?"y":"x")
    e.preventDefault()
    panel.setPointerCapture(e.pointerId)
    draft={id:id ?? "",axis,position:0,page:editor.pageId(),session:editor.fileSession(),pointer:e.pointerId}
    update(e)
  }
  panel.onpointermove=update
  panel.onpointerup=e=>{
    if (!draft || draft.pointer!==e.pointerId) return
    update(e)
    const {id,axis,position,page,session}=draft
    cancel()
    if (page!==editor.pageId() || session!==editor.fileSession()) return
    const coord=axis==="x"?e.clientX:e.clientY
    if (coord<=thickness || coord>=(axis==="x"?innerWidth:innerHeight)) {
      if (id) editor.changeGuide(axis,null,id)
    } else editor.changeGuide(axis,position,id || undefined)
  }
  panel.onlostpointercapture=panel.onpointercancel=cancel
  window.addEventListener("blur",cancel)
  window.addEventListener("keydown",e=>{
    if (e.code==="Escape" && draft) {e.preventDefault();cancel();return}
    if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented ||
      document.querySelector("dialog[open]") || e.target instanceof HTMLElement &&
        (e.target.isContentEditable || e.target.closest("input,textarea,select"))) return
    if (e.code==="KeyU") rulers.element.click()
    else if (e.code==="KeyG") grids.element.click()
    else return
    e.preventDefault()
  },true)

  function ticks(axis:Guide["axis"],size:number) {
    const unit=10**Math.floor(Math.log10(68/camera.zoom))
    const step=[1,2,5,10].find(n=>n*unit*camera.zoom>=68)!*unit
    const pan=camera.pan[axis]
    const strip=strips[axis]
    const nodes=document.createDocumentFragment()
    const spacing=step*camera.zoom/10
    const first=Math.ceil((thickness-pan)/spacing)
    for (let n=0;n<Math.ceil(size/spacing);n++) {
      const i=first+n
      const tick=document.createElement("i")
      tick.style[axis==="x"?"left":"top"]=Math.round(i*spacing+pan)+"px"
      if (i%10===0) tick.textContent=String(Number((i*step/10).toFixed(3)))
      nodes.append(tick)
    }
    strip.replaceChildren(nodes)
  }
  return ()=>{
    if (panel.hidden) {cancel();return}
    const height=canvas.clientHeight
    const view=[innerWidth,height,camera.zoom,camera.pan.x,camera.pan.y].join(",")
    if (view!==lastView) {
      ticks("x",innerWidth)
      panel.style.height=height+"px"
      ticks("y",height)
      lastView=view
    }
    const guides=editor.pageGuides().filter(g=>g.id!==draft?.id)
    if (draft) guides.push(draft)
    const key=view+JSON.stringify(guides.map(g=>[g.axis,g.position,g.id,g===draft]))
    if (key===lastMarkers) return
    lastMarkers=key
    const nodes=document.createDocumentFragment()
    for (const g of guides) {
      const x=g.axis==="x",p=camera.pan[g.axis]+g.position*camera.zoom
      if (p<thickness || p>(x?innerWidth:height)) continue
      const line=document.createElement("div")
      line.className="page-guide "+g.axis+(g===draft?" draft":"")
      line.style[x?"left":"top"]=p+"px"
      const handle=document.createElement("span")
      handle.dataset.id=g.id
      handle.title=g.axis.toUpperCase()+" "+g.position+" · Drag back to the ruler to remove"
      line.append(handle)
      if (g===draft) {
        const label=document.createElement("b")
        label.textContent=String(g.position)
        line.append(label)
      }
      nodes.append(line)
    }
    marks.replaceChildren(nodes)
  }
}
