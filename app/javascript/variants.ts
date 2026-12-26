import { Point } from "@agasyanc/palka/geometry"
import { definitions, detachedChildren, type Definition } from "./components"
import { newId, type GroupObject, type MagentaDocument } from "./document"
import { subtree } from "./frames"
import { layerState } from "./layers"
import { blockCorners } from "./images"

export type VariantProperty={id:string,name:string,value:string}
export type Variant={setId:string,name:string,properties:VariantProperty[]}
export type VariantEdit="combine"|"add"|"states"|"name"|"property"|"value"|"addProperty"|"removeProperty"|"leave"

function label(s:string) { return typeof s==="string" && s.trim()===s && s.length>0 && s.length<=120 }
function identifier(s:string) { return typeof s==="string" && /^[a-zA-Z0-9_-]{1,128}$/.test(s) }

export function validateVariants(sources:Iterable<Definition>) {
  const sets=new Map<string,{schema:string,values:Set<string>}>()
  for (const {group} of sources) {
    const v=group.variant
    if (v===undefined) continue
    if (!v || !identifier(v.setId) || !label(v.name) || !Array.isArray(v.properties) ||
        !v.properties.length || !v.properties.every(p=>p && identifier(p.id) && label(p.name) && label(p.value)))
      throw new Error("Enter a name and a value for each variant property (1–120 characters).")
    const names=new Set(v.properties.map(p=>p.name))
    const ids=new Set(v.properties.map(p=>p.id))
    if (Math.min(names.size,ids.size)!==v.properties.length) throw new Error("Each property needs a unique name.")
    const schema=JSON.stringify([v.name,v.properties.map(p=>[p.id,p.name])])
    const set=sets.get(v.setId) ?? {schema,values:new Set<string>()}
    if (set.schema!==schema) throw new Error("Variants in one set must share the same properties.")
    const values=JSON.stringify(v.properties.map(p=>p.value))
    if (set.values.has(values)) throw new Error("This combination of variant values already exists.")
    set.values.add(values)
    sets.set(v.setId,set)
  }
}

export function variantTitle(group:GroupObject) {
  const v=group.variant
  return v ? v.name+" · "+v.properties.map(p=>p.value).join(" / ") : group.name
}

export function members(sources:Map<string,Definition>,group:GroupObject) {
  return [...sources.values()].filter(d=>group.variant && d.group.variant?.setId===group.variant.setId)
}

// Sparse sets can omit combinations. Prefer the closest available match
// and break ties in document order, consistently across collaborators.
export function variantOptions(current:Variant,choices:GroupObject[],index:number) {
  const best=new Map<string,{id:string,changes:string[]}>()
  for (const group of choices) {
    const props=group.variant!.properties
    const value=props[index].value
    const changes=props.filter((p,i)=>i!==index && p.value!==current.properties[i].value).map(p=>p.name+" "+p.value)
    if (!best.has(value) || best.get(value)!.changes.length>changes.length) best.set(value,{id:group.id,changes})
  }
  return [...best].map(([value,{id,changes}])=>({value:id,label:[value,...changes].join(" · ")}))
}

const states=["Default","Hover","Pressed","Disabled"]

