import { blendControls } from "./blend_controls"
import { Matrix } from "@agasyanc/palka/geometry"
import { envelope, regularMesh } from "./envelope"
import { presets, type Preset } from "./envelope_presets"
import { Button, Toggle, NumberInput } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import type { createEditor } from "./editor"
import { isEnvelope, effectFields, effectNames, type EffectField, type EffectKind } from "./vector_effects"

function thumbnail(preset:Preset) {
  const mesh=envelope({...regularMesh("envelope",2,2),preset,intensity:85},{frame:new Matrix(),width:30,height:14})
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg")
  svg.setAttribute("viewBox","-24 -16 48 32")
  svg.setAttribute("aria-hidden","true")
  const path=document.createElementNS(svg.namespaceURI,"path")
  const point=(i:number,j:number)=>{
    const p=mesh.world(i,j)
    return p.x+","+p.y
  }
  path.setAttribute("d",`M${point(0,0)}C${point(1,0)} ${point(2,0)} ${point(3,0)}
    C${point(3,1)} ${point(3,2)} ${point(3,3)}C${point(2,3)} ${point(1,3)} ${point(0,3)}
    C${point(0,2)} ${point(0,1)} ${point(0,0)}Z`)
  svg.append(path)
  return svg
}

export function bindVectorEffects(editor:ReturnType<typeof createEditor>,panel:HTMLElement) {
  const section=document.createElement("section")
  section.id="vector-effects"
  const title=document.createElement("strong")
  const fields=document.createElement("div")
  const mesh=document.createElement("div")
  const choices=document.createElement("div")
  choices.className="mesh-presets"
  const presetButtons=presets.map(name=>{
    const button=new Button({label:name,onClick:()=>editor.changePreset(name)})
    if (name!=="None") {
      button.element.prepend(thumbnail(name))
      choices.append(button.element)
    }
    return button.element
  })
  const strength=document.createElement("div")
  strength.className="mesh-strength"
  const intensity=new NumberInput({label:"Intensity",hideLabel:true,prefix:"Intensity",unit:"%",scrub:true,onCommit:change=>{
    const effect=editor.effectSelection()?.effect
    if (!effect?.preset || effect.preset==="None") return
    const n=applyNumberChange(effect.intensity ?? 0,change)
    if (n!==null) editor.changePreset(effect.preset,n)
  }})
  strength.append(presetButtons[0],intensity.root)
  const hide=new Button({label:"Hide grid",onClick:()=>editor.toggleMesh()})
  const show=new Button({label:"Show grid",onClick:()=>editor.toggleMesh()})
  const reset=new Button({label:"Reset grid",onClick:()=>editor.resetMesh()})
  const smooth=new Button({label:"Reset handles",onClick:()=>editor.resetMesh(true)})
  const density=document.createElement("div")
  density.className="mesh-density"
  const sizeInputs=(["rows","columns"] as const).map(axis=>{
    const label=axis==="rows" ? "Rows" : "Columns"
    const input=new NumberInput({label,hideLabel:true,prefix:label,scrub:true,onCommit:change=>{
      const value=editor.effectSelection()?.effect?.[axis] ?? 3
      const next=applyNumberChange(value,change)
      if (next!==null) editor.changeMeshSize(axis,next)
    }})
    density.append(input.root)
    return {axis,input}
  })
  const note=document.createElement("small")
  const hint=document.createElement("small")
  hint.textContent="Select a point to edit its handles. Hold Alt to move one handle independently."
  mesh.append(choices,strength,density,note,hide.element,show.element,reset.element,smooth.element,hint)
  const actions=document.createElement("div")
  const tools=document.createElement("div")
  const buttons=(Object.keys(effectNames) as EffectKind[]).filter(kind=>kind!=="surfaceEnvelope").map(kind=>{
    const button=new Button({label:effectNames[kind],onClick:()=>editor.applyEffect(kind)})
    tools.append(button.element)
    return {kind,button}
  })
  const distribution=blendControls(editor)
  const align=new Toggle({label:"Align to path",controlled:true,onChange:editor.alignBlend})
  align.element.title="Rotate all shapes along the tangent of the blend path"
  const expand=new Button({label:"Expand",onClick:()=>editor.effectAction("expand")})
  const rasterize=new Button({label:"Rasterize",onClick:()=>editor.effectAction("expand")})
  rasterize.element.title="Replace the group and sources with a PNG"
  for (const [action,label] of [["edit","Edit source"],["release","Release"]] as const)
    actions.append(new Button({label,onClick:()=>editor.effectAction(action)}).element)
  actions.append(expand.element,rasterize.element)
  section.append(title,fields,mesh,actions,tools)
  panel.append(section)
  let kind:EffectKind|undefined
  const inputs=new Map<EffectField,NumberInput>()
  return ()=>{
    const current=editor.effectSelection()
    section.hidden=!current
    if (!current) return
    const {effect,key}=current
    align.pressed=!!effect?.alignToPath
    expand.element.hidden=effect?.kind==="surfaceEnvelope"
    rasterize.element.hidden=!expand.element.hidden
    actions.hidden=!effect || !!key
    mesh.hidden=!isEnvelope(effect)
    if (!mesh.hidden && effect) {
      const currentPreset=effect.preset ?? "None"
      presetButtons.forEach((button,i)=>button.setAttribute("aria-pressed",String(presets[i]===currentPreset)))
      strength.hidden=currentPreset==="None"
      intensity.sync(Math.round((effect.intensity ?? 0)*100)/100)
      density.hidden=!!key || !!current.meshAnimated
      note.hidden=!density.hidden
      note.textContent=(effect.rows ?? 3)+" × "+(effect.columns ?? 3)+" · Grid size is fixed during animation"
      hint.hidden=current.meshHidden
      for (const {axis,input} of sizeInputs) input.sync(effect[axis] ?? 3)
    }
    hide.element.hidden=current.meshHidden
    show.element.hidden=!current.meshHidden
    fields.hidden=!effect || !mesh.hidden
    tools.hidden=!!key
    title.textContent=effect ? effectNames[effect.kind] : "Vector effects"
    for (const {kind,button} of buttons)
      button.element.hidden=kind==="blend" && !current.blend || kind==="outline" && !current.outline || kind==="offset" && !current.closed
    if (kind!==effect?.kind) {
      kind=effect?.kind
      inputs.forEach(input=>input.destroy())
      inputs.clear()
      fields.replaceChildren()
      if (!effect || isEnvelope(effect)) return
      for (const field of effectFields(effect)) {
        if (kind==="blend" && field!=="steps") continue
        const label=field==="x" || field==="y" ? (kind==="repeat" ? "Step " : "Pivot ")+field.toUpperCase() :
          field[0].toUpperCase()+field.slice(1)
        const unit=field==="steps" || field==="count" ? "" : field==="angle" || field==="sweep" ? "°" : "px"
        const input=new NumberInput({label,hideLabel:true,prefix:label,scrub:true,unit,onCommit:change=>{
          const value=editor.effectSelection()?.effect?.[field]
          if (value===undefined) return
          const next=applyNumberChange(value,change)
          if (next!==null) editor.changeEffect(field,next)
        }})
        if (field==="steps") input.root.title="Intermediate shapes (1–128). Drag the curve handles or edit the source path."
        if (field==="width") input.root.title="0 uses the source stroke width (4 px if absent)"
        inputs.set(field,input)
        fields.append(input.root)
      }
    }
    if (effect?.kind==="blend") {
      if (!align.element.parentElement) {
        fields.prepend(distribution.modes)
        fields.append(distribution.spacing,distribution.reverse,align.element,distribution.offset,distribution.graph)
      }
      distribution.sync(effect,inputs.get("steps")!)
    }
    if (effect) inputs.forEach((input,field)=>input.sync(Math.round(effect[field]!*1000)/1000))
  }
}
