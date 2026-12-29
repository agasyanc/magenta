import { bindVectorEffects } from "./vector_effect_controls"
import { bindPrimitives } from "./primitive_controls"
import { bindCorners } from "./corner_controls"
import { operations } from "./path_operations"
import { bindGridControls } from "./grid_controls"
import { bindStyles } from "./style_controls"
import { bindLayout } from "./layout_controls"
import { bindVariants } from "./variant_controls"
import { bindOverrides } from "./override_controls"
import { modes, type Constraint } from "./constraints"
import { Select, Button, NumberInput, Toggle } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import type { createEditor } from "./editor"
import type { Alignment, Axis, Field } from "./properties"

function icon(button:HTMLElement,label:string,d:string,vertical=false) {
  button.title=label
  button.setAttribute("aria-label",label)
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg")
  svg.setAttribute("viewBox","0 0 24 24")
  svg.setAttribute("aria-hidden","true")
  const path=document.createElementNS(svg.namespaceURI,"path")
  path.setAttribute("d",d)
  if (vertical) path.setAttribute("transform","rotate(90 12 12)")
  svg.append(path)
  button.replaceChildren(svg)
}

export function bindInspector(editor:ReturnType<typeof createEditor>,libraries:()=>void) {
  const panel=document.createElement("aside")
  panel.id="inspector"
  panel.hidden=true
  panel.setAttribute("aria-label","Properties")
  const toggle=new Toggle({label:"Properties",onChange:show})
  toggle.element.id="inspector-toggle"
  toggle.element.setAttribute("aria-controls",panel.id)
  icon(toggle.element,"Properties","M3 6H8M12 6H21M3 12H14M18 12H21M3 18H6M10 18H21M8 4H12V8H8ZM14 10H18V14H14ZM6 16H10V20H6Z")
  document.querySelector("#layers-toggle")!.after(toggle.element)
  const title=document.createElement("strong")
  const close=new Button({label:"Close properties",onClick:()=>show(false)})
  icon(close.element,"Close properties","M6 6L18 18M6 18L18 6")
  const header=document.createElement("div")
  header.append(title,close.element)
  const grid=document.createElement("div")
  grid.className="property-fields"
  const linked=new Toggle({label:"Keep proportions"})
  const actions=document.createElement("div")
  const buttons:Button[]=[]
  function action(axis:Axis,mode:Alignment,label:string,d:string) {
    const button=new Button({label,onClick:()=>editor.alignSelection(axis,mode)})
    icon(button.element,label,d,axis==="y")
    buttons.push(button)
    actions.append(button.element)
  }
  for (const axis of ["x","y"] as const) {
    action(axis,0,axis==="x"?"Align left":"Align top","M3 3V21M6 5H20V9H6ZM6 15H15V19H6Z")
    action(axis,0.5,axis==="x"?"Align horizontal centers":"Align vertical centers","M12 2V5M12 9V15M12 19V22M3 5H21V9H3ZM7 15H17V19H7Z")
    action(axis,1,axis==="x"?"Align right":"Align bottom","M21 3V21M4 5H18V9H4ZM9 15H18V19H9Z")
  }
  for (const axis of ["x","y"] as const)
    action(axis,"distribute",axis==="x"?"Distribute horizontally":"Distribute vertically","M2 3V21M22 3V21M7 7H10V17H7ZM14 5H17V19H14Z")
  const combine=document.createElement("section")
  combine.id="path-operations"
  combine.setAttribute("aria-label","Boolean operations")
  const regions=[
    "M3 3H15V9H21V21H9V15H3Z",
    "M3 3H15V9H9V15H3Z",
    "M9 9H15V15H9Z",
    "M3 3H15V9H9V15H3Z M15 9H21V21H9V15H15Z"
  ]
  operations.forEach((op,i)=>{
    const button=new Button({label:op,onClick:event=>editor.pathOperation(op,event.shiftKey)})
    const el=button.element
    icon(el,op,"M3 3H15V15H3Z M9 9H21V21H9Z")
    const svg=el.querySelector("svg")!
    const area=document.createElementNS(svg.namespaceURI,"path")
    area.setAttribute("d",regions[i])
    svg.append(area)
    el.append(op)
    el.title=["Combine all selected areas","Cut upper layers out of the bottom layer",
      "Keep the area shared by every layer","Keep areas covered an odd number of times"][i]
    combine.append(el)
  })
  const booleanActions=document.createElement("div")
  booleanActions.id="boolean-actions"
  for (const [action,label] of [["edit","Edit shapes"],["release","Release"],["flatten","Flatten"]] as const) {
    const button=new Button({label,onClick:()=>editor.booleanAction(action)})
    if (action==="flatten") button.element.title="Replace sources with one path (Ctrl/⌘ Shift O)"
    booleanActions.append(button.element)
  }
  const masks=document.createElement("div")
  masks.id="mask-actions"
  function maskButton(action:Parameters<typeof editor.maskAction>[0],label:string) {
    const button=new Button({label,onClick:()=>editor.maskAction(action)})
    masks.append(button.element)
    return button.element
  }
  const createMask=maskButton("create","Use as mask")
  createMask.title="Mask with the top layer (Ctrl/⌘ Alt M)"
  const editMask=maskButton("edit","Edit mask")
  const invertMask=maskButton("invert","Invert")
  const releaseMask=maskButton("release","Release")
  const points=document.createElement("div")
  points.id="point-actions"
  const join=new Button({label:"Join ends",onClick:()=>editor.pointAction("joinEnds")}).element
  const merge=new Button({label:"Merge points",onClick:()=>editor.pointAction("weld")}).element
  join.title="Connect open endpoints (Ctrl/⌘ J)"
  merge.title="Keep the first selected anchor (Ctrl/⌘ Shift J)"
  points.append(join,merge)
  panel.append(header,grid,actions,combine,booleanActions,masks,points)
  const primitiveControls=bindPrimitives(editor,panel)
  const vectorEffects=bindVectorEffects(editor,panel)
  const cornerControls=bindCorners(editor,panel)
  const styles=bindStyles(editor,panel,libraries)
  const layout=bindLayout(editor,panel)
  const constraints=bindConstraints(editor,panel)
  const variants=bindVariants(editor,panel)
  const overrides=bindOverrides(editor,panel)
  const gridControls=bindGridControls(editor,panel)
  const dock=document.createElement("div")
  dock.id="property-dock"
  dock.append(panel,document.querySelector("#frame-panel")!,document.querySelector("#appearance")!)
  document.body.append(dock)
  const inputs=new Map<Field,NumberInput>()
  function add(key:Field,label:string,prefix:string,unit:string) {
    const input=new NumberInput({label,hideLabel:true,prefix,unit,onCommit:change=>{
      const state=editor.selectionProperties()
      if (!state) return
      const value=applyNumberChange(state.values[key],change)
      if (value!=null) editor.changeProperty(key,value,linked.pressed)
      sync()
    }})
    input.root.title=label
    inputs.set(key,input)
    grid.append(input.root)
  }
  let mode=""
  function show(open:boolean) {
    toggle.pressed=open
    panel.hidden=!open
    if (open) sync()
  }
  function sync() {
    if (panel.hidden) return
    primitiveControls()
    cornerControls()
    vectorEffects()
    styles()
    layout()
    constraints()
    variants()
    overrides()
    gridControls()
    const state=editor.selectionProperties()
    const pair=editor.pointActions()
    points.hidden=!pair
    join.hidden=!pair?.ends
    const mask=editor.selectedMask()
    masks.hidden=!mask && (!state || state.animated || state.count<2)
    createMask.hidden=!!mask
    editMask.hidden=invertMask.hidden=releaseMask.hidden=!mask
    invertMask.setAttribute("aria-pressed",String(!!mask?.maskInverted))
    grid.hidden=!state
    actions.hidden=!state || state.count<2
    const boolean=editor.selectedBoolean()
    booleanActions.hidden=!boolean
    combine.hidden=!boolean && (!state || state.count<2 || !editor.pathOperands())
    Array.from(combine.children).forEach((el,i)=>el.setAttribute("aria-pressed",String(boolean?.operation===operations[i])))
    if (!state) { title.textContent="Select an object"; return }
    const {animated,relative,values,count}=state
    title.textContent=animated ? "Animate · Transform" : count>1 ? "Transform · "+count : "Transform"
    const next=animated ? "animate" : relative ? "relative" : "absolute"
    if (mode!==next) {
      mode=next
      inputs.forEach(input=>input.destroy())
      grid.replaceChildren()
      add("x",animated?"Offset X":"X",animated?"ΔX":"X","px")
      add("y",animated?"Offset Y":"Y",animated?"ΔY":"Y","px")
      add("width",animated?"Scale X":"Width",animated?"SX":"W",animated?"%":"px")
      add("height",animated?"Scale Y":"Height",animated?"SY":"H",animated?"%":"px")
      add("rotation",relative?"Rotate by":"Rotation",relative?"By":"↻","°")
      grid.append(linked.element)
    }
    for (const [key,input] of inputs) {
      input.disabled=!animated && (key==="width" || key==="height") && !values[key]
      input.sync(values[key])
    }
    for (const button of buttons.slice(-2)) button.disabled=count<3
  }
  return {sync,open:()=>show(true)}
}

