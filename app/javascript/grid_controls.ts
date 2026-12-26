import { Button, ColorInput, NumberInput, Select } from "@agasyanc/palka/ui"
import { Color, applyColorChange } from "@agasyanc/palka/color"
import { applyNumberChange } from "@agasyanc/palka/number"
import type { createEditor } from "./editor"
import type { Grid } from "./grid"

export function bindGridControls(editor:ReturnType<typeof createEditor>,panel:HTMLElement) {
  const section=document.createElement("section")
  section.id="layout-grids"
  const guides=document.createElement("details")
  guides.id="page-guides"
  const summary=document.createElement("summary")
  const list=document.createElement("div")
  guides.append(summary,list)
  panel.append(section,guides)
  let last="",revision=-1,selection=""
  const controls:{destroy():void}[]=[]
  function keep<T extends {destroy():void}>(control:T) {controls.push(control);return control}
  function row(parent:HTMLElement,...nodes:(string|HTMLElement)[]) {
    const row=document.createElement("div")
    row.append(...nodes)
    parent.append(row)
  }
  function button(label:string,click:()=>void,title=label) {
    const el=keep(new Button({label,onClick:click})).element
    el.title=title
    el.setAttribute("aria-label",title)
    return el
  }
  function number(label:string,n:number,prefix:string,apply:(v:number)=>void) {
    const field=keep(new NumberInput({label,hideLabel:true,value:n,prefix,onCommit:change=>{
      const value=applyNumberChange(n,change)
      if (value!=null && value!==n) apply(value)
    }}))
    field.root.title=label
    return field.root
  }
  return ()=>{
    const id=editor.gridFrame()?.id ?? ""
    if (revision===editor.animation.revision() && selection===id) return
    revision=editor.animation.revision()
    selection=id
    const frame=editor.gridFrame()
    const lines=editor.pageGuides()
    const signature=JSON.stringify([id,frame?.width,frame?.height,frame?.grids,editor.pageId(),lines])
    if (last===signature) return
    last=signature
    controls.splice(0).forEach(c=>c.destroy())
    section.replaceChildren()
    list.replaceChildren()
    summary.textContent="Page guides · "+lines.length
    for (const {axis,position,id} of lines) {
      row(list,number("Guide "+axis+" "+position,position,axis.toUpperCase(),v=>editor.changeGuide(axis,v,id)),
        button("×",()=>editor.changeGuide(axis,null,id),"Remove guide "+axis+" "+position))
    }
    function add(axis:"x"|"y") {
      let n=0
      while (lines.some(g=>g.axis===axis && g.position===n)) n+=10
      editor.changeGuide(axis,n)
      const toggle=document.getElementById("rulers-toggle")
      if (toggle?.getAttribute("aria-pressed")!=="true") toggle?.click()
    }
    row(list,button("+ Vertical",()=>add("x")),button("+ Horizontal",()=>add("y")))
    section.hidden=!frame
    if (!frame) return
    const title=document.createElement("strong")
    title.textContent="Layout grids"
    row(section,title,button("+",()=>editor.changeGrid({}),"Add layout grid"))
    for (const grid of frame.grids ?? []) {
      const change=(patch:Partial<Grid>)=>editor.changeGrid(patch,grid.id)
      const kind=keep(new Select<Grid["kind"]>({label:"Grid type",hideLabel:true,value:grid.kind,
        options:[{label:"Columns",value:"columns"},{label:"Rows",value:"rows"},{label:"Square",value:"square"}],
        onChange:kind=>change({kind})}))
      row(section,kind.root,button(grid.visible?"Hide":"Show",()=>change({visible:!grid.visible})),
        button("×",()=>editor.changeGrid(null,grid.id),"Remove grid"))
      const field=(key:"size"|"margin"|"gutter"|"count",label:string,min=0)=>number(label,grid[key],label,v=>
        change({[key]:Math.max(min,key==="count"?Math.min(256,Math.round(v)):Math.min(1e6,v))}))
      if (grid.kind==="square") row(section,field("size","Size",1))
      else {
        row(section,field("count","Count",1),field("gutter","Gap"))
        row(section,field("margin","Margin"))
        const length=grid.kind==="columns"?frame.width:frame.height
        if (2*grid.margin+grid.gutter*(grid.count-1)>=length)
          row(section,"Reduce margins or gaps to fit the frame.")
      }
      const color=keep(new ColorInput({label:"Grid color",hideLabel:true,value:new Color(grid.color),alpha:true,
        onCommit:patch=>change({color:applyColorChange(new Color(grid.color),patch).toRgbaString()})}))
      row(section,"Tint",color.root)
    }
  }
}
