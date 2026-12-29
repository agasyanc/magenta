import { Appearance } from "@agasyanc/palka/appearance"
import { appearance, readColor, layers } from "./appearance"
import { effects, Effect, type EffectKind } from "./effects"
import { patchPaint } from "./animation"
import { newId, readStyle, scenes, type CharacterStyle, type MagentaDocument } from "./document"
import type { Item } from "./frames"
import { overrideFields, type Reflow } from "./overrides"
import { runsOf } from "./text_runs"
import { spacing } from "./auto_layout"
import { readPublication, reviewColor, sourceKey, type ColorSource, type PublishedColor } from "./shared_colors"
import { connectStyles, libraryKey, type LibrarySource, type Publication } from "./workspace_styles"

export type Theme="light"|"dark"
export type StyleKind="color"|"number"|"typography"|"effects"
type Shadow={type:EffectKind,x:number,y:number,blur:number,color:string,visible:boolean}
export type StyleValue=string|number|Omit<CharacterStyle,"color">|Shadow[]
export type Style={id:string,name:string,kind:StyleKind,light:StyleValue,dark:StyleValue,source?:ColorSource|LibrarySource}
export type Library={theme:Theme,entries:Style[]}
export type Link={styleId:string,path:string[]}
type Field={label:string,kind:StyleKind,path:string[],value:StyleValue,min?:number,max?:number}
export type StyleAction=
  | {action:"connect",publication:Publication,selected?:string[]}
  | {action:"receive",color:PublishedColor,expected?:string}
  | {action:"localize",id:string}
  | {action:"theme",theme:Theme}
  | {action:"new",kind:StyleKind,name:string}
  | {action:"create",name:string,field:string}
  | {action:"bind",id:string,field:string}
  | {action:"detach",field:string}
  | {action:"delete",id:string}
  | {action:"rename",id:string,name:string}
  | {action:"value",id:string,theme:Theme,value:StyleValue}

function check(ok:unknown):asserts ok {
  if (!ok) throw new Error("Invalid style or incompatible property.")
}
function typography(style:CharacterStyle) {
  const {color,...value}=readStyle(style)
  return value
}
function fields(item:Item) {
  const result:Field[]=[]
  if (item.type==="text")
    result.push({label:"Typography",path:["typography"],kind:"typography",value:typography(item.runs?.[0] ?? item)})
  if (item.type==="vector")
    result.push({label:"Effects",path:["effects"],kind:"effects",value:effects(appearance(item)).map(
      ({type,x,y,blur,visible,color})=>({type,x,y,blur,visible,color:color.toRgbaString()}))})
  for (const {label,path,value,min,max} of overrideFields(item)) {
    if (typeof value==="number") result.push({label,path,value,kind:"number",min,max})
    if (typeof value==="string" && path.at(-1)==="color") result.push({label,path,value,kind:"color"})
  }
  if (item.type==="frame" && item.layout) for (const key of spacing)
    result.push({label:key==="gap"?"Gap":"Padding "+key,path:["layout",key],kind:"number",value:item.layout[key],min:0,max:1e6})
  return result
}
const samePath=(a:string[],b:string[])=>a.length===b.length && a.every((k,i)=>b[i]===k)
export function styleFields(items:Item[]) {
  const lists=items.map(fields)
  return (lists[0] ?? []).flatMap(field=>{
    const targets=lists.map(list=>list.find(f=>f.label===field.label && f.kind===field.kind))
    if (targets.some(t=>!t)) return []
    const links=items.map((item,i)=>item.links?.find(l=>samePath(l.path,targets[i]!.path))?.styleId)
    return [{...field,targets:targets as Field[],linked:links.every(id=>id===links[0])?links[0]:undefined,any:links.some(Boolean)}]
  })
}

function validateValue(kind:StyleKind,value:StyleValue) {
  if (kind==="color") {check(typeof value==="string"); readColor(value)}
  else if (kind==="number") check(Number.isFinite(value))
  else if (kind==="typography") {check(value && typeof value==="object" && !Array.isArray(value));readStyle(value)}
  else {
    check(kind==="effects" && Array.isArray(value))
    for (const e of value) {
      check(e && ["shadow","inner","blur"].includes(e.type) && typeof e.color==="string" &&
        typeof e.visible==="boolean" && [e.x,e.y,e.blur].every(Number.isFinite) && e.blur>=0)
      readColor(e.color)
    }
  }
}

