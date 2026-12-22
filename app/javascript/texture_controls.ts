import { Button, NumberInput, Select } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import type { ImageFit, PatternRepeat } from "@agasyanc/palka/paint"
import type { ImageAsset } from "./document"
import type { Layer } from "./appearance"
import { imageURI, isTexture, resetTexture, type Texture, type TextureKind } from "./texture"

const fit = [{value:"cover",label:"Cover"},{value:"contain",label:"Contain"},
  {value:"stretch",label:"Stretch"},{value:"none",label:"Original size"}] as const
const repeats = [{value:"repeat",label:"Repeat"},{value:"repeat-x",label:"Repeat X"},
  {value:"repeat-y",label:"Repeat Y"},{value:"no-repeat",label:"No repeat"}] as const

export function textureControls(section: HTMLElement, title: string, assets: () => ImageAsset[],
  apply: (kind:TextureKind, source:File|string) => void,
  change: (update:(value:Texture) => Texture) => void, opacity: (update:(n:number)=>number) => void) {
  const box = document.createElement("div")
  box.className = "texture-controls"
  const preview = document.createElement("img")
  preview.alt = ""
  const file = document.createElement("input")
  file.type = "file"
  file.accept = "image/png,image/jpeg,image/webp,image/gif"
  file.hidden = true
  file.setAttribute("aria-label", title+" image file")
  let kind: TextureKind = "image"
  let current: ImageAsset | undefined
  let choices: ImageAsset[] | undefined
  let lastKind: TextureKind | undefined
  function pick() {
    file.value = ""
    file.click()
  }
  file.onchange = () => {
    if (file.files?.[0] && section.isConnected) apply(kind,file.files[0])
  }
  const replace = new Button({label:"Replace…",onClick:pick})
  const reset = new Button({label:"Reset",onClick:()=>change(value => resetTexture(value))})
  const mode = new Select<ImageFit|PatternRepeat>({label:title+" placement",hideLabel:true,placeholder:"Mixed",
    onChange: value => {
      change(paint => paint.kind === "image" ? resetTexture(paint,value) : paint.with({repeat:value as PatternRepeat}))
      mode.element.blur()
    }})
  const source = new Select<string>({label:title+" source",hideLabel:true,placeholder:"Document images",
    onChange:id => { apply(kind,id); source.element.blur() }})
  const alpha = new NumberInput({label:title+" opacity",unit:"%",hideLabel:true,
    onCommit:patch => opacity(n=>Math.max(0,Math.min(1,(applyNumberChange(n*100,patch) ?? n*100)/100)))})
  const top = document.createElement("div")
  const bottom = document.createElement("div")
  top.append(preview,source.root,replace.element)
  bottom.append(mode.root,alpha.root,reset.element)
  box.append(top,bottom,file)
  section.append(box)
  section.addEventListener("dragover",event=>{
    if (event.dataTransfer?.types.includes("Files")) {
      event.preventDefault()
      section.classList.add("drop-image")
    }
  })
  section.addEventListener("dragleave",()=>section.classList.remove("drop-image"))
  section.addEventListener("drop",event=>{
    section.classList.remove("drop-image")
    event.preventDefault()
    const first = event.dataTransfer?.files[0]
    if (first) apply(box.hidden ? "image" : kind,first)
  })
  function sync(entries:Layer[],pending?:TextureKind) {
    const first = entries[0].paint
    box.hidden = !pending && (!isTexture(first) || entries.some(item=>item.paint.kind!==first.kind))
    if (box.hidden) return
    const list = assets()
    if (list !== choices) {
      source.setOptions(list.map((asset,i)=>({label:"Image "+(i+1),value:asset.id})))
      choices = list
    }
    preview.hidden = !!pending
    source.root.hidden = !list.length
    bottom.hidden = !!pending
    replace.element.textContent = pending ? "Choose image…" : "Replace…"
    if (pending) {
      kind = pending
      source.sync(null)
      return
    }
    if (box.hidden || !isTexture(first)) return
    kind = first.kind
    if (lastKind !== kind) mode.setOptions(kind === "image" ? fit : repeats)
    lastKind = kind
    const asset = entries.every(item=>isTexture(item.paint) && item.paint.asset===first.asset) ?
      list.find(asset=>asset.id===first.asset) : undefined
    source.sync(asset?.id ?? null)
    if (current !== asset) {
      if (asset) preview.src = imageURI(asset.data)
      else preview.removeAttribute("src")
      current = asset
    }
    const placement = (p:Texture) => p.kind === "image" ? p.fit : p.repeat
    mode.sync(entries.every(item=>isTexture(item.paint) && placement(item.paint)===placement(first)) ? placement(first) : null)
    alpha.sync(entries.every(item=>item.opacity===entries[0].opacity) ? Math.round(entries[0].opacity*10000)/100 : "mixed")
  }
  return {sync}
}
