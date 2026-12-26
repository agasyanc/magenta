import { validateVariants } from "./variants"
import { checkOverrides, resolveItems, type Reflow } from "./overrides"
import { validateTracks } from "./animation"
import type { Canvas } from "canvaskit-wasm"
import type { Point } from "@agasyanc/palka/geometry"
import { scenes, newId, duplicateVector, type GroupObject, type MagentaDocument, type Scene } from "./document"
import { childrenOf, followFrames, orderFrames, subtree, type Item } from "./frames"

export type Definition = {page:Scene,group:GroupObject}
export function definitions(doc:MagentaDocument) {
  const sources=new Map<string,Definition>()
  for (const page of scenes(doc)) for (const group of page.objects)
    if (group.type==="group" && group.component) sources.set(group.id,{page,group})
  return sources
}

// Each slot has a default and may have alternatives on different instances.
// Bound the largest expansion per slot without materializing the tree.
type Slots=Map<string,Set<string>>
function validateGraph(graph:Map<string,Slots>,sizes:Map<string,number>) {
  const active=new Set<string>()
  const memo=new Map<string,{depth:number,size:number}>()
  function visit(id:string):{depth:number,size:number} {
    if (active.has(id)) throw new Error("A component cannot contain itself.")
    if (active.size>=32) throw new Error("Component nesting exceeds 32 levels.")
    const cached=memo.get(id)
    if (cached) return cached
    active.add(id)
    let depth=1,size=sizes.get(id) ?? 0
    for (const choices of graph.get(id)?.values() ?? []) {
      let largest=0
      for (const child of choices) {
        const branch=visit(child)
        depth=Math.max(depth,1+branch.depth)
        largest=Math.max(largest,branch.size)
      }
      size+=largest
      if (depth>32 || size>100000) throw new Error("This component tree is too large.")
    }
    active.delete(id)
    memo.set(id,{depth,size})
    return {depth,size}
  }
  for (const id of graph.keys()) visit(id)
}

export function validateComponents(doc:MagentaDocument,previous?:()=>MagentaDocument,reflow?:Reflow,version=16) {
  const sources=definitions(doc)
  validateVariants(sources.values())
  const assets=new Set(doc.assets.map(a=>a.id))
  const targets=new Map<string,Map<string,Item>>()
  const graph=new Map<string,Slots>()
  const instances:GroupObject[]=[]
  const sizes=new Map<string,number>()
  for (const id of sources.keys()) {graph.set(id,new Map());targets.set(id,new Map())}
  // Resolve deletions first. A slot can disappear on a different page
  // from the instance containing a swap for that slot.
  if (previous) {
    let old:MagentaDocument|undefined
    let original:Map<string,Definition>|undefined
    for (const page of scenes(doc)) {
      const additions:Item[]=[]
      for (const item of page.objects) {
        if (item.type!=="group" || !item.instanceOf || sources.has(item.instanceOf)) continue
        old ??=previous()
        original ??=definitions(old)
        const source=original.get(item.instanceOf)
        if (!source) throw new Error("Missing component")
        additions.push(...portableItems(old,detachedChildren(old,source,item,reflow),reflow))
        delete item.overrides
        delete item.instanceOf
      }
      if (additions.length) page.objects=orderFrames(page.objects.concat(additions))
    }
  }
  for (const page of scenes(doc)) {
    const owners=new Map<string,string>(),leaves=new Set<string>()
    for (const item of page.objects) {
      if (item.parentId && leaves.has(item.parentId)) throw new Error("Instance children are read-only")
      const owner=item.parentId && owners.get(item.parentId)
      if (owner) {
        owners.set(item.id,owner)
        targets.get(owner)!.set(item.id,item)
        sizes.set(owner,(sizes.get(owner) ?? 0)+1)
      }
      if (item.type!=="group") continue
      if (item.component) {
        if (owner || item.instanceOf) throw new Error("Insert a linked instance instead of nesting an original.")
        owners.set(item.id,item.id)
      }
      if (!item.instanceOf) continue
      if (!sources.has(item.instanceOf)) throw new Error("Missing component")
      if (owner) {
        if (version<16) throw new Error("Nested instances require version 16")
        graph.get(owner)!.set(item.id,new Set([item.instanceOf]))
      }
      leaves.add(item.id)
      if (item.overrides) instances.push(item)
    }
  }
  for (const instance of instances)
    checkOverrides(instance,targets.get(instance.instanceOf!)!,assets,!!previous,sources)
  for (const instance of instances) {
    if (!instance.overrides) continue
    const kept=instance.overrides.filter(change=>{
      if (change.path[0]!=="instanceOf") return true
      let parent=instance
      const ids=[change.target,...change.path.slice(1)]
      for (const id of ids.slice(0,-1)) {
        const child=targets.get(parent.instanceOf!)?.get(id)
        if (child?.type!=="group" || !child.instanceOf) {
          if (previous) return false
          throw new Error("Invalid swap path")
        }
        parent=resolveItems([child],parent.overrides)[0] as GroupObject
      }
      const choices=graph.get(parent.instanceOf!)?.get(ids.at(-1)!)
      if (!choices) {
        if (previous) return false
        throw new Error("Invalid swap path")
      }
      choices.add(String(change.value))
      return true
    })
    if (!kept.length) delete instance.overrides
    else if (kept.length!==instance.overrides.length) instance.overrides=kept
  }
  validateGraph(graph,sizes)
}