function bindConstraints(editor:ReturnType<typeof createEditor>,panel:HTMLElement) {
  const section=document.createElement("section")
  section.id="constraints"
  const title=document.createElement("strong")
  title.textContent="Constraints"
  const diagram=document.createElement("div")
  const fields=document.createElement("div")
  section.append(title,diagram,fields)
  panel.append(section)
  function axis(key:Axis,label:string,start:string,end:string) {
    const labels=[start,end,"Center",start+" & "+end.toLowerCase(),"Scale"]
    const select=new Select<Constraint>({label,hideLabel:true,placeholder:"Mixed",
      options:modes.map((value,i)=>({value,label:labels[i]})),
      onChange:mode=>editor.changeConstraint(key,mode)})
    select.root.title=label
    fields.append(select.root)
    const buttons=(["start","center","end"] as const).map(mode=>{
      const name=mode==="center" ? "Center "+(key==="x"?"horizontally":"vertically") : "Pin "+(mode==="start"?start:end).toLowerCase()
      const button=new Button({label:name,onClick:()=>{
        const current=select.value
        const opposite=mode==="start"?"end":"start"
        editor.changeConstraint(key,mode==="center" ? mode : current===opposite ? "stretch" :
          current==="stretch" ? opposite : mode)
      }})
      const el=button.element
      el.title=name
      el.setAttribute("aria-label",name)
      el.className+=" "+key+" "+mode
      el.replaceChildren()
      diagram.append(el)
      return {el,mode}
    })
    return (value?:Constraint)=>{
      select.sync(value ?? null)
      for (const {el,mode} of buttons)
        el.setAttribute("aria-pressed",String(value===mode || value==="stretch" && mode!=="center"))
    }
  }
  const horizontal=axis("x","Horizontal constraint","Left","Right")
  const vertical=axis("y","Vertical constraint","Top","Bottom")
  return ()=>{
    const selection=editor.constraintSelection()
    section.hidden=!selection
    if (selection) { horizontal(selection.x); vertical(selection.y) }
  }
}
