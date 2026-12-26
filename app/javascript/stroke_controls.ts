import type { Stroke } from "@agasyanc/palka/appearance"
import { Input, NumberInput, Select } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import { closedShape, positionOf, type StrokeEdit } from "./strokes"
import { supportsPreset, widthPreset, widthPresets, type WidthPreset } from "./width_profile"
import type { Shape } from "./geometry"

function pattern(s:Stroke) {
  if (!s.dash.length) return "Solid"
  if (s.dash.length !== 2) return "Custom"
  return s.dash[0] === 0 && s.cap === "round" ? "Dotted" : "Dashed"
}

export function parseDashes(value:string) {
  const values = value.trim().split(/[\s,]+/).map(Number)
  if (!values.every(x=>Number.isFinite(x) && x >= 0) || !values.some(x=>x>0)) return
  return values
}

export function strokeControls(section:HTMLElement, edit:(patch:(s:Stroke)=>StrokeEdit)=>void, apply:(name:WidthPreset)=>void, animating:()=>boolean) {
  const root = document.createElement("div")
  root.className = "stroke-options"
  section.append(root)
  function field(name:string,element:HTMLElement,span=1) {
    const box = document.createElement("div")
    const label = document.createElement("span")
    label.textContent = name
    box.style.gridColumn = "span "+span
    box.append(label,element)
    root.append(box)
    return box
  }
  function select<T extends string>(name:string,values:readonly T[],update:(value:T,s:Stroke)=>StrokeEdit) {
    const control = new Select<T>({ label:"Stroke "+name.toLowerCase(),hideLabel:true,placeholder:"Mixed",
      options:values.map(value=>({value,label:value[0].toUpperCase()+value.slice(1)})),
      onChange:value=>{ edit(s=>update(value,s)); control.element.blur() } })
    const box = field(name,control.root)
    return {box,control}
  }
  function numeric(name:string,get:(s:Stroke)=>number,set:(s:Stroke,value:number)=>StrokeEdit,min:number) {
    const control = new NumberInput({label:"Stroke "+name.toLowerCase(),hideLabel:true,smallStep:.1,
      onCommit:change=>edit(s=>{
        const current = get(s)
        const value = applyNumberChange(current,change) ?? current
        return set(s,Math.max(min,value))
      })})
    const box = field(name,control.root)
    return {box,control,get}
  }
  const profile=new Select<WidthPreset|"Custom">({label:"Stroke width profile",hideLabel:true,placeholder:"Mixed",
    onChange:name=>{if (name!=="Custom") apply(name);profile.element.blur()}})
  const profileBox=field("Width profile",profile.root,3)
  let allowTaper:boolean|undefined
  const position = select("Position",["center","inside","outside"] as const,value=>({position:value}))
  const cap = select("Cap",["butt","round","square"] as const,value=>({cap:value}))
  const join = select("Join",["miter","round","bevel"] as const,value=>({join:value}))
  const style = select("Line",["Solid","Dashed","Dotted","Custom"] as const,(value,s)=>{
    const w = Math.max(1,s.width)
    switch (value) {
      case "Solid": return {dash:[],dashOffset:0}
      case "Dotted": return {dash:[0,w*2],cap:"round"}
      case "Dashed": return {dash:[w*3,w*2]}
      case "Custom": return {dash:[w*4,w*2,w,w*2]}
    }
  })
  const miter = numeric("Miter limit",s=>s.miterLimit,(_,miterLimit)=>({miterLimit}),1)
  const dash = numeric("Dash",s=>s.dash[0] ?? 0,(s,n)=>({dash:[n,n ? s.dash[1] : s.dash[1] || 1]}),0)
  const gap = numeric("Gap",s=>s.dash[1] ?? 0,(s,n)=>({dash:[s.dash[0],s.dash[0] ? n : Math.max(.01,n)]}),0)
  const custom = new Input({label:"Stroke dash pattern",hideLabel:true,placeholder:"12 4 2 4",
    onCommit:text=>{
      const values = parseDashes(text)
      if (values) edit(()=>({dash:values}))
      else custom.field!.error = "Use positive lengths or zero, e.g. 12 4 2 4."
    },onPreview:()=>{custom.field!.error=null}})
  const sequence = field("Dash / gap sequence",custom.root,2)
  const offset = numeric("Offset",s=>s.dashOffset,(_,dashOffset)=>({dashOffset}),-Infinity)
  function sync(strokes:Stroke[], shapes:Shape[]) {
    function common<T>(read:(s:Stroke)=>T) {
      const first = read(strokes[0])
      return strokes.every(s=>read(s)===first) ? first : null
    }
    const paths=shapes.flatMap(s=>s.paths).filter(p=>p.nodes.length>1)
    const open=paths.every(p=>supportsPreset(p,"Taper start"))
    if (allowTaper!==open) {
      allowTaper=open
      profile.setOptions([...widthPresets.map(value=>({value,label:value,disabled:!paths.every(p=>supportsPreset(p,value))})),
        {value:"Custom",label:"Custom",disabled:true}])
    }
    const names=paths.map(widthPreset)
    profile.sync(names.every(n=>n===names[0]) ? names[0] ?? null : null)
    profile.disabled=!paths.length || animating()
    profileBox.title=animating() ? "Edit profiles outside Animate" : profile.disabled ? "Requires a path with at least two anchors" : "Shared by all strokes on each path"
    const closed = shapes.every(closedShape)
    position.control.disabled = !closed
    position.box.title = closed ? "" : "Inside and outside require closed paths"
    const positions = strokes.map((s,i)=>positionOf(s,shapes[i]))
    position.control.sync(positions.every(p=>p===positions[0]) ? positions[0] : null)
    cap.control.sync(common(s=>s.cap))
    join.control.sync(common(s=>s.join))
    const line = common(pattern)
    style.control.sync(line)
    miter.box.hidden = !strokes.every(s=>s.join==="miter")
    style.box.style.gridColumn = miter.box.hidden ? "span 3" : "span 2"
    const pair = line==="Dashed" || line==="Dotted"
    dash.box.hidden = gap.box.hidden = !pair
    sequence.hidden = line !== "Custom"
    offset.box.hidden = !strokes.every(s=>s.dash.length)
    for (const field of [miter,dash,gap,offset]) field.control.sync(common(field.get) ?? "mixed")
    if (custom.sync(common(s=>s.dash.join(" ")) ?? "")) custom.field!.error=null
  }
  return sync
}