export function instanceOf(group:GroupObject,center:Point,parentId?:string):GroupObject {
  const {name,width,height,rotation,shear,flipY}=group
  return {type:"group",id:newId(),instanceOf:group.id,parentId,name,center,width,height,rotation,shear,flipY}
}

// Map world-space artwork into the source basis, then into the instance.
// The source group's own transform keys belong to its placement on the page.
export function projectInstance(ctx:Canvas,source:GroupObject,target:GroupObject) {
  ctx.translate(target.center.x,target.center.y)
  ctx.rotate(target.rotation*180/Math.PI,0,0)
  ctx.concat([1,target.shear ?? 0,0,0,1,0,0,0,1])
  ctx.scale(target.width/source.width,target.height/source.height*(!!target.flipY===!!source.flipY ? 1 : -1))
  ctx.concat([1,-(source.shear ?? 0),0,0,1,0,0,0,1])
  ctx.rotate(-source.rotation*180/Math.PI,0,0)
  ctx.translate(-source.center.x,-source.center.y)
}

export function artwork({group,page}:Definition,instance?:GroupObject,reflow?:Reflow) {
  const items=resolveItems([...subtree(page.objects,[group])],instance?.overrides,reflow)
  items[0]={...group,parentId:undefined}
  return {items,children:childrenOf(items)}
}

// Materialize editable children only for detach and portable exports.
export function detachedChildren(doc:MagentaDocument,source:Definition,target:GroupObject,reflow?:Reflow) {
  // Nested references can point outside this subtree. Clone mutable
  // geometry locally, keeping referenced definitions in the parent file.
  const [,...originals]=artwork(source).items
  const root={...source.group}
  const copies=originals.map(item=>item.type==="vector" ?
    {...duplicateVector(item),id:item.id} : {...item})
  const items=resolveItems(copies,target.overrides,reflow)
  const follow=followFrames([root,...items],new Set([root]))
  Object.assign(root,target)
  follow()
  const ids=new Map([[source.group.id,target.id]])
  const assets=doc.assets.map(a=>a.id)
  for (const [index,item] of items.entries()) {
    const original=originals[index]
    ids.set(item.id,newId())
    item.id=ids.get(item.id)!
    item.parentId=ids.get(item.parentId!)!
    if (!item.tracks) continue
    // Absolute position keys must move with their anchors. Source keys are
    // immutable and compiled for a different owner.
    const delta=new Map<string|undefined,Point>()
    if (item.type==="vector" && original.type==="vector") {
      item.paths.forEach((path,i)=>path.nodes.forEach((node,j)=>
        delta.set(node.id,node.p.subtract(original.paths[i].nodes[j].p))))
    } else if (item.type!=="vector" && original.type!=="vector") {
      delta.set(undefined,item.center.subtract(original.center))
    }
    const tracks=item.tracks.map(track=>{
      const {path,keys}=track
      const axis=path.at(-1)
      const offset=path[0]==="center" ? delta.get(undefined) :
        path[0]==="node" && path[2]==="p" ? delta.get(path[1]) : undefined
      if (!offset || (axis!=="x" && axis!=="y")) return track
      return {path,keys:keys.map(key=>({...key,value:Number(key.value)+offset[axis]}))}
    })
    item.tracks=validateTracks(item,tracks,assets)
  }
  for (const item of items) if (item.type==="group" && item.maskId) item.maskId=ids.get(item.maskId)!
  if (source.group.maskId) {
    target.maskId=ids.get(source.group.maskId)!
    target.maskInverted=source.group.maskInverted
  }
  return items
}

export function portableItems(doc:MagentaDocument,items:Item[],reflow?:Reflow) {
  if (!items.some(i=>i.type==="group" && (i.instanceOf || i.component))) return items
  const sources=definitions(doc)
  function expand(item:Item):Item[] {
    if (item.type!=="group") return [item]
    const root={...item,component:undefined,variant:undefined,instanceOf:undefined}
    if (!item.instanceOf) return [root]
    const children=detachedChildren(doc,sources.get(item.instanceOf)!,root,reflow)
    delete root.overrides
    return [root,...children.flatMap(expand)]
  }
  return items.flatMap(expand)
}
