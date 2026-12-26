import { Button, NumberInput, Select } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import { axes, spacing, type Layout, type SizeMode } from "./auto_layout"
import type { createEditor } from "./editor"

export function bindLayout(editor:ReturnType<typeof createEditor>,panel:HTMLElement) {
  const section=document.createElement("section")
  section.id="auto-layout"
  const header=document.createElement("div")
  const title=document.createElement("strong")
  title.textContent="Auto layout"
  const add=new Button({label:"Add auto layout",onClick:editor.enableLayout})
  add.element.title="Add auto layout (Shift+A)"
  const remove=new Button({label:"Remove",onClick:()=>editor.changeLayout(null)})
  remove.element.setAttribute("aria-label","Remove auto layout")
  header.append(title,remove.element)
  const sizes=document.createElement("div")
  const sizing=axes.map(axis=>{
    const label=axis==="x"?"Width":"Height"
    const field=new Select<SizeMode>({label:label+" sizing",hideLabel:true,placeholder:"Mixed",
      onChange:mode=>editor.changeSizing(axis,mode)})
    const cell=document.createElement("div")
    cell.append(label,field.root)
    sizes.append(cell)
    return field
  })
  const settings=document.createElement("div")
  const flow=document.createElement("div")
  const direction=new Select<Layout["direction"]>({label:"Direction",hideLabel:true,
    options:[{label:"Horizontal",value:"horizontal"},{label:"Vertical",value:"vertical"}],
    onChange:direction=>editor.changeLayout({direction})})
  const grid=document.createElement("div")
  grid.className="alignment"
  grid.setAttribute("aria-label","Layout alignment")
  const alignments=[0,.5,1] as const
  const buttons=alignments.flatMap((alignY,y)=>alignments.map((alignX,x)=>{
    const label="Align "+["top","middle","bottom"][y]+" "+["left","center","right"][x]
    const button=new Button({label,onClick:()=>editor.changeLayout({alignX,alignY})})
    button.element.title=label
    button.element.setAttribute("aria-label",label)
    button.element.replaceChildren()
    grid.append(button.element)
    return {alignX,alignY,button}
  }))
  const padding=document.createElement("div")
  padding.className="padding"
  const numbers=spacing.map((key,i)=>{
    const label=i===0?"Gap":"Padding "+key
    const input=new NumberInput({label,hideLabel:true,prefix:["Gap","L","R","T","B"][i],unit:"px",
      onCommit:change=>{
        const layout=editor.layoutSelection()?.frame?.layout
        if (!layout) return
        const value=applyNumberChange(layout[key],change) ?? layout[key]
        editor.changeLayout({[key]:Math.max(0,Math.min(1e6,value))})
      }})
    input.root.title=label
    if (i) padding.append(input.root)
    return input
  })
  flow.append(direction.root,numbers[0].root)
  const caption=document.createElement("span")
  caption.textContent="Padding"
  settings.append(flow,grid,caption,padding)
  section.append(add.element,header,sizes,settings)
  panel.append(section)
  let options=""
  return ()=>{
    const state=editor.layoutSelection()
    section.hidden=!state
    if (!state) return
    const layout=state.frame?.layout
    header.hidden=!layout
    settings.hidden=!layout
    add.element.hidden=!!layout
    sizes.hidden=!layout && !state.fill
    const key=String(state.fill)+state.hug
    if (key!==options) {
      options=key
      for (const field of sizing) field.setOptions([
        {label:"Fixed",value:"fixed"},
        ...(state.hug ? [{label:"Hug",value:"hug" as const}] : []),
        ...(state.fill ? [{label:"Fill",value:"fill" as const}] : [])
      ])
    }
    axes.forEach((axis,i)=>sizing[i].sync(state[axis] ?? null))
    if (!layout) return
    direction.sync(layout.direction)
    for (const {button,alignX,alignY} of buttons)
      button.element.setAttribute("aria-pressed",String(layout.alignX===alignX && layout.alignY===alignY))
    spacing.forEach((key,i)=>numbers[i].sync(layout[key]))
  }
}
