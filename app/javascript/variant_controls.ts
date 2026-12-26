import { Button, Input, Select } from "@agasyanc/palka/ui"
import type { createEditor } from "./editor"
import { variantOptions, type VariantEdit } from "./variants"

export function bindVariants(editor:ReturnType<typeof createEditor>,panel:HTMLElement) {
  const section=document.createElement("section")
  section.id="variants"
  section.setAttribute("aria-label","Variants")
  panel.append(section)
  let signature=""
  const controls:{destroy():void}[]=[]
  function button(label:string,action:VariantEdit,index=0) {
    const button=new Button({label,onClick:()=>editor.variantAction(action,"",index)})
    controls.push(button)
    return button.element
  }
  function input(label:string,value:string,action:VariantEdit,index=0) {
    const field=new Input({label,value,hideLabel:true,onCommit:text=>{
      if (text.trim()!==value) { signature=""; editor.variantAction(action,text,index) }
      else field.sync(value)
    }})
    field.element.maxLength=120
    field.root.title=label
    controls.push(field)
    return field.root
  }
  function row(...children:(string|HTMLElement)[]) {
    const node=document.createElement("div")
    node.append(...children)
    section.append(node)
    return node
  }
  function select(label:string,value:string,options:{label:string,value:string}[],onChange:(id:string)=>void) {
    const field=new Select({label,hideLabel:true,value,options,onChange})
    controls.push(field)
    const caption=document.createElement("span")
    caption.textContent=caption.title=label
    row(caption,field.root)
  }
  let revision=-1,selection=""
  return ()=>{
    const ids=JSON.stringify([document.body.classList.contains("animating"),editor.layerSelection()])
    if (revision===editor.animation.revision() && selection===ids) return
    revision=editor.animation.revision()
    selection=ids
    const state=editor.variantSelection()
    section.hidden=!state
    const key=state ? JSON.stringify([ids,state.group.id,state.choices.map(g=>[g.id,g.variant])]) : ""
    if (key===signature) return
    signature=key
    controls.splice(0).forEach(c=>c.destroy())
    section.replaceChildren()
    if (!state) return
    const {group,originals,instance,choices}=state
    const variant=group.variant
    const header=document.createElement("strong")
    header.textContent=instance && variant ? variant.name : "Variants"
    row(header)
    if (originals.length>1) {
      row(button("Combine as variants","combine"))
    } else if (!variant) {
      const preset=button("Button states","states")
      preset.title="Create Default, Hover, Pressed and Disabled originals"
      row(button("Add variant","add"),preset)
    } else if (instance) {
      variant.properties.forEach((p,index)=>select(p.name,group.id,variantOptions(variant,choices,index),
        id=>editor.componentAction("swap",id)))
    } else {
      row("Set",input("Variant set name",variant.name,"name"))
      select("Original",group.id,choices.map(g=>({value:g.id,label:g.variant!.properties.map(p=>p.value).join(" / ")})),editor.goToComponent)
      const label=document.createElement("small")
      label.textContent="Property"
      const headings=row(label,"Value")
      headings.className="axis-head"
      variant.properties.forEach((p,i)=>{
        const remove=button("×","removeProperty",i)
        remove.title="Remove "+p.name
        remove.setAttribute("aria-label",remove.title)
        remove.disabled=variant.properties.length===1
        row(input("Property "+(i+1),p.name,"property",i),input(p.name+" value",p.value,"value",i),remove).className="axis"
      })
      row(button("Add property","addProperty"),button("Add variant","add"))
      row(button("Remove from set","leave"))
    }
  }
}