function compatible(field:Field,style:Style) {
  return style.kind===field.kind && [style.light,style.dark].every(n=>typeof n!=="number" ||
    n>=(field.min ?? -Infinity) && n<=(field.max ?? Infinity))
}

export function validateLibrary(doc:MagentaDocument) {
  const library=doc.library
  const entries=new Map<string,Style>()
  if (library!==undefined) {
    check(library && ["light","dark"].includes(library.theme) && Array.isArray(library.entries))
    const names=new Set<string>(),sources=new Set<string>()
    for (const style of library.entries) {
      check(style && typeof style.id==="string" && /^[a-zA-Z0-9_-]{1,128}$/.test(style.id) && !entries.has(style.id))
      check(typeof style.name==="string" && style.name.trim() && style.name.length<=120)
      const name=style.kind+"/"+style.name.trim()
      if (names.has(name)) throw new Error("Choose a unique name for this style.")
      names.add(name)
      if (style.source!==undefined) {
        check(style.source && typeof style.source==="object")
        let key:string
        if ("libraryId" in style.source) {
          key=libraryKey(style.source)
        } else {
          check(style.kind==="color" && style.source.documentId!==doc.id)
          key=sourceKey(style.source)
        }
        check(!sources.has(key))
        sources.add(key)
      }
      validateValue(style.kind,style.light)
      validateValue(style.kind,style.dark)
      entries.set(style.id,style)
    }
  }
  for (const page of scenes(doc)) for (const item of page.objects) {
    if (item.links===undefined) continue
    check(Array.isArray(item.links) && item.links.length)
    const available=fields(item)
    const seen=new Set<Field>()
    for (const link of item.links) {
      check(link && Array.isArray(link.path))
      const field=available.find(f=>samePath(f.path,link.path))
      const style=entries.get(link.styleId)
      check(field && style && !seen.has(field) && compatible(field,style))
      seen.add(field)
    }
  }
}

function apply(item:Item,path:string[],value:StyleValue) {
  const [key,property]=path
  if (key==="layout" && item.type==="frame" && item.layout)
    item.layout={...item.layout,[property]:value}
  if (item.type==="vector") {
    if (key==="layer") item.appearance=patchPaint(item,[{path,value:value as string|number}])
    if (key==="effects" && Array.isArray(value)) {
      const stack=appearance(item),old=effects(stack)
      item.appearance=new Appearance([...layers(stack),...value.map((e,i)=>new Effect({
        id:old[i]?.id ?? newId(),type:e.type,x:e.x,y:e.y,blur:e.blur,visible:e.visible,color:readColor(e.color)
      }))])
    }
  }
  if (item.type==="frame" && key==="color") item.color=String(value)
  if (item.type==="text") {
    const patch=key==="typography"?typography(value as CharacterStyle):{[key]:value}
    Object.assign(item,patch)
    item.runs=item.runs?.map(run=>({...run,...patch}))
  }
}

function unlink(item:Item,keep:(link:Link)=>boolean) {
  if (!item.links) return
  const next=item.links.filter(keep)
  if (next.length) item.links=next
  else delete item.links
}

// A direct edit becomes a local value. Removing a layer or a gradient
// stop also releases its binding. Other overrides remain independent.
export function reconcileStyles(doc:MagentaDocument) {
  if (!doc.library) return
  const {entries,theme}=doc.library
  const styles=new Map(entries.map(style=>[style.id,style]))
  for (const item of doc.objects) {
    if (!item.links) continue
    const available=fields(item)
    unlink(item,link=>{
      const target=available.find(f=>samePath(f.path,link.path))
      const style=styles.get(link.styleId)
      if (!target || !style) return false
      const value=style[theme]
      if (style.kind==="color") {
        const color=readColor(String(value)).toRgbaString()
        if (item.type==="text") return runsOf(item).every(run=>!!run.color && readColor(run.color).toRgbaString()===color)
        return color===readColor(String(target.value)).toRgbaString()
      }
      if (style.kind==="number") {
        if (item.type==="text") return runsOf(item).every(run=>run[link.path[0] as keyof CharacterStyle]===value)
        return value===target.value
      }
      if (style.kind==="typography") {
        const font=typography(value as CharacterStyle)
        return item.type==="text" && runsOf(item).every(run=>
          Object.entries(font).every(([key,v])=>item.links!.some(l=>l.path[0]===key) ||
            run[key as keyof CharacterStyle]===v))
      }
      if (!Array.isArray(value) || !Array.isArray(target.value) || value.length!==target.value.length || item.type!=="vector") return false
      const stack=effects(appearance(item))
      return value.every((effect,i)=>Object.entries(effect).every(([key,v])=>{
        if (item.links!.some(l=>samePath(l.path,["layer",stack[i].id,key]))) return true
        const actual=stack[i]
        if (key==="color") return actual.color.toRgbaString()===readColor(String(v)).toRgbaString()
        return actual[key as Exclude<keyof Shadow,"color">]===v
      }))
    })
  }
}

