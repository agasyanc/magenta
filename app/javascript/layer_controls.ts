import { effectNames } from "./vector_effects"
import { Button, Input, Toggle, Select } from "@agasyanc/palka/ui"
import type { createEditor } from "./editor"
import { layerName, layerRows, type Drop } from "./layers"

const paths = {
  layers:"M2 7 12 2 22 7 12 12Z M2 12 12 17 22 12 M2 17 12 22 22 17",
  component:"M12 2L22 12L12 22L2 12ZM7 7L17 17M7 17L17 7",
  instance:"M12 2L22 12L12 22L2 12Z",
  mask:"M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18ZM12 3V21M15 5V19M18 7V17",
  boolean:"M3 3H15V9H21V21H9V15H3Z M9 15V9H15V15Z",
  group:"M3 3H16V8H21V21H8V16H3Z M8 16V8H16",
  vector:"M4 16 C5 4 19 20 20 8 M2 16h4v4H2Z M18 4h4v4h-4Z",
  text:"M4 7V4H20V7 M12 4V20 M8 20H16",
  frame:"M3 7H21 M3 17H21 M7 3V21 M17 3V21",
  image:"M3 4H21V20H3Z M3 17 9 11 14 16 17 13 21 17 M16 8h1v1h-1Z",
  open:"M6 9 12 15 18 9", closed:"M9 6 15 12 9 18",
  visible:"M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
  hidden:"M3 3 21 21 M5 8 2 12Q8 21 15 18 M9 5Q17 3 22 12L19 16",
  locked:"M5 10H19V21H5Z M8 10V7a4 4 0 1 1 8 0V10 M12 14V17",
  unlocked:"M5 10H19V21H5Z M8 10V7a4 4 0 1 1 8 0 M12 14V17",
  close:"M6 6 18 18 M6 18 18 6"
}
function icon(key:keyof typeof paths) {
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg")
  const path=document.createElementNS(svg.namespaceURI,"path")
  path.setAttribute("d",paths[key])
  svg.append(path)
  svg.setAttribute("viewBox","0 0 24 24")
  svg.setAttribute("aria-hidden","true")
  return svg
}
function symbol(el:HTMLButtonElement,key:keyof typeof paths,label:string) {
  el.title=label
  el.setAttribute("aria-label",label)
  el.replaceChildren(icon(key))
  return el
}