export function editVariants(doc:MagentaDocument,groups:GroupObject[],action:VariantEdit,text="",index=0) {
  const group=groups[0]
  const sources=definitions(doc)
  const source=sources.get(group.id)!
  const set=members(sources,group)
  const v=group.variant
  if (action==="combine") {
    if (groups.length<2 || groups.some(g=>g.variant)) return
    const setId=newId(),id=newId(),used=new Set<string>()
    for (const [i,item] of groups.entries()) {
      let value=item.name.trim()
      if (used.has(value)) {
        let n=i+1
        while (used.has("State "+n)) n++
        value="State "+n
      }
      used.add(value)
      item.variant={setId,name:group.name.trim(),properties:[{id,name:"State",value}]}
    }
    return group
  }
  if (groups.length!==1) return
  if (action==="add" || action==="states") {
    if (action==="states" && v) return
    const original=group.variant ??= {setId:newId(),name:group.name.trim(),properties:[{id:newId(),name:"State",value:"Default"}]}
    const existing=v ? set.map(d=>d.group) : [group]
    // Prefer a missing combination at the current size/style.
    const matching=existing.filter(g=>original.properties.every((p,i)=>!i || g.variant!.properties[i].value===p.value))
    const used=new Set(matching.map(g=>g.variant!.properties[0].value))
    const missing=existing.map(g=>g.variant!.properties[0].value).find(value=>!used.has(value))
    const options=original.properties[0].name==="State" ? states.filter(s=>!used.has(s)) : []
    let n=2
    while (used.has("Value "+n)) n++
    let right=group.center.x+group.width/2
    for (const member of set) if (member.page===source.page) right=Math.max(right,member.group.center.x+member.group.width/2)
    let selected=group
    for (const value of action==="states" ? options : [missing ?? options[0] ?? "Value "+n]) {
      const variant=structuredClone(original)
      variant.properties[0].value=value
      const copy:GroupObject={...group,id:newId(),variant,name:value,
        center:new Point(right+48+group.width/2,group.center.y)}
      doc.objects.push(copy,...detachedChildren(doc,source,copy))
      right+=group.width+48
      selected=copy
    }
    return action==="states" ? group : selected
  }
  if (!v) return
  if (action==="leave") { delete group.variant; return group }
  if (!v.properties[index]) return
  if (action==="value") { v.properties[index].value=text.trim();return group }
  const pages=new Map([...new Set(set.map(d=>d.page))].map(page=>[page,layerState(page.objects)]))
  if (set.some(d=>!pages.get(d.page)!.editable(d.group)))
    throw new Error("Unlock and show all originals before editing the set.")
  const id=newId()
  const names=new Set(v.properties.map(p=>p.name))
  let name="Size",n=2
  while (names.has(name)) name="Property "+n++
  for (const {group:member} of set) {
    const variant=member.variant!
    if (action==="name") variant.name=text.trim()
    if (action==="property") variant.properties[index].name=text.trim()
    if (action==="addProperty") variant.properties.push({id,name,value:"Default"})
    if (action==="removeProperty" && variant.properties.length>1) variant.properties.splice(index,1)
  }
  return group
}

// IDs differ between originals. Match each layer within its parent using
// type, explicit name and sibling occurrence, never an unrelated subtree.
function layerPaths(source:Definition) {
  const paths=new Map<string,string>([[source.group.id,""]])
  const counts=new Map<string,number>()
  for (const item of subtree(source.page.objects,[source.group])) {
    if (item===source.group) continue
    const key=paths.get(item.parentId!)!+JSON.stringify([item.type,item.layerName ?? (item.type==="group" || item.type==="frame" ? item.name : "")])
    const n=counts.get(key) ?? 0
    counts.set(key,n+1)
    paths.set(item.id,key+"#"+n)
  }
  paths.delete(source.group.id)
  return paths
}

export function switchVariant(instance:GroupObject,from:Definition,to:Definition) {
  if (instance.overrides) {
    const before=layerPaths(from)
    const after=new Map([...layerPaths(to)].map(([id,path])=>[path,id]))
    const changes=instance.overrides.flatMap(o=>{
      const target=after.get(before.get(o.target)!)
      return target ? [{...o,target}] : []
    })
    if (changes.length) instance.overrides=changes
    else delete instance.overrides
  }
  const corner=blockCorners(instance)[0].p
  if (Math.abs(instance.width-from.group.width)<1e-6) instance.width=to.group.width
  if (Math.abs(instance.height-from.group.height)<1e-6) instance.height=to.group.height
  instance.center=instance.center.add(corner.subtract(blockCorners(instance)[0].p))
}