export function editStyles(doc:MagentaDocument,items:Item[],cmd:StyleAction,reflow?:Reflow) {
  const library=doc.library ??= {theme:"light",entries:[]}
  const entry="id" in cmd ? library.entries.find(s=>s.id===cmd.id) : undefined
  if ("id" in cmd) check(entry)
  if (cmd.action==="localize") {
    check(entry?.source)
    delete entry.source
    return
  }
  if (entry?.source && (cmd.action==="rename" || cmd.action==="value"))
    throw Error("Make the shared style local before editing it.")
  const connected=cmd.action==="connect" ? connectStyles(library.entries,cmd.publication,cmd.selected,library.theme) : undefined
  let updated=entry
  if (cmd.action==="receive") {
    const color=readPublication(cmd.color)
    const {previous,unchanged}=reviewColor(doc.id,library.entries,color)
    if (previous?.source?.snapshot!==cmd.expected) throw Error("Review the changed color again.")
    if (unchanged) return
    const {name,light,dark,source}=color
    if (!previous) {
      library.entries.push({id:newId(),kind:"color",name,light,dark,source})
      validateLibrary(doc)
      return
    }
    Object.assign(previous,{name,light,dark,source})
    updated=previous
  }
  if (cmd.action==="new") {
    const initial:Record<StyleKind,StyleValue>={
      color:"#ed007c",number:8,
      typography:{family:"Inter",size:16,leading:140,tracking:0,bold:false},
      effects:[{type:"shadow",x:0,y:4,blur:8,visible:true,color:"rgba(0,0,0,0.25)"}]
    }
    const value=initial[cmd.kind]
    library.entries.push({id:newId(),name:cmd.name.trim(),kind:cmd.kind,light:value,dark:structuredClone(value)})
    validateLibrary(doc)
    return
  }
  if (cmd.action==="theme") library.theme=cmd.theme
  if (cmd.action==="rename") entry!.name=cmd.name.trim()
  if (cmd.action==="value") entry![cmd.theme]=structuredClone(cmd.value)
  if (cmd.action==="delete") {
    library.entries=library.entries.filter(s=>s!==entry)
    for (const page of scenes(doc)) for (const item of page.objects) unlink(item,l=>l.styleId!==cmd.id)
  }
  if ("field" in cmd) {
    const field=styleFields(items).find(f=>f.label===cmd.field)
    check(field)
    if (cmd.action==="create") {
      updated={id:newId(),name:cmd.name.trim(),kind:field.kind,light:structuredClone(field.value),dark:structuredClone(field.value)}
      library.entries.push(updated)
    }
    items.forEach((item,i)=>{
      const path=field.targets[i].path
      unlink(item,l=>!samePath(l.path,path))
      if (cmd.action!=="detach") item.links=[...item.links ?? [],{styleId:updated!.id,path}]
    })
  }
  validateLibrary(doc)
  if (cmd.action==="rename" || cmd.action==="delete" || cmd.action==="detach" ||
      cmd.action==="value" && cmd.theme!==library.theme) return
  const entries=new Map(library.entries.map(s=>[s.id,s]))
  const changed=new Set<Item>()
  const selection=new Set(items)
  for (const page of scenes(doc)) for (const item of page.objects) {
    if (!item.links || cmd.action!=="theme" && !item.links.some(l=>connected ? connected.has(l.styleId) : l.styleId===updated?.id)) continue
    if ("field" in cmd && !selection.has(item)) continue
    // Apply compound styles first so explicit variables take precedence.
    for (const compound of [true,false]) for (const link of item.links) {
      const style=entries.get(link.styleId)!
      if (compound===(style.kind==="typography" || style.kind==="effects"))
        apply(item,link.path,style[library.theme])
    }
    if (item.type==="text") reflow?.(item)
    if (item.type==="vector") {
      const current=fields(item)
      unlink(item,link=>current.some(f=>samePath(f.path,link.path)))
    }
    changed.add(item)
  }
  return changed
}
