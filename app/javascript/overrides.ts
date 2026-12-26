import { Stroke } from "@agasyanc/palka/appearance"
import { appearance, colorOf, encodeAppearance, ink, layers, readColor } from "./appearance"
import { patchPaint, pruneTracks, readPaintKey } from "./animation"
import type { GroupObject, TextObject } from "./document"
import type { Item } from "./frames"
import { effects, effectNames } from "./effects"
import { isRamp } from "./gradients"
import { isTexture } from "./texture"
import { replaceText } from "./text_runs"
import { axisValue } from "./type_style"

type Value = string|number|boolean
export type Override = {target:string,path:string[],value:Value}
export type OverrideField = Override & {label:string,choices?:string[],min?:number,max?:number}
export type Reflow = (text:TextObject)=>void
export const address = ({target,path}:Pick<Override,"target"|"path">)=>JSON.stringify([target,...path])
export const imageField = (path:string[])=>path[0]==="assetId" || path.at(-1)==="asset"

export function overrideFields(item:Item) {
  const fields:OverrideField[]=[]
  function add(label:string,key:string|string[],value:Value,options:Partial<Pick<OverrideField,"choices"|"min"|"max">>={}) {
    fields.push({target:item.id,label,path:typeof key==="string"?[key]:key,value,...options})
  }
  if (item.type==="group" && item.instanceOf) add("Instance Swap","instanceOf",item.instanceOf)
  add("Hidden","hidden",!!item.hidden)
  if (item.type==="text") {
    const style=item.runs?.[0] ?? item
    add("Text","text",item.text)
    add("Text color","color",style.color ?? ink)
    add("Font","family",style.family,{choices:["Inter","NotoSerif"]})
    add("Font size","size",style.size,{min:0.01})
    add("Weight","weight",axisValue(style,"weight"),{min:100,max:900})
    add("Italic","italic",!!style.italic)
    add("Line height","leading",style.leading,{min:0.01})
    add("Tracking","tracking",style.tracking)
    add("Alignment","align",item.align,{choices:["Left","Center","Right"]})
  } else if (item.type==="image") add("Image","assetId",item.assetId)
  else if (item.type==="frame") {
    add("Background","color",item.color)
    add("Clip content","clip",item.clip)
  } else if (item.type==="vector") {
    const count={fill:0,stroke:0}
    for (const layer of layers(appearance(item))) {
      const prefix=["layer",layer.id]
      const name=(layer.kind==="fill"?"Fill ":"Stroke ")+(++count[layer.kind])
      const paint=layer.paint
      if (isTexture(paint)) add(name+" image",[...prefix,"texture","asset"],paint.asset)
      else if (isRamp(paint)) paint.stops.forEach((stop,i)=>
        add(name+" stop "+(i+1),[...prefix,"gradient","stop",stop.id,"color"],stop.color.toRgbaString()))
      else add(name+" color",[...prefix,"color"],colorOf(layer).toRgbaString())
      if (layer instanceof Stroke) add(name+" width",[...prefix,"width"],layer.width,{min:0.01})
      add(name+" opacity",[...prefix,"opacity"],layer.opacity,{min:0,max:1})
      add(name+" visible",[...prefix,"visible"],layer.visible)
    }
    effects(appearance(item)).forEach((effect,index)=>{
      const name=effectNames[effect.type]+" "+(index+1)
      const prefix=["layer",effect.id]
      if (effect.type!=="blur") {
        add(name+" color",[...prefix,"color"],effect.color.toRgbaString())
        add(name+" X",[...prefix,"x"],effect.x)
        add(name+" Y",[...prefix,"y"],effect.y)
      }
      add(name+" radius",[...prefix,"blur"],effect.blur,{min:0})
      add(name+" visible",[...prefix,"visible"],effect.visible)
    })
  }
  return fields
}

export function validValue(field:OverrideField,value:Value,assets:Set<string>) {
  if (typeof value!==typeof field.value) return false
  if (typeof value==="number") return Number.isFinite(value) && value>=(field.min ?? -Infinity) && value<=(field.max ?? Infinity)
  if (typeof value!=="string") return true
  if (field.choices) return field.choices.includes(value)
  if (imageField(field.path)) return assets.has(value)
  if (field.path.at(-1)==="color") {
    try { readColor(value) } catch { return false }
  }
  return true
}

