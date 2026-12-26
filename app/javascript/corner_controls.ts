import { Button, NumberInput, Toggle } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import type { createEditor } from "./editor"
import type { CornerField } from "./corners"
import type { Anchor } from "./geometry"

export function bindCorners(editor:ReturnType<typeof createEditor>,panel:HTMLElement) {
  const section=document.createElement("section")
  section.id="corner-controls"
  const header=document.createElement("div")
  const title=document.createElement("strong")
  title.textContent="Corners"
  const independent=new Toggle({label:"Independent",onChange:()=>sync()})
  const reset=new Button({label:"Reset",onClick:()=>editor.resetCorners()})
  reset.element.title="Reset selected corners"
  header.append(title,independent.element,reset.element)
  const fields=document.createElement("div")
  const footer=document.createElement("div")
  const range=document.createElement("span")
  let page=0
  const size=6
  const prev=new Button({label:"Previous",onClick:()=>{page--;sync()}})
  const next=new Button({label:"Next",onClick:()=>{page++;sync()}})
  footer.append(prev.element,range,next.element)
  section.append(header,fields,footer)
  panel.append(section)

  function field(key:CornerField,index:number) {
    const radius=key==="radius"
    const factor=radius ? 1 : 100
    const label=(index<0 ? "Corner" : "Corner "+(index+1))+(radius ? " radius" : " smoothing")
    const input=new NumberInput({label,hideLabel:true,unit:radius ? "px" : "%",
      prefix:radius ? index<0 ? "R" : "R"+(index+1) : "Smooth",scrub:true,
      onCommit:change=>{
        editor.changeCorner(key,index,value=>{
          const result=applyNumberChange(value*factor,change)
          return result===null ? null : result/factor
        })
        sync()
      }})
    input.root.title=label
    if (index>=0) {
      input.root.onpointerenter=()=>editor.highlightCorner(index)
      input.root.onpointerleave=()=>editor.highlightCorner(-1)
      input.root.addEventListener("focusin",()=>editor.highlightCorner(index))
      input.root.addEventListener("focusout",()=>editor.highlightCorner(-1))
    }
    fields.append(input.root)
    return {input,index,key,factor}
  }
  let inputs:ReturnType<typeof field>[]=[]
  let signature=""
  function sync() {
    const nodes=editor.cornerSelection()
    section.hidden=!nodes.length
    if (!nodes.length) return
    independent.element.hidden=nodes.length<2
    const split=nodes.length>1 && independent.pressed
    page=Math.max(0,Math.min(page,Math.ceil(nodes.length/size)-1))
    const offset=page*size
    const end=Math.min(offset+size,nodes.length)
    footer.hidden=!split || nodes.length<=size
    prev.element.disabled=page===0
    next.element.disabled=end===nodes.length
    range.textContent=(offset+1)+"–"+end+" / "+nodes.length
    const mode=split ? offset+"-"+end : "all"
    if (signature!==mode) {
      editor.highlightCorner(-1)
      signature=mode
      inputs.forEach(({input})=>input.destroy())
      fields.replaceChildren()
      inputs=[]
      for (let i=split ? offset : -1;i<(split ? end : 0);i++) inputs.push(field("radius",i),field("smoothing",i))
    }
    for (const {input,index,key,factor} of inputs) {
      const read=(n:Anchor)=>Math.round((n[key] ?? 0)*factor*1000)/1000
      const value=read(nodes[index<0 ? 0 : index])
      input.sync(index<0 && nodes.some(n=>read(n)!==value) ? "mixed" : value)
    }
  }
  return sync
}
