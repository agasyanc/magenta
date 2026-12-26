import { Color, applyColorChange } from "@agasyanc/palka/color"
import { applyNumberChange } from "@agasyanc/palka/number"
import { ColorInput, Input, NumberInput, Toggle } from "@agasyanc/palka/ui"
import type { Point } from "@agasyanc/palka/geometry"
import type { Camera } from "@agasyanc/palka/camera"
import type { FrameObject } from "./document"
import { blockCorners } from "./images"
import { visibleAt, type Item } from "./frames"

export function frameControls(camera:Camera,commit:(update:()=>void)=>void,refresh:()=>void,resize:(axis:"width"|"height",value:number)=>void) {
  const panel = document.getElementById?.("frame-panel")
  const labels = document.getElementById?.("frame-labels")
  if (!panel || !labels) return
  let current:FrameObject|undefined
  let draft:string|undefined
  function edit(update:(item:FrameObject)=>void) {
    const item = current
    if (item) commit(()=>update(item))
  }
  const name = new Input({label:"Frame name",hideLabel:true,onCommit:text=>edit(item=>{
    item.name = text.trim() || item.name
    name.sync(item.name)
  })})
  const dimensions = document.createElement("div")
  function dimension(key:"width"|"height") {
    const field = new NumberInput({label:key==="width"?"Width":"Height",unit:"px",
      onCommit:change=>{
        if (current) resize(key,Math.max(1,applyNumberChange(current[key],change) ?? current[key]))
      }})
    dimensions.append(field.root)
    return field
  }
  const width=dimension("width"),height=dimension("height")
  const color = new ColorInput({label:"Background",alpha:true,value:new Color("#ffffff"),
    onPreview:patch=>{
      if (current) draft = applyColorChange(new Color(current.color),patch).toRgbaString()
      refresh()
    },
    onCancel:()=>{draft=undefined;refresh()},
    onCommit:patch=>edit(item=>{
      draft=undefined
      item.color=applyColorChange(new Color(item.color),patch).toRgbaString()
    })})
  const clip = new Toggle({label:"Clip content",controlled:true,onChange:checked=>edit(item=>{item.clip=checked})})
  const heading = document.createElement("strong")
  heading.textContent = "Frame"
  panel.append(heading,name.root,dimensions,color.root,clip.element)
  const tags = new Map<FrameObject,HTMLElement>()
  function show(items:Item[],selected?:FrameObject,layer?:{members:Set<Item>,project:(p:Point)=>Point}) {
    if (current!==selected) draft=undefined
    current=selected
    panel!.hidden=!current
    if (current) {
      name.sync(current.name)
      width.sync(current.width)
      height.sync(current.height)
      clip.pressed=current.clip
      if (!draft) color.sync(new Color(current.color))
    }
    const live = new Set(items)
    for (const [frame,tag] of tags) if (!live.has(frame)) { tag.remove(); tags.delete(frame) }
    for (const frame of items) {
      if (frame.type!=="frame") continue
      let tag=tags.get(frame)
      if (!tag) { tag=document.createElement("span"); labels!.append(tag); tags.set(frame,tag) }
      const corner=blockCorners(frame)[0].p
      const p=layer?.members.has(frame) ? layer.project(corner) : corner
      tag.hidden=!!frame.parentId && !visibleAt(items,corner).includes(frame)
      if (tag.textContent!==frame.name) tag.textContent=frame.name
      tag.classList.toggle("selected",frame===current)
      tag.style.transform="translate("+ (camera.pan.x+p.x*camera.zoom)+"px,"+(camera.pan.y+p.y*camera.zoom-22)+"px)"
    }
  }
  return {show,preview:(frame:FrameObject)=>frame===current ? draft : undefined,
    labelWidth:(frame:FrameObject)=>tags.get(frame)?.offsetWidth ?? frame.name.length*7}
}