const height=32
export function bindLayers(editor:ReturnType<typeof createEditor>,openOverrides:()=>void) {
  const panel=document.createElement("aside")
  panel.id="layers"
  panel.hidden=true
  panel.setAttribute("aria-label","Layers")
  const toggle=new Toggle({label:"Layers",onChange:show})
  const trigger=symbol(toggle.element,"layers","Layers")
  trigger.id="layers-toggle"
  trigger.setAttribute("aria-controls",panel.id)
  document.querySelector("#pages")!.after(trigger)
  const header=document.createElement("header")
  const count=document.createElement("small")
  const close=new Button({label:"Close layers",onClick:()=>show(false)})
  header.append("Layers",count,symbol(close.element,"close","Close layers"))
  const actions=document.createElement("div")
  actions.className="layer-actions"
  const group=new Button({label:"Group",onClick:()=>editor.groupSelection("group")})
  const ungroup=new Button({label:"Ungroup",onClick:()=>editor.groupSelection("unframe")})
  group.element.title="Group (Ctrl/⌘ G)"
  ungroup.element.title="Ungroup or unframe (Ctrl/⌘ Shift G)"
  const create=new Button({label:"Component",onClick:()=>editor.componentAction("create")})
  create.element.title="Create component (Ctrl/⌘ Alt K)"
  actions.append(group.element,ungroup.element,create.element)
  const library=document.createElement("div")
  library.className="layer-actions component-library"
  const picker=new Select<string>({label:"Components",hideLabel:true})
  const insert=new Button({label:"Insert",onClick:()=>editor.componentAction("insert",picker.value ?? undefined)})
  insert.element.title="Insert linked instance"
  const swap=new Button({label:"Swap",onClick:()=>editor.componentAction("swap",picker.value ?? undefined)})
  swap.element.title="Swap component. Only variants in the same set keep matching overrides."
  library.append(picker.root,insert.element,swap.element)
  const variants=document.createElement("div")
  variants.className="layer-actions"
  const editVariants=new Button({label:"Variants",onClick:openOverrides})
  variants.append(editVariants.element)
  const links=document.createElement("div")
  links.className="layer-actions"
  let sourceId:string|undefined
  const source=new Button({label:"Go to original",onClick:()=>{if (sourceId) editor.goToComponent(sourceId)}})
  const detach=new Button({label:"Detach",onClick:()=>editor.componentAction("detach")})
  detach.element.title="Detach instance (Ctrl/⌘ Alt B)"
  const overrides=new Button({label:"Overrides",onClick:openOverrides})
  links.append(source.element,overrides.element,detach.element)
  const back=new Button({label:"Exit group",onClick:()=>editor.exitGroup()}).element
  back.id="isolation"
  back.hidden=true
  document.body.append(back)
  const search=new Input({label:"Find layers",hideLabel:true,placeholder:"Find layers",onPreview:()=>rebuild(),onCancel:()=>rebuild()})
  const list=document.createElement("div")
  list.className="layer-scroll"
  list.setAttribute("role","tree")
  list.setAttribute("aria-multiselectable","true")
  list.setAttribute("aria-label","Layers on this page")
  const content=document.createElement("div")
  list.append(content)
  const root=document.createElement("div")
  root.className="layer-root"
  const hint="Double-click a name to rename"
  root.textContent=hint
  panel.append(header,actions,library,variants,links,search.root,list,root)
  document.body.append(panel)
  let revision=-1,page="",session:object|undefined,anchor=""
  let selected=new Set<string>()
  let groupIds=new Set<string>()
  let maskIds=new Set<string>()
  let rows:ReturnType<typeof layerRows>=[]
  let collapsed=new Set<string>()
  const views=new WeakMap<object,Map<string,Set<string>>>()
  let dragging:string[]|undefined
  let indicator:HTMLElement|undefined
  let renaming:Input|undefined

  function show(open:boolean) {
    toggle.pressed=open
    panel.hidden=!open
    if (open) {revision=-1;sync()}
    else {finishDrag();rows=[];content.replaceChildren()}
  }
  function rebuild(top=0) {
    const items=editor.layerItems()
    groupIds=new Set(items.filter(item=>item.type==="group").map(item=>item.id))
    maskIds=new Set(items.flatMap(item=>item.type==="group" && item.maskId ? [item.maskId] : []))
    rows=layerRows(items,collapsed,search.value)
    count.textContent=String(rows.length)
    content.style.height=Math.max(1,rows.length)*height+"px"
    list.scrollTop=top
    paint()
  }
  function pick(index:number,e:MouseEvent) {
    const {item,hidden,locked}=rows[index]
    if (hidden || locked) return
    const id=item.id
    const from=rows.findIndex(row=>row.item.id===anchor)
    if (e.shiftKey && from>=0) {
      editor.selectLayers(rows.slice(Math.min(from,index),Math.max(from,index)+1).map(row=>row.item.id))
    } else {
      anchor=id
      const next=new Set(e.ctrlKey || e.metaKey ? selected : [])
      if (next.has(id)) next.delete(id)
      else next.add(id)
      editor.selectLayers([...next])
    }
    // Update the component picker before the next input event. A delayed
    // selection refresh could otherwise overwrite a new Swap choice.
    sync()
  }
  function rename(index:number,button:HTMLButtonElement) {
    const {item,locked}=rows[index]
    if (locked || renaming) return
    const field=new Input({label:"Layer name",hideLabel:true,value:layerName(item),
      onCommit:name=>finish(name),onCancel:()=>finish()})
    function finish(name?:string) {
      if (renaming!==field) return
      renaming=undefined
      field.destroy()
      if (name) editor.updateLayer({action:"rename",id:item.id,name})
      paint()
    }
    renaming=field
    field.element.maxLength=120
    button.replaceWith(field.root)
    field.focus()
    field.element.select()
  }
  function paint() {
    if (panel.hidden || renaming) return
    if (!rows.length) {
      content.textContent=search.value ? "No matching layers" : "Draw to add a layer"
      return
    }
    const start=Math.max(0,Math.floor(list.scrollTop/height)-5)
    const end=Math.min(rows.length,Math.ceil((list.scrollTop+list.clientHeight)/height)+5)
    const nodes=document.createDocumentFragment()
    for (let i=start;i<end;i++) {
      const {item,depth,branch,expanded,hidden,locked}=rows[i]
      const {id}=item
      const row=document.createElement("div")
      row.className="layer-row"
      row.dataset.id=id
      row.dataset.index=String(i)
      row.style.top=i*height+"px"
      row.style.paddingLeft=Math.min(depth,6)*13+4+"px"
      row.setAttribute("role","treeitem")
      row.setAttribute("aria-level",String(depth+1))
      row.setAttribute("aria-selected",String(selected.has(id)))
      row.classList.toggle("muted",hidden || locked)
      row.draggable=!locked && !hidden && !search.value
      if (branch) {
        row.setAttribute("aria-expanded",String(expanded))
        const action=expanded ? "Collapse" : "Expand"
        const fold=new Button({label:action,disabled:!!search.value,onClick:()=>{
          const top=list.scrollTop
          if (expanded) collapsed.add(id)
          else collapsed.delete(id)
          rebuild(top)
        }})
        row.append(symbol(fold.element,expanded?"open":"closed",action))
      } else row.append(document.createElement("i"))
      const title=new Button({label:layerName(item),onClick:e=>pick(i,e)}).element
      title.classList.add("layer-name")
      title.title=layerName(item)
      title.ondblclick=()=>rename(i,title)
      title.onkeydown=e=>{
        if (e.key==="F2") {e.preventDefault();rename(i,title)}
      }
      const kind=item.type==="group" && item.component ? "component" :
        item.type==="group" && item.instanceOf ? "instance" : item.type
      row.dataset.kind=kind
      if (kind==="component" || kind==="instance") title.title=kind+" · "+title.title
      if (maskIds.has(id)) title.title="Alpha mask · "+title.title
      const operation=item.type==="group" && (item.operation || item.vectorEffect && effectNames[item.vectorEffect.kind])
      if (operation) title.title=operation+" · "+title.title
      row.append(icon(maskIds.has(id) ? "mask" : operation ? "boolean" : kind),title)
      for (const action of ["locked","hidden"] as const) {
        const on=action==="locked" ? locked : hidden
        const label=action==="locked" ? on?"Unlock":"Lock" : on?"Show":"Hide"
        const inherited=action==="locked" ? locked && !item.locked : hidden && !item.hidden
        const control=new Button({label,disabled:inherited,onClick:()=>editor.updateLayer({action,id})})
        const parent=item.parentId && groupIds.has(item.parentId) ? "group" : "frame"
        row.append(symbol(control.element,on?action:action==="locked"?"unlocked":"visible",inherited?"Inherited from "+parent:label))
      }
      nodes.append(row)
    }
    content.replaceChildren(nodes)
  }
  function finishDrag() {
    if (indicator) delete indicator.dataset.drop
    indicator=dragging=undefined
    root.textContent=hint
    panel.classList.remove("dragging")
  }
  list.ondragstart=e=>{
    const row=(e.target as HTMLElement).closest<HTMLElement>(".layer-row")
    if (!row?.draggable || !e.dataTransfer) return e.preventDefault()
    const id=row.dataset.id!
    dragging=selected.has(id) ? [...selected] : [id]
    e.dataTransfer.effectAllowed="move"
    e.dataTransfer.setData("application/x-magenta-layer",id)
    root.textContent="Move to page root"
    panel.classList.add("dragging")
  }
  function destination(e:DragEvent) {
    if (!dragging) return
    const row=(e.target as HTMLElement).closest<HTMLElement>(".layer-row")
    if (!row) return e.target===root ? {element:root,target:"",drop:"root" as Drop} : undefined
    const {item,locked,hidden}=rows[Number(row.dataset.index)]
    if (dragging.includes(item.id)) return
    const y=e.clientY-row.getBoundingClientRect().top
    const drop:Drop=(item.type==="frame" || item.type==="group" && !item.instanceOf) && !locked && !hidden && y>8 && y<24 ? "inside" : y<16 ? "above" : "below"
    return {element:row,target:item.id,drop}
  }
  panel.ondragover=e=>{
    if (indicator) delete indicator.dataset.drop
    const to=destination(e)
    if (!to) return
    e.preventDefault()
    indicator=to.element
    indicator.dataset.drop=to.drop
  }
  panel.ondrop=e=>{
    const to=destination(e)
    if (to && dragging) {
      e.preventDefault()
      editor.updateLayer({action:"move",ids:dragging,target:to.target,drop:to.drop})
      if (to.drop==="inside") collapsed.delete(to.target)
    }
    finishDrag()
  }
  window.addEventListener("dragend",finishDrag)
  list.onscroll=paint
  new ResizeObserver(paint).observe(list)

  function sync() {
    const current=editor.isolatedGroup()
    back.hidden=!current
    const label=current ? "‹  "+current.name+"  ·  Esc" : ""
    if (back.textContent!==label) back.textContent=label
    if (panel.hidden) return
    const changed=session!==editor.fileSession() || page!==editor.pageId()
    const dirty=revision!==editor.animation.revision()
    const ids=editor.layerSelection()
    const selectionChanged=ids.length!==selected.size || ids.some(id=>!selected.has(id))
    if (!changed && !dirty && !selectionChanged) return
    selected=new Set(ids)
    const single=ids.length===1 ? editor.layerItems().find(item=>item.id===ids[0]) : undefined
    sourceId=single?.type==="group" ? single.instanceOf : undefined
    links.hidden=!sourceId
    swap.element.hidden=!sourceId
    const variant=editor.variantSelection()
    variants.hidden=!variant
    if (variant) editVariants.element.textContent=variant.originals.length>1 ? "Variants · "+variant.originals.length+" selected" :
      variant.group.variant ? "Variants · "+variant.group.variant.properties.map(p=>p.value).join(" / ") : "Variants"
    const components=editor.componentLibrary()
    library.hidden=!components.length
    picker.setOptions(components.map(c=>({value:c.id,label:c.name+" · "+c.page})))
    if (single?.type==="group" && (single.component || sourceId)) picker.value=sourceId ?? single.id
    create.disabled=!selected.size || !!(single?.type==="group" && single.component)
    group.disabled=!selected.size
    ungroup.disabled=!selected.size || !editor.layerItems().some(item=>
      (item.type==="group" && !item.instanceOf || item.type==="frame") && selected.has(item.id))
    if (changed) {
      session=editor.fileSession()
      page=editor.pageId()
      let pages=views.get(session)
      if (!pages) views.set(session,pages=new Map())
      collapsed=pages.get(page) ?? new Set()
      pages.set(page,collapsed)
      anchor=""
      search.value=""
    }
    // Reveal a newly selected canvas object even inside a folded frame.
    // Folding the current selection by hand stays local until it changes.
    let reveal=false
    if (selectionChanged && ids.length===1 && collapsed.size && !search.value) {
      let find:string|undefined=ids[0]
      const items=editor.layerItems()
      for (let i=items.length-1;i>=0 && find;i--) {
        if (items[i].id!==find) continue
        find=items[i].parentId
        if (find && collapsed.delete(find)) reveal=true
      }
    }
    if (dirty || changed || reveal) {
      finishDrag()
      renaming?.destroy()
      renaming=undefined
      revision=editor.animation.revision()
      const top=changed?0:list.scrollTop
      rebuild(top)
    } else {
      for (const row of content.querySelectorAll<HTMLElement>(".layer-row"))
        row.setAttribute("aria-selected",String(selected.has(row.dataset.id!)))
    }
    if (selectionChanged && ids.length===1 && !search.value) {
      const index=rows.findIndex(row=>row.item.id===ids[0])
      if (index>=0 && (index*height<list.scrollTop || (index+1)*height>list.scrollTop+list.clientHeight))
        list.scrollTop=Math.max(0,index*height-list.clientHeight/2)
    }
  }
  return sync
}
