import { Button, Checkbox, Dialog, Input, Select, Tabs } from "@agasyanc/palka/ui"
import { Color } from "@agasyanc/palka/color"
import type { createEditor } from "../editor"
import type { Style, StyleValue } from "../styles"
import { sameValue, availableUpdates, libraryChanges, connected, type LibrarySummary, type Publication } from "../workspace_styles"
import { editable } from "../teams"
import { notify } from "../notifications"
import { ServerError, type ServerStorageAdapter, type ServerHandle } from "./storage"

const kinds={color:"Color",number:"Number",effects:"Effects",typography:"Typography"}
function element<K extends keyof HTMLElementTagNameMap>(tag:K,text="") {
  const node=document.createElement(tag)
  node.textContent=text
  return node
}
function sample(value:StyleValue) {
  const node=element("div")
  if (typeof value==="string") {
    const color=new Color(value)
    const dot=element("i")
    dot.style.backgroundColor=color.toRgbaString()
    node.append(dot,color.toHexString()+(color.alpha<1?" · "+Math.round(color.alpha*100)+"%":""))
    node.title=color.toRgbaString()
  } else if (typeof value==="number") node.textContent=String(value)
  else if (Array.isArray(value)) {
    if (!value.length) node.textContent="None"
    for (const effect of value) {
      const row=element("div",effect.type+(effect.visible?"":" (hidden)"))
      if (effect.type!=="blur") row.append(" ",sample(effect.color),element("small","X "+effect.x+" · Y "+effect.y))
      row.append(element("small","Blur "+effect.blur))
      node.append(row)
    }
  } else {
    node.textContent=value.family+(value.italic?" Italic":"")+" · "+value.size+" px · "+(value.weight ?? (value.bold?700:400))
    node.append(element("small","Leading "+value.leading+"% · Tracking "+value.tracking))
    for (const key of ["kerning","ligatures"] as const) if (value[key]!==undefined) node.append(element("small",key+(value[key]?" on":" off")))
    if (value.fontWidth!==undefined) node.append(element("small","Width "+value.fontWidth))
    if (value.opticalSize!==undefined) node.append(element("small","Optical size "+value.opticalSize))
  }
  return node
}

