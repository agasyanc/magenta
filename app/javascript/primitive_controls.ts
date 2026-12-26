import { Button, NumberInput } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import { parameters, type Parameter } from "./primitives"
import type { createEditor } from "./editor"
import type { VectorObject } from "./document"

type Field=Parameter|"length"|"angle"
const labels:Record<Field,string>={
  start:"Start",sweep:"Sweep",inner:"Inner",sides:"Sides",head:"Head",shaft:"Shaft",length:"Length",angle:"Angle"
}
function value(shape:VectorObject,field:Field) {
  if (field!=="length" && field!=="angle") return shape.primitive![field]!
  const [a,b]=shape.paths[0].nodes
  const d=b.p.subtract(a.p)
  return field==="length" ? d.length() : Math.atan2(d.y,d.x)*180/Math.PI
}

export function bindPrimitives(editor:ReturnType<typeof createEditor>,panel:HTMLElement) {
  const section=document.createElement("section")
  section.id="primitive-controls"
  const header=document.createElement("div")
  const title=document.createElement("strong")
  const expand=new Button({label:"Convert to path",onClick:()=>editor.expandPrimitive()})
  expand.element.title="Convert to editable points (Ctrl/⌘ Shift O)"
  header.append(title,expand.element)
  const fields=document.createElement("div")
  section.append(header,fields)
  panel.append(section)
  let kind=""
  const inputs=new Map<Field,NumberInput>()
  return ()=>{
    const current=editor.primitiveSelection()
    section.hidden=!current || !!current.key && current.kind==="rectangle"
    if (!current || section.hidden) return
    const {shape}=current
    expand.element.hidden=!!current.key
    if (kind!==current.kind) {
      kind=current.kind
      title.textContent=kind[0].toUpperCase()+kind.slice(1)
      inputs.forEach(input=>input.destroy())
      inputs.clear()
      fields.replaceChildren()
      const keys:Field[]=kind==="line" ? ["length","angle"] : shape.primitive ? parameters(shape.primitive) : []
      for (const key of keys) {
        const label=key==="sides" && kind==="star" ? "Points" : labels[key]
        const unit=key==="length" ? "px" : key==="sides" ? "" : ["start","sweep","angle"].includes(key) ? "°" : "%"
        const input=new NumberInput({label,hideLabel:true,prefix:label,scrub:true,unit,onCommit:change=>{
          const selection=editor.primitiveSelection()
          if (!selection || selection.kind!==kind) return
          const next=applyNumberChange(value(selection.shape,key),change)
          if (next!==null) editor.changePrimitive(key,next)
        }})
        inputs.set(key,input)
        fields.append(input.root)
      }
    }
    inputs.forEach((input,key)=>input.sync(Math.round(value(shape,key)*1000)/1000))
  }
}
