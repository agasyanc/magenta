import { Effect, effectNames, effects, type EffectKind } from "./effects"
import { applyWidthPreset, widthPreset } from "./width_profile"
import { strokeControls } from "./stroke_controls"
import { textureControls } from "./texture_controls"
import { isTexture, type TextureKind } from "./texture"
import type { TextureEditor } from "./texture_editor"
import type { ImageAsset } from "./document"
import { isRamp, switchPaint, type PaintKind, type Ramp } from "./gradients"
import type { GradientEditor } from "./gradient_editor"
import { Appearance, Fill, Stroke } from "@agasyanc/palka/appearance"
import { Color, applyColorChange, type ColorChange } from "@agasyanc/palka/color"
import { applyNumberChange } from "@agasyanc/palka/number"
import { Button, ColorInput, NumberInput, Select, Toggle } from "@agasyanc/palka/ui"
import { appearance, colorOf, ink, layers, modes, sharedLayers, stroke, type Layer } from "./appearance"
import { newId, type VectorObject } from "./document"

export function syncColors(field: ColorInput, colors: readonly Color[]) {
  const first = colors[0]
  const hex=first.toHexString()
  field.sync(first, {
    rgb: colors.some(c => c!==first && c.toHexString() !== hex),
    alpha: colors.some(c => c.alpha !== first.alpha)
  })
}

type Edit = (stack: Appearance, layer: Layer, index: number) => Appearance