// Local source edits may remove children, paint layers or gradient stops.
// A file containing references outside the definition is never accepted.
export function checkOverrides(instance:GroupObject,targets:Map<string,Item>,assets:Set<string>,prune:boolean,sources:ReadonlyMap<string,unknown>) {
  if (!Array.isArray(instance.overrides) || !instance.overrides.length) throw new Error("Invalid overrides")
  const fields=new Map<string,OverrideField[]>()
  const seen=new Set<string>()
  const kept=instance.overrides.filter(change=>{
    const item=targets.get(change.target)
    if (!item && prune) return false
    if (!item || !Array.isArray(change.path) || !change.path.every(k=>typeof k==="string") || Object.keys(change).length!==3 || seen.has(address(change))) throw new Error("Invalid override target")
    seen.add(address(change))
    if (!fields.has(item.id)) fields.set(item.id,overrideFields(item))
    const swap=change.path[0]==="instanceOf"
    if (swap && change.path.length>32) throw new Error("Invalid swap path")
    const field=fields.get(item.id)!.find(f=>swap ? f.path[0]==="instanceOf" : address(f)===address(change))
    if (!field && prune) return false
    if (change.path[0]==="instanceOf" && !sources.has(String(change.value))) {
      if (prune) return false
      throw new Error("Missing swap component")
    }
    if (!field || !validValue(field,change.value,assets)) throw new Error("Invalid override value")
    return true
  })
  if (!kept.length) delete instance.overrides
  else if (kept.length!==instance.overrides.length) instance.overrides=kept
}

export function resolveItems(items:Item[],changes?:Override[],reflow?:Reflow) {
  if (!changes?.length) return items
  const byTarget=new Map<string,Override[]>()
  for (const change of changes) {
    const list=byTarget.get(change.target) ?? []
    list.push(change)
    byTarget.set(change.target,list)
  }
  return items.map(source=>{
    const local=byTarget.get(source.id)
    if (!local) return source
    const item={...source}
    if (item.type==="group" && item.instanceOf) {
      const replacement=local.find(c=>c.path[0]==="instanceOf" && c.path.length===1)
      if (replacement && replacement.value!==item.instanceOf) {
        item.instanceOf=String(replacement.value)
        delete item.overrides
      }
      // Pass the remaining address to the next projection. Two uses of
      // the same definition may have completely different substitutions.
      for (const change of local) {
        if (change.path[0]!=="instanceOf" || change.path.length<2) continue
        const [,target,...rest]=change.path
        const next={target,path:["instanceOf",...rest],value:change.value}
        item.overrides=[...(item.overrides ?? []).filter(o=>address(o)!==address(next)),next]
      }
    }
    const paints=local.filter(c=>c.path[0]==="layer")
    if (item.type==="vector" && paints.length) {
      item.appearance=patchPaint(item,paints)
      item.tracks=item.tracks?.map(track=>track.path[0]!=="appearance" ? track : {...track,
        keys:track.keys.map(key=>({...key,value:JSON.stringify(encodeAppearance(
          patchPaint({...item,appearance:readPaintKey(key.value)},paints)))}))})
    }
    const text=local.find(c=>c.path[0]==="text")
    if (item.type==="text" && text) replaceText(item,String(text.value),String(text.value).length)
    for (const {path:[key],value} of local) {

      if (key==="hidden") item.hidden=!!value || undefined
      if (item.type==="frame" && key==="color") item.color=String(value)
      if (item.type==="frame" && key==="clip") item.clip=!!value
      if (item.type==="image" && key==="assetId") item.assetId=String(value)
      if (item.type==="text" && key!=="text" && key!=="hidden") {
        Object.assign(item,{[key]:value})
        if (key!=="align") item.runs=item.runs?.map(run=>({...run,[key]:value}))
      }
    }
    // A local value masks only its own animation channels.
    if (item.tracks) {
      item.tracks=item.tracks.filter(({path})=>!local.some(change=>{
        const target=path[0]==="run" ? path.slice(2) : path
        return change.path.every((part,i)=>part===target[i])
      }))
      pruneTracks(item)
    }
    if (item.type==="text" && local.some(c=>c.path[0]!=="hidden")) reflow?.(item)
    return item
  })
}
