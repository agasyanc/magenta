import { Button, ColorInput, NumberInput, Select, Toggle } from "@agasyanc/palka/ui"
import { Color, applyColorChange } from "@agasyanc/palka/color"
import { applyNumberChange } from "@agasyanc/palka/number"
import type { createEditor } from "./editor"
import { address, imageField, overrideFields, type OverrideField } from "./overrides"
import { imageFiles } from "./images"
import { imageURI } from "./texture"

type Editor=ReturnType<typeof createEditor>
type Value=OverrideField["value"]

function fieldRow(editor:Editor,field:OverrideField,options:ReturnType<Editor["swapOptions"]>,axes:ReturnType<Editor["nestedVariants"]>) {
  const {label,path,target}=field
  const row=document.createElement("div")
  row.className="override-row"
  const title=document.createElement("span")
  title.textContent=label
  const reset=new Button({label:"↶",onClick:()=>editor.setOverride(target,path)})
  reset.element.title="Reset "+label
  reset.element.setAttribute("aria-label",reset.element.title)
  row.append(title)
  let current=field.value
  let display:(v:Value)=>void
  let control:{destroy():void}|undefined
  const set=(value:Value)=>{if (value!==current) editor.setOverride(target,path,value)}
  if (path[0]==="instanceOf") {
    const swap=new Select<string>({label,hideLabel:true,options,onChange:set})
    const stack=document.createElement("div")
    stack.append(swap.root)
    const properties=axes.map(axis=>{
      const select=new Select({...axis,onChange:set})
      stack.append(select.root)
      return select
    })
    control={destroy(){swap.destroy();properties.forEach(p=>p.destroy())}}
    row.classList.add("wide")
    row.append(stack)
    display=value=>swap.sync(String(value))
  } else if (imageField(path)) {
    const file=document.createElement("input")
    file.type="file"
    file.accept="image/png,image/jpeg,image/webp,image/gif"
    file.hidden=true
    file.onchange=()=>{
      const image=file.files?.[0]
      if (image) void editor.replaceInstanceImage(target,path,image)
      file.value=""
    }
    const button=new Button({label:"Replace…",onClick:()=>file.click()})
    button.element.title="Choose an image or drop one here"
    row.ondragover=e=>{e.preventDefault();e.stopPropagation()}
    row.ondrop=e=>{
      e.preventDefault()
      e.stopPropagation()
      const image=e.dataTransfer && imageFiles(e.dataTransfer)[0]
      if (image) void editor.replaceInstanceImage(target,path,image)
    }
    const img=document.createElement("img")
    img.alt=""
    button.element.prepend(img)
    row.append(file,button.element)
    control=button
    display=value=>{ img.src=imageURI(editor.overrideImage(String(value)) ?? "") }
  } else if (path.at(-1)==="color") {
    const color=new ColorInput({label,hideLabel:true,alpha:true,value:new Color(String(current)),
      onCommit:patch=>set(applyColorChange(new Color(String(current)),patch).toRgbaString())})
    control=color
    row.classList.add("wide")
    row.append(color.root)
    display=value=>color.sync(new Color(String(value)))
  } else if (typeof current==="boolean") {
    const toggle=new Toggle({label,controlled:true,onChange:set})
    control=toggle
    title.remove()
    row.append(toggle.element)
    display=value=>{toggle.pressed=!!value}
  } else if (typeof current==="number") {
    const number=new NumberInput({label,hideLabel:true,onCommit:change=>{
      const value=applyNumberChange(Number(current),change) ?? Number(current)
      set(Math.min(field.max ?? Infinity,Math.max(field.min ?? -Infinity,value)))
    }})
    control=number
    row.append(number.root)
    display=value=>number.sync(Number(value))
  } else if (field.choices) {
    const select=new Select({label,hideLabel:true,options:field.choices.map(value=>({value,label:value})),onChange:set})
    control=select
    row.append(select.root)
    display=value=>select.sync(String(value))
  } else {
    const text=document.createElement("textarea")
    text.setAttribute("aria-label",label)
    text.rows=3
    text.onkeydown=e=>{
      if (e.key==="Escape") { text.value=String(current); text.blur() }
      if (e.key==="Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault();text.blur() }
      e.stopPropagation()
    }
    text.onblur=()=>set(text.value)
    row.classList.add("wide")
    row.append(text)
    display=value=>{if (document.activeElement!==text) text.value=String(value)}
  }
  row.append(reset.element)
  return {row,sync(value:Value,local:boolean) {
    current=value
    display(value)
    reset.disabled=!local
    row.classList.toggle("changed",local)
  },destroy(){control?.destroy();reset.destroy()}}
}

export function bindOverrides(editor:Editor,panel:HTMLElement) {
  const section=document.createElement("section")
  section.id="overrides"
  const header=document.createElement("div")
  const title=document.createElement("strong")
  const reset=new Button({label:"Reset all",onClick:editor.resetOverrides})
  header.append(title,reset.element)
  const target=new Select<string>({label:"Component layer",hideLabel:true,onChange:()=>sync(true)})
  const rows=document.createElement("div")
  section.append(header,target.root,rows)
  panel.append(section)
  let last="",revision=-1,signature=""
  let controls:ReturnType<typeof fieldRow>[]=[]
  function sync(force=false) {
    const instance=editor.selectedInstance()
    section.hidden=!instance
    if (!instance) {last="";return}
    if (!force && last===instance.id && revision===editor.animation.revision()) return
    const changed=last!==instance.id
    last=instance.id
    revision=editor.animation.revision()
    const targets=editor.overrideTargets()
    const changes=instance.overrides ?? []
    title.textContent=changes.length ? "Overrides · "+changes.length : "Overrides"
    reset.disabled=!changes.length
    const local=new Map(changes.map(c=>[address(c),c.value]))
    const rowId=({item,swap}:typeof targets[number])=>swap ? address(swap) : item.id
    const modified=new Set(changes.map(c=>c.path[0]==="instanceOf" && c.path.length>1 ? address(c) : c.target))
    target.setOptions(targets.map((row,i)=>({label:(i+1)+" · "+row.name+(modified.has(rowId(row))?" •":""),value:rowId(row)})))
    if (changed) target.value=modified.values().next().value ?? targets.find(t=>t.item.type==="group" && t.item.instanceOf)?.item.id ?? targets.find(t=>t.item.type!=="group")?.item.id ?? targets[0]?.item.id ?? null
    const row=targets.find(t=>rowId(t)===target.value)
    const fields=row?.swap ? [row.swap] : row ? overrideFields(row.item) : []
    const options=row?.item.type==="group" && row.item.instanceOf ? editor.swapOptions(row.item.id) : []
    const swap=fields.find(f=>f.path[0]==="instanceOf")
    const axes=swap ? editor.nestedVariants(String(local.get(address(swap)) ?? swap.value),options) : []
    const key=JSON.stringify([last,fields.map(f=>[address(f),f.label]),options,axes])
    if (key!==signature) {
      signature=key
      controls.forEach(c=>c.destroy())
      controls=fields.map(f=>fieldRow(editor,f,options,axes))
      rows.replaceChildren(...controls.map(c=>c.row))
    }
    fields.forEach((f,i)=>controls[i].sync(local.get(address(f)) ?? f.value,local.has(address(f))))
  }
  return sync
}