export function appearanceControls(panel: HTMLElement, change: (update: () => void) => void, refresh: () => void,
  gradient: GradientEditor, move: () => void, bitmap: TextureEditor,
  setTexture: (shapes:VectorObject[], ids:string[], kind:TextureKind, source:File|string) => void,
  assets: () => ImageAsset[], animating:()=>boolean) {
  const preview = new Map<VectorObject, Appearance>()
  let selected: VectorObject[] = []
  let previous: Appearance[] = []
  let sync: (() => void)[] = []
  let structure = ""
  let focusedStop = ""
  let closedKey = ""
  let shownAssets: ImageAsset[] | undefined
  const list = panel.querySelector<HTMLElement>("[data-layers]")!

  function button(parent: HTMLElement, label: string, title: string, onClick: () => void, disabled = false) {
    const { element } = new Button({ label, onClick, disabled })
    element.title = title
    element.setAttribute("aria-label", title)
    parent.append(element)
  }

  function add(kind: "fill" | "stroke") {
    change(() => {
      for (const shape of selected) {
        const base = appearance(shape)
        const id = newId()
        shape.appearance = kind === "stroke" ? base.insert(stroke(id,ink,2),layers(base).length) :
          base.insert(new Fill({ id, paint: "#ed007c" }), layers(base).map(item => item.kind).lastIndexOf("fill") + 1)
      }
    })
  }
  const header = panel.querySelector("div")!
  button(header, "+ Fill", "Add fill", () => add("fill"))
  button(header, "+ Stroke", "Add stroke", () => add("stroke"))

  button(header, "+ Effect", "Add effect", () => change(() => {
    for (const shape of selected) shape.appearance = appearance(shape).append(new Effect({id:newId()}))
    panel.scrollTop = 0
  }))

  function apply(next: Appearance[], draft = false) {
    preview.clear()
    if (draft) {
      selected.forEach((shape,i) => preview.set(shape,next[i]))
      refresh()
    } else {
      change(() => selected.forEach((shape,i) => { shape.appearance = next[i] }))
      previous = next
      updateFields()
    }
  }

  function effectRow(depth:number, count:number, mixed:boolean) {
    const section = document.createElement("section")
    const bar = document.createElement("div")
    const fields = document.createElement("div")
    fields.className = "stroke-options"
    const colors = document.createElement("div")
    section.append(bar,fields,colors)
    list.append(section)
    const at = (stack:Appearance) => stack.items[stack.items.length-1-depth] as Effect
    function edit(transform:(e:Effect)=>Effect,draft=false) {
      apply(previous.map(stack=>stack.replace(transform(at(stack)))),draft)
    }
    const toggle = new Toggle({label:"Effect",controlled:true,onChange:visible=>edit(e=>e.with({visible}))})
    toggle.element.title = "Toggle effect"
    const type = new Select<EffectKind>({label:"Effect type",hideLabel:true,placeholder:"Mixed",
      options:(Object.keys(effectNames) as EffectKind[]).map(value=>({value,label:effectNames[value]})),
      onChange:type=>edit(e=>e.with({type}))})
    type.element.style.width = "112px"
    bar.append(toggle.element,type.root)
    function reorder(delta:number) {
      apply(previous.map(stack=>stack.move(at(stack).id,stack.items.length-1-depth+delta)))
    }
    if (!mixed) {
      button(bar,"↑","Move effect up",()=>reorder(1),depth===0)
      button(bar,"↓","Move effect down",()=>reorder(-1),depth===count-1)
    }
    button(bar,"×","Remove effect",()=>apply(previous.map(stack=>stack.remove(at(stack).id))))
    const numbers = (["x","y","blur"] as const).map(key=>{
      const box = document.createElement("div")
      const label = document.createElement("span")
      label.textContent = key==="blur" ? "Blur" : key.toUpperCase()
      const input = new NumberInput({label:"Effect "+key,hideLabel:true,unit:"px",smallStep:.1,
        onCommit:change=>edit(e=>{
          const value = applyNumberChange(e[key],change) ?? e[key]
          return e.with({[key]:key==="blur" ? Math.max(0,value) : value})
        })})
      box.append(label,input.root)
      fields.append(box)
      return {box,input,key}
    })
    const tint = new ColorInput({label:"Shadow color",hideLabel:true,alpha:true,value:new Color(ink),
      onPreview:patch=>edit(e=>e.with({color:applyColorChange(e.color,patch)}),true),
      onCommit:patch=>edit(e=>e.with({color:applyColorChange(e.color,patch)})),
      onCancel:()=>{preview.clear();refresh()}})
    colors.append(tint.root)
    sync.push(()=>{
      const entries = previous.map(at)
      const first = entries[0]
      toggle.pressed = entries.every(e=>e.visible)
      type.sync(entries.every(e=>e.type===first.type) ? first.type : null)
      colors.hidden = entries.some(e=>e.type==="blur")
      syncColors(tint,entries.map(e=>e.color))
      for (const {box,input,key} of numbers) {
        box.hidden = key!=="blur" && colors.hidden
        input.sync(entries.every(e=>e[key]===first[key]) ? first[key] : "mixed")
      }
    })
  }

  function row(indices: number[], kind: string, mixed: boolean) {
    const title = kind === "stroke" ? "Stroke" : "Fill"
    const section = document.createElement("section")
    const bar = document.createElement("div")
    section.append(bar)
    list.append(section)
    const items = () => previous.map((stack,i) => layers(stack)[indices[i]])
    function edit(transform: Edit, draft = false) {
      apply(previous.map((stack,i) => transform(stack,layers(stack)[indices[i]],indices[i])),draft)
    }
    const visibility = new Toggle({ label: title, controlled: true,
      onChange: visible => edit((stack,item) => stack.update(item.id,{ visible })) })
    visibility.element.title = "Toggle visibility"
    bar.append(visibility.element)
    const mode = new Select<string>({ label: title + " blend mode", hideLabel: true,
      options: modes.map(value => ({ value, label: value[0].toUpperCase()+value.slice(1) })),
      placeholder: "Mixed", onChange: blendMode => edit((stack,item) => stack.update(item.id,{ blendMode })) })
    bar.append(mode.root)
    if (!mixed) button(bar, "↑", "Move " + kind + " up", () => edit((stack,item,i) => stack.move(item.id,i+1)),indices[0] === layers(previous[0]).length-1)
    if (!mixed) button(bar, "↓", "Move " + kind + " down", () => edit((stack,item,i) => stack.move(item.id,i-1)),indices[0] === 0)
    button(bar, "×", "Remove " + kind, () => edit((stack,item) => stack.remove(item.id)))
    const options = document.createElement("div")
    options.className = "paint-kind"
    const activeId = () => gradient.stop(selected[0],items()[0].id)
    const activeStop = (ramp: Ramp) => ramp.getStop(activeId() ?? "") ?? ramp.stops[0]
    function focus(id: string) {
      move()
      bitmap.close()
      gradient.select(selected[0],items()[0].id,id)
    }
    let pending: TextureKind | undefined
    const kindField = new Select<PaintKind|TextureKind>({ label: title + " paint", hideLabel:true,
      options: [{value:"solid",label:"Solid"},{value:"linear",label:"Linear"},
        {value:"radial",label:"Radial"},{value:"conic",label:"Conic"},
        {value:"image",label:"Image"},{value:"pattern",label:"Pattern"}],
      placeholder: "Mixed", onChange: kind => {
        if (kind === "image" || kind === "pattern") {
          kindField.element.blur()
          const old = items()[0].paint
          if (isTexture(old) && selected.length === 1) applyTexture(kind,old.asset)
          else {
            pending = kind
            gradient.close()
            bitmap.close()
            updateFields()
          }
          return
        }
        pending = undefined
        const id = activeId()
        edit((stack,item) => stack.update(item.id,{opacity:1,paint:switchPaint(item.paint,kind,id,selected.length === 1 ? selected[0] : undefined)}))
        const paint = items()[0].paint
        if (isRamp(paint) && selected.length === 1) focus(activeStop(paint).id)
        else if (id) gradient.close()
        kindField.element.blur()
      } })
    const toggle = new Toggle({label:"Edit on canvas", controlled:true, onChange: open => {
      const paint = items()[0].paint
      if (open && isRamp(paint)) focus(activeStop(paint).id)
      else if (open && isTexture(paint)) {
        move()
        gradient.close()
        bitmap.select(selected[0],items()[0].id)
      } else { bitmap.close(); gradient.close() }
    }})
    options.append(kindField.root,toggle.element)
    const stops = document.createElement("div")
    stops.className = "gradient-stops"
    const stopList = new Select<string>({label:title+" stop", hideLabel:true, onChange:id => {
      focus(id)
      stopList.element.blur()
    }})
    const position = new NumberInput({label:title+" stop position", hideLabel:true,unit:"%",
      onCommit: change => edit((stack,item) => {
        if (!isRamp(item.paint)) return stack
        const stop = activeStop(item.paint)
        const value = applyNumberChange(stop.offset*100,change)
        const offset = value === null ? stop.offset : Math.min(1,Math.max(0,value/100))
        return stack.update(item.id,{paint:item.paint.updateStop(stop.id,{offset})})
      })})
    const remove = new Button({label:"−",onClick:() => {
      const paint = items()[0].paint
      if (!isRamp(paint) || paint.stops.length <= 2) return
      focus(activeStop(paint).id)
      const target = gradient.target(selected)
      if (target) change(() => gradient.remove(target))
    }})
    remove.element.setAttribute("aria-label","Remove "+kind+" stop")
    stops.append(stopList.root,position.root,remove.element)
    section.append(options,stops)
    function applyTexture(type: TextureKind, source: File|string) {
      setTexture(selected,items().map(item=>item.id),type,source)
    }
    const textureUI = textureControls(section,title,assets,applyTexture,
      update => edit((stack,item) => isTexture(item.paint) ? stack.update(item.id,{paint:update(item.paint)}) : stack),
      update => edit((stack,item) => stack.update(item.id,{opacity:update(item.opacity)})))
    const fields = document.createElement("div")
    function recolor(patch: ColorChange,draft = false) {
      edit((stack,item) => {
        const paint = item.paint
        if (!isRamp(paint)) return stack.update(item.id,{paint:applyColorChange(colorOf(item),patch)})
        const stop = activeStop(paint)
        return stack.update(item.id,{paint:paint.updateStop(stop.id,{color:applyColorChange(stop.color,patch)})})
      },draft)
    }
    const color = new ColorInput({ label: title, hideLabel: true, value: new Color(ink), alpha: true,
      onPreview: patch => recolor(patch,true), onCommit: patch => recolor(patch),
      onCancel: () => { preview.clear(); refresh() } })
    let stopKey = ""
    fields.append(color.root)
    const width = kind === "stroke" ? new NumberInput({
      label: "Stroke width", hideLabel: true, unit: "px", step: 1, smallStep: 0.1,
      onCommit: patch => edit((stack,item) => {
        if (!(item instanceof Stroke)) return stack
        const value = applyNumberChange(item.width,patch) ?? item.width
        return stack.update(item.id,{ width: Math.min(10000, Math.max(0.01,value)) })
      })
    }) : undefined
    if (width) fields.append(width.root)
    section.append(fields)
    const syncStroke = kind === "stroke" ? strokeControls(section,patch =>
      edit((stack,item) => item instanceof Stroke ? stack.update(item.id,patch(item)) : stack),
      name=>change(()=>{
        for (const shape of selected) for (const path of shape.paths)
          if (path.nodes.length>1) applyWidthPreset(path,name,newId)
      }),animating
    ) : undefined
    sync.push(() => {
      const entries = items()
      const first = entries[0]
      syncStroke?.(entries as Stroke[],selected)
      visibility.pressed = entries.every(item => item.visible)
      mode.sync(entries.every(item => item.blendMode === first.blendMode) ? first.blendMode : null)
      const paint = first.paint
      if (pending && entries.every(item => item.paint.kind === pending)) pending = undefined
      const singleRamp = !pending && selected.length === 1 && isRamp(paint)
      kindField.sync(pending ?? (entries.every(item => item.paint.kind === paint.kind) ? paint.kind as PaintKind|TextureKind : null))
      textureUI.sync(entries,pending)
      toggle.element.hidden = !singleRamp && !(isTexture(paint) && selected.length === 1)
      toggle.disabled = !first.visible
      toggle.pressed = (!!activeId() || bitmap.selected(selected[0],first.id)) && first.visible
      toggle.element.textContent = toggle.pressed ? "Done" : "Edit on canvas"
      stops.hidden = !singleRamp
      color.root.hidden = !!pending || !singleRamp && entries.some(item => isRamp(item.paint) || isTexture(item.paint))
      fields.hidden = color.root.hidden && !width
      if (singleRamp) {
        const stop = activeStop(paint)
        const ordered = paint.orderedStops()
        const key = JSON.stringify(ordered.map(s => s.id))
        if (stopKey !== key) {
          stopList.setOptions(ordered.map((s,i) => ({value:s.id,label:"Stop "+(i+1)})))
          stopKey = key
        }
        stopList.sync(stop.id)
        position.sync(Math.round(stop.offset*10000)/100)
        remove.disabled = paint.stops.length <= 2
        syncColors(color,[stop.color])
        section.style.setProperty("--ramp","linear-gradient(to right,"+ordered.map(s =>
          s.color.toRgbaString()+" "+s.offset*100+"%").join(",")+")")
      } else syncColors(color,entries.map(colorOf))
      if (width && first instanceof Stroke) width.sync(entries.every(item =>
        item instanceof Stroke && item.width === first.width) ? first.width : "mixed")
    })
  }
  function updateFields() {
    const { mixed, rows } = sharedLayers(previous)
    const counts = previous.map(stack=>effects(stack).length)
    const count = counts.reduce((a,b)=>Math.min(a,b),Infinity)
    const mixedEffects = counts.some(n=>n!==count)
    const key = JSON.stringify([mixed,rows,count,mixedEffects])
    if (key !== structure) {
      structure = key
      sync = []
      list.replaceChildren()
      for (let depth=0;depth<count;depth++) effectRow(depth,count,mixedEffects)
      if (mixed || mixedEffects) {
        const note = document.createElement("small")
        note.textContent = rows.length || count ? "Shared layers only" : "No shared layers"
        list.append(note)
      } else if (!rows.length && !count) list.textContent = "No paint"
      for (const entry of rows) row(entry.indices, entry.kind, mixed)
    }
    sync.forEach(update => update())
  }
  function show(shapes: VectorObject[]) {
    panel.hidden = !shapes.length
    const target = gradient.target(shapes)
    const key = target ? JSON.stringify([target.layer.id,target.stop.id]) : bitmap.target(shapes)?.layer.id ?? ""
    const closed = shapes.map(shape=>shape.paths.map(p=>
      (p.closed ? "C" : "O")+(p.nodes.length>1 ? widthPreset(p) : "-")).join(",")).join("|")+animating()
    if (closedKey === closed && shownAssets === assets() && key === focusedStop && shapes.length === selected.length && shapes.every((shape,i) =>
      shape === selected[i] && appearance(shape) === previous[i])) return
    if (shapes.length !== selected.length || shapes.some((shape,i) => shape !== selected[i])) {
      preview.clear()
      structure = "reset"
    }
    closedKey = closed
    shownAssets = assets()
    focusedStop = key
    selected = shapes
    previous = shapes.map(appearance)
    if (shapes.length) updateFields()
  }
  return { show, preview }
}