export function styleLibraries(editor:Pick<ReturnType<typeof createEditor>,"styleUsage"|"styleSelection"|"styleAction"|"fileSession">,
  server:Pick<ServerStorageAdapter,"styleLibraries"|"team"|"changes">,handle:ServerHandle|undefined,
  current:()=>ServerHandle|undefined,clean:()=>boolean) {
  const api=server.styleLibraries()
  const session=editor.fileSession(),lock=handle?.lock_version
  const entries=()=>editor.styleSelection().library?.entries ?? []
  const baseline=JSON.stringify(entries())
  const tabs=new Tabs({label:"Libraries"})
  const catalog=tabs.add({id:"catalog",label:"Browse"}).panel
  const updates=tabs.add({id:"updates",label:"Updates"})
  const publish=tabs.add({id:"publish",label:"Publish"}).panel
  const controls:{destroy():void}[]=[]
  const reviewControls:typeof controls=[]
  function bindings(group:typeof controls) {
    const keep=<T extends {destroy():void}>(control:T)=>{group.push(control);return control}
    const button=(label:string,task:()=>Promise<void>,disabled=false)=>
      keep(new Button({label,disabled,onClick:()=>void run(task)})).element
    return {keep,button}
  }
  const {keep,button}=bindings(controls)
  const modal=new Dialog({title:"Libraries",onClose(){
    for (const control of [...controls,...reviewControls]) control.destroy()
    tabs.destroy()
    modal.destroy()
  }})
  modal.element.id="style-libraries"
  const status=element("div")
  status.setAttribute("role","status")
  modal.footer.append(status)
  modal.body.append(element("small",server.team?.team.name ?? "Personal workspace"),tabs.element)
  let running=false
  async function run(task:()=>Promise<void>) {
    if (running) return
    running=true
    // Disabling a focused control can send keyboard events to the canvas.
    const focused=document.activeElement
    if (modal.body.contains(focused)) modal.closeButton?.focus({preventScroll:true})
    modal.body.inert=true
    status.textContent="Loading…"
    try {
      await task()
      status.textContent=""
    } catch (error) {
      status.textContent=!navigator.onLine ? "Offline. Saved styles are available in Styles & variables. Reopen Libraries when connected." :
        error instanceof ServerError && [403,404].includes(error.status) ?
        "Library or document unavailable. Check your workspace access." :
        error instanceof ServerError && error.status===409 ?
        "The file or publication changed. Reopen Libraries to review it." :
        error instanceof ServerError && error.status===422 ? "Check the name and selected local styles." :
        error instanceof Error ? error.message : "Could not load libraries."
    } finally {
      running=false
      modal.body.inert=false
      if (modal.isOpen && focused instanceof HTMLElement && modal.body.contains(focused) &&
          document.activeElement===modal.closeButton) focused.focus({preventScroll:true})
    }
  }
  function checkDocument() {
    if (editor.fileSession()!==session || current()!==handle || handle?.lock_version!==lock ||
      editor.styleSelection().disabled || JSON.stringify(entries())!==baseline)
      throw Error("The document changed. Reopen Libraries to review it.")
  }
  function table(items:Omit<Style,"source">[],choose?:(s:Omit<Style,"source">)=>HTMLElement) {
    const list=element("div")
    list.className="style-list"
    const header=element("div")
    header.append(element("small","Style"),element("small","Light"),element("small","Dark"))
    list.append(header)
    for (const item of items) {
      const row=element("div"),name=element("div")
      name.append(choose ? choose(item) : element("strong",item.name),element("small",kinds[item.kind]))
      row.append(name,sample(item.light),sample(item.dark))
      list.append(row)
    }
    return list
  }

  function publishForm(source?:Publication) {
    if (!handle || !editable(handle.role) || !clean()) {
      publish.append(element("p",!handle ? "Save this document to the workspace before publishing." :
        !editable(handle.role) ? "Publishing requires edit access." : "Save and sync your changes, then reopen Libraries."))
      return
    }
    const local=entries().filter(s=>!s.source)
    if (!local.length) {
      publish.append(element("p","Create a local style in Properties → Styles & variables first."))
      return
    }
    const name=keep(new Input({label:"Library name",value:source?.name ?? handle.name}))
    const description=keep(new Input({label:"Description",value:source?.description ?? "",placeholder:"Optional"}))
    name.element.maxLength=120
    description.element.maxLength=2000
    const chosen=new Set(source?.entries.map(s=>s.style_id) ?? [])
    const selected=new Set(local.filter(s=>chosen.has(s.id)).map(s=>s.id))
    const checks:Checkbox[]=[]
    const submit=button("Publish version "+((source?.number ?? 0)+1),async()=>{
      checkDocument()
      if (!clean()) throw Error("Save and sync your changes first.")
      const version=await api.publish(handle.id,{name:name.element.value.trim(),description:description.element.value.trim(),
        style_ids:local.filter(s=>selected.has(s.id)).map(s=>s.id),base_version:source?.number ?? 0,lock_version:lock!})
      if (!modal.isOpen) return
      modal.close()
      notify("Published "+version.name+" · v"+version.number)
    })
    const count=element("small")
    function sync() {
      const n=selected.size
      all.checked=n===local.length
      all.indeterminate=n>0 && n<local.length
      count.textContent=n+" of "+local.length+" styles"
      submit.disabled=!n || !name.element.value.trim()
    }
    name.element.addEventListener("input",sync)
    const all=keep(new Checkbox({label:"Select all",onChange:checked=>{
      selected.clear()
      if (checked) for (const style of local) selected.add(style.id)
      for (const check of checks) check.checked=checked
      sync()
    }}))
    const list=table(local,s=>{
      const check=keep(new Checkbox({label:s.name,checked:selected.has(s.id),onChange:checked=>{
        if (checked) selected.add(s.id)
        else selected.delete(s.id)
        sync()
      }}))
      checks.push(check)
      return check.root
    })
    const bar=element("div")
    bar.className="library-bar"
    submit.classList.add("primary")
    bar.append(count,submit)
    sync()
    publish.append(name.root,description.root,element("p","Anyone with access to this file can read all published versions. Each version includes only the selected styles."),all.root,list,bar)
  }

  async function apply(version:Publication,selected?:string[]) {
    checkDocument()
    const fresh=await api.read(version.id,version.number)
    if (!modal.isOpen) return
    if (JSON.stringify(fresh.entries)!==JSON.stringify(version.entries) || fresh.id!==version.id || fresh.number!==version.number)
      throw Error("Review this version again.")
    if (handle) {
      const target=await server.changes(handle)
      if (!editable(target.role) || target.lock_version!==lock) throw Error("Destination changed. Check edit access and reopen Libraries.")
    }
    if (!modal.isOpen) return
    checkDocument()
    if (!editor.styleAction({action:"connect",publication:fresh,selected})) throw Error("Could not apply this version. Check linked properties.")
    modal.close()
    notify((selected?"Updated ":"Connected ")+fresh.name+" · v"+fresh.number+(selected?"":" · Use Styles & variables to apply"))
  }

  function pins(id:string) {
    return [...new Set(connected(entries(),id).map(s=>s.source.version))].sort((a,b)=>a-b).map(n=>"v"+n).join(", ")
  }

  function updateList(rows:LibrarySummary[]) {
    const pending=availableUpdates(entries(),rows,handle?.id)
    const panel=updates.panel
    const visible=new Set(rows.map(row=>row.id))
    const missing=new Set<string>()
    for (const {source} of entries()) if (source && "libraryId" in source && !visible.has(source.libraryId))
      missing.add(source.libraryId)
    if (missing.size) panel.append(element("p","Unavailable in this workspace: "+missing.size+". Saved values and links are preserved."))
    if (!pending.length) {
      panel.append(element("p","No updates available for connected libraries in this workspace."))
      return
    }
    updates.button.textContent="Updates ("+pending.length+")"
    const list=element("div")
    list.className="library-catalog"
    panel.append(list)
    const home=Array.from(panel.children)
    for (const row of pending) {
      const card=button(row.name,async()=>{
        const version=await api.read(row.id,row.number)
        if (!modal.isOpen) return
        checkDocument()
        review(version)
      })
      card.append(element("small",pins(row.id)+" → v"+row.number+" · Review changes"))
      list.append(card)
    }
    function review(version:Publication) {
      const {keep,button}=bindings(reviewControls)
      const back=button("All updates",async()=>{
        panel.replaceChildren(...home)
        reviewControls.splice(0).forEach(c=>c.destroy())
      })
      const changes=libraryChanges(entries(),version)
      const usage=editor.styleUsage()
      const chosen=new Set<string>()
      const checks:Checkbox[]=[]
      const bar=element("div"),count=element("small")
      bar.className="library-bar review-bar"
      const submit=button(changes.length?"Apply selected":"Mark up to date",()=>apply(version,[...chosen]))
      submit.classList.add("primary")
      const all=keep(new Checkbox({label:"Select all",onChange:checked=>{
        chosen.clear()
        if (checked) for (const change of changes) chosen.add(change.id)
        for (const check of checks) check.checked=checked
        sync()
      }}))
      function sync() {
        all.checked=chosen.size===changes.length
        all.indeterminate=chosen.size>0 && !all.checked
        const disconnect=changes.length && !version.entries.some(e=>chosen.has(e.id)) &&
          connected(entries(),version.id).every(s=>chosen.has(s.source.entryId))
        count.textContent=!editable(handle?.role)?"Edit access required":disconnect?"Select a replacement style":
          changes.length?chosen.size+" of "+changes.length+" selected":"Both themes match"
        submit.disabled=!editable(handle?.role) || !!disconnect || !!changes.length && !chosen.size
      }
      bar.append(count,submit)
      panel.replaceChildren(back,element("h3",version.name+" · v"+version.number),
        element("p",changes.length?"Select styles to update in both themes. Unchecked changes remain available.":"No style changes in this publication."))
      if (changes.length) panel.append(all.root)
      for (const {id,old,next,kind} of changes) {
        const card=element("section")
        card.className="library-change"
        const check=keep(new Checkbox({label:next?.name ?? old!.name,onChange:checked=>{
          if (checked) chosen.add(id)
          else chosen.delete(id)
          sync()
        }}))
        checks.push(check)
        const title=element("div")
        title.className="library-bar"
        title.append(check.root,element("small",kind+" · "+kinds[(next ?? old!).kind]))
        card.append(title)
        const values=table([...(old?[old]:[]),...(next?[next]:[])],item=>{
          const label=element("div",item===old?"Current · v"+old!.source.version:"New · v"+version.number)
          if (old && next && old.name!==next.name) label.append(element("small",item.name))
          return label
        })
        if (old && next) {
          const cells=values.lastElementChild!.children
          if (!sameValue(old.light,next.light)) cells[1].classList.add("new-value")
          if (!sameValue(old.dark,next.dark)) cells[2].classList.add("new-value")
        }
        card.append(values)
        if (!next) card.append(element("p","Becomes local. Values and links stay intact."))
        const layers=old && usage.get(old.id)
        if (layers?.length) {
          const details=element("details")
          details.append(element("summary","Linked objects ("+layers.length+")"))
          details.addEventListener("toggle",()=>{
            if (!details.open || details.childElementCount>1) return
            const objects=element("ol")
            for (const layer of layers) objects.append(element("li",layer))
            details.append(objects)
          })
          card.append(details)
        } else card.append(element("small","No linked objects"))
        panel.append(card)
      }
      sync()
      panel.append(bar)
      panel.scrollTop=0
    }
  }

  function browse(rows:LibrarySummary[]) {
    if (!rows.length) {
      catalog.append(element("p","No libraries available in this workspace. Publish styles from a saved document to get started."))
      return
    }
    const search=keep(new Input({label:"Search libraries",hideLabel:true,placeholder:"Search libraries"}))
    const list=element("div")
    list.className="library-catalog"
    const cards=rows.map(row=>{
      const pinned=pins(row.id)
      const card=button(row.name,()=>inspect(row))
      card.append(element("small","v"+row.number+(row.server_file_id===handle?.id?" · This document":
        pinned?" · Connected "+pinned:"")+" · "+new Date(row.created_at).toLocaleDateString()))
      if (row.description) card.append(element("span",row.description))
      list.append(card)
      return card
    })
    const empty=element("p","No matching libraries.")
    empty.hidden=true
    search.element.addEventListener("input",()=>{
      cards.forEach(card=>card.hidden=!card.textContent?.toLowerCase().includes(search.element.value.trim().toLowerCase()))
      empty.hidden=cards.some(c=>!c.hidden)
    })
    catalog.append(search.root,list,empty)
  }

  async function inspect(row:LibrarySummary) {
    const history=await api.versions(row.id)
    if (!modal.isOpen) return
    const first=await api.read(row.id,history[0].number)
    if (!modal.isOpen) return
    const home=Array.from(catalog.children)
    const mark=controls.length
    const back=button("All libraries",async()=>{
      catalog.replaceChildren(...home)
      controls.splice(mark).forEach(c=>c.destroy())
    })
    const options=()=>history.map(v=>({value:String(v.number),label:"Version "+v.number+" · "+new Date(v.created_at).toLocaleString()}))
    const select=keep(new Select({label:"Published version",hideLabel:true,options:options(),value:String(first.number),
      onChange:n=>void run(async()=>{
        detail.replaceChildren()
        const version=await api.read(row.id,Number(n))
        if (modal.isOpen) show(version)
      })}))
    const more=button("Older versions",async()=>{
      const older=await api.versions(row.id,history.at(-1)!.number)
      if (!modal.isOpen) return
      history.push(...older)
      select.setOptions(options())
      more.hidden=older.length<50
    })
    more.hidden=history.length<50
    const bar=element("div"),detail=element("section")
    bar.className="library-bar"
    bar.append(back,select.root,more)
    catalog.replaceChildren(bar,detail)
    const detailMark=controls.length
    function show(version:Publication) {
      controls.splice(detailMark).forEach(c=>c.destroy())
      const pinned=connected(entries(),row.id)
      const ids=new Set(version.entries.map(e=>e.id))
      const removed=pinned.filter(s=>!ids.has(s.source.entryId))
      const same=pinned.every(s=>s.source.version===version.number && !s.source.partial) && pinned.length===ids.size && !removed.length
      const own=handle?.id===row.server_file_id
      const connect=button(same?"Connected":pinned.length?"Use version "+version.number:"Connect library",()=>apply(version),same || own || !editable(handle?.role))
      connect.classList.add("primary")
      detail.replaceChildren(element("h3",version.name),element("small","Source revision "+(version.source_version+1)+
        (pinned.length?" · Connected "+pins(row.id):"")))
      if (version.description) detail.append(element("p",version.description))
      detail.append(table(version.entries),element("p",own?"This is the source document.":
        !editable(handle?.role)?"Connecting requires edit access to this document.":
        "Both themes will be saved here. Anyone with this document can read the copied values."))
      if (removed.length) detail.append(element("p",removed.length+" removed styles will become local."))
      detail.append(connect)
    }
    show(first)
  }

  modal.open()
  void run(async()=>{
    const rows=await api.list()
    if (!modal.isOpen) return
    browse(rows)
    const own=rows.find(row=>row.server_file_id===handle?.id)
    const source=own && editable(handle?.role) && clean() ? await api.read(own.id,own.number) : undefined
    if (modal.isOpen) {
      checkDocument()
      publishForm(source)
      updateList(rows)
    }
  })
  return modal
}
