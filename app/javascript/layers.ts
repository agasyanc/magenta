import { container, childrenOf, orderFrames, type Item } from "./frames"

export type LayerFlags = { compositeOpacity?:number, links?:import("./styles").Link[], sizing?:import("./auto_layout").Sizing, constraints?:import("./constraints").Constraints, hidden?:boolean, locked?:boolean, layerName?:string }
export type Drop = "above" | "below" | "inside" | "root"
export type LayerChange =
  | {action:"rename",id:string,name:string}
  | {action:"hidden"|"locked",id:string}
  | {action:"move",ids:string[],target:string,drop:Drop}

export function layerName(item:Item) {
  if (container(item)) return item.name
  return item.layerName || (item.type==="text" ? item.text.trim().slice(0,60) || "Text" :
    item.type==="vector" ? item.primitive ? item.primitive.kind[0].toUpperCase()+item.primitive.kind.slice(1) : "Path" : "Image")
}

// Frame ancestors precede their children. Never overwrite local flags with
// inherited ones, so unlocking a frame restores the children's own settings.
export function layerState(items:Item[]) {
  const hidden = new Set<string>(), locked = new Set<string>()
  for (const item of items) {
    if (item.hidden || item.parentId && hidden.has(item.parentId)) hidden.add(item.id)
    if (item.locked || item.parentId && locked.has(item.parentId)) locked.add(item.id)
  }
  const editable = (item:Item)=>!hidden.has(item.id) && !locked.has(item.id)
  return {hidden,locked,editable,filter:(items:Item[])=>hidden.size || locked.size ? items.filter(editable) : items}
}

export function layerRows(items:Item[],collapsed:Set<string>,search:string) {
  const groups = childrenOf(items)
  const state = layerState(items)
  const query = search.trim().toLowerCase()
  const matches = new Set<string>()
  if (query) for (let i=items.length-1;i>=0;i--) {
    const item = items[i]
    if (matches.has(item.id) || layerName(item).toLowerCase().includes(query)) {
      matches.add(item.id)
      if (item.parentId) matches.add(item.parentId)
    }
  }
  const rows:{item:Item,depth:number,branch:boolean,expanded:boolean,hidden:boolean,locked:boolean}[] = []
  function visit(parent?:string,depth=0) {
    const siblings = groups.get(parent) ?? []
    for (let i=siblings.length-1;i>=0;i--) {
      const item = siblings[i]
      if (query && !matches.has(item.id)) continue
      const expanded = !!query || !collapsed.has(item.id)
      rows.push({item,depth,branch:groups.has(item.id),expanded,
        hidden:state.hidden.has(item.id),locked:state.locked.has(item.id)})
      if (expanded && container(item)) visit(item.id,depth+1)
    }
  }
  visit()
  return rows
}

// The tree shows frontmost siblings first. Resolve the insertion against
// sibling order, then normalize the entire moved subtree in paint order.
export function moveLayers(items:Item[],ids:string[],target:string,drop:Drop) {
  const selected = new Set(ids)
  const state = layerState(items)
  const roots:Item[] = []
  const moving = new Set<string>()
  for (const item of items) {
    if (item.parentId && moving.has(item.parentId)) moving.add(item.id)
    else if (selected.has(item.id)) {
      if (!state.editable(item)) return
      roots.push(item)
      moving.add(item.id)
    }
  }
  if (!roots.length || moving.has(target)) return
  const destination = items.find(item=>item.id===target)
  if (drop!=="root" && (!destination || drop==="inside" && !container(destination))) return
  const parent = drop==="root" ? undefined : drop==="inside" ? target : destination?.parentId
  if (parent && (state.locked.has(parent) || state.hidden.has(parent))) return
  const rest = items.filter(item=>!moving.has(item.id))
  const at = destination && (drop==="above" || drop==="below") ?
    rest.indexOf(destination)+(drop==="above" ? 1 : 0) : rest.length
  const moved = items.filter(item=>moving.has(item.id))
  const old = roots.map(item=>item.parentId)
  for (const item of roots) item.parentId=parent
  try {
    return orderFrames(rest.slice(0,at).concat(moved,rest.slice(at)))
  } catch {
    // The target may be a valid frame but exceed the file nesting limit.
    roots.forEach((item,i)=>item.parentId=old[i])
  }
}
