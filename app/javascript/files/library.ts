import { Button, Dialog, Input, Select } from "@agasyanc/palka/ui"
import type { Formats } from "./formats"
import type { DocumentCard, Library, Organization, Project, ServerStorageAdapter } from "./storage"
import { teamPanel, editable } from "../teams"
import { previews } from "./previews"

export type LibraryServer = Pick<ServerStorageAdapter,"library"|"organize"|"project"|"removeProject"|"preview"|"purge"|"emptyTrash"|"workspace"|"team">
type Section = "all"|"favorites"|"drafts"|"trash"|number
type Options = {
  server:LibraryServer, formats:Formats, name:string,
  open:(file:DocumentCard)=>void, save:(name:string,project?:number)=>void,
  changed:(file:DocumentCard,operation:Organization["operation"])=>void
}

function element<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string,text?:string) {
  const node = document.createElement(tag)
  node.className = cls
  if (text) node.textContent = text
  return node
}

function button(label:string,click:()=>void,cls="",description?:string) {
  const node = new Button({label,onClick:click}).element
  node.type = "button"
  if (cls) node.classList.add(cls)
  if (description) {
    node.title = description
    node.setAttribute("aria-label",description)
  }
  return node
}

function input(node:HTMLInputElement,value:string) {
  new Input({element:node,value})
  node.addEventListener("keydown",event=>{
    if (event.key==="Enter" && !event.isComposing) {
      event.preventDefault()
      node.form?.requestSubmit()
    }
  },true)
}

export function fileManager({server,formats,name,save,open,changed}:Options) {
  let data:Library = {files:[],projects:[],trash_days:30}
  const team = server.team
  const canManage = (role?:string)=>!!team && (role==="owner" || role==="admin")
  const owner = ()=>!team || data.role==="owner"
  let section:Section = "all"
  let action:Dialog|undefined
  let working = false
  let loaded = false
  const modal = new Dialog({title:"Server files",onClose:()=>{
    thumbs.clear()
    action?.close()
  }})
  modal.element.id = "server-files"
  modal.body.append(document.querySelector<HTMLTemplateElement>("#server-content")!.content.cloneNode(true))
  const list = modal.body.querySelector<HTMLElement>("[data-list]")!
  const thumbs = previews(list,server,formats)
  const form = modal.body.querySelector("form")!
  const filename = form.querySelector("input")!
  const submit = form.querySelector("button")!
  form.hidden=!!team && !editable(team.team.role)
  const sidebar = element("aside","library-nav")
  const main = element("div","library-main")
  const toolbar = element("div","library-toolbar")
  const title = element("strong","library-title")
  const search = element("input","library-search")
  search.type = "search"
  search.placeholder = "Search files"
  search.setAttribute("aria-label","Search files")
  new Input({element:search,onCancel:()=>drawFiles()})
  search.oninput = ()=>drawFiles()
  const sort = new Select({label:"Sort",hideLabel:true,options:[
    {label:"Last modified",value:"date"},{label:"Name",value:"name"}
  ],value:"date",onChange:()=>drawFiles()})
  const notice = element("div","library-notice")
  notice.setAttribute("role","status")
  const layout = element("div","library-layout")
  toolbar.append(title,search,sort.root)
  main.append(toolbar,notice,list)
  layout.append(sidebar,main)
  modal.body.append(layout)
  input(filename,name)
  new Button({element:submit})
  form.onsubmit = event=>{
    event.preventDefault()
    if (filename.value.trim() && !working) save(filename.value.trim(),typeof section==="number" ? section : undefined)
  }

  function panel(label:string) {
    action?.close()
    const dialog = new Dialog({title:label})
    action = dialog
    dialog.element.classList.add("library-action")
    dialog.open()
    return dialog
  }

  async function update(task:()=>Promise<void>) {
    if (working) return
    working = true
    const popup = action?.isOpen ? action : undefined
    const message = popup?.footer ?? notice
    message.textContent = ""
    try {
      await task()
      popup?.close()
      if (modal.isOpen) draw()
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : "Could not update your files."
    } finally { working = false }
  }

  function confirm(title:string,description:string,label:string,task:()=>Promise<void>) {
    const dialog = panel(title)
    dialog.body.append(element("div","explanation",description),
      button(label,()=>void update(task),"danger"),button("Cancel",()=>dialog.close()))
  }

  function rename(title:string,value:string,max:number,task:(name:string)=>Promise<void>) {
    const dialog = panel(title)
    const field = element("input","")
    field.setAttribute("aria-label",title)
    field.required = true
    field.maxLength = max
    input(field,value)
    const editor = element("form","")
    const commit = new Button({label:value ? "Rename" : "Create project"}).element
    commit.type = "submit"
    commit.classList.add("primary")
    editor.append(field,commit)
    editor.onsubmit = event=>{
      event.preventDefault()
      if (field.value.trim()) void update(()=>task(field.value.trim()))
    }
    dialog.body.append(editor)
    field.focus()
    field.select()
  }

  function editProject(project?:Project) {
    rename(project ? "Rename project" : "New project",project?.name ?? "",80,async value=>{
      const saved = await server.project(value,project?.id)
      if (project) Object.assign(project,saved)
      else data.projects.push({...saved,role:data.role,standard:true})
      section = saved.id
      search.value = ""
    })
  }

  function access(file:Project,kind:"file"|"project") {
    if (!team) return
    action?.close()
    action = teamPanel({...team,target:{kind,resource_id:file.id,name:file.name}})
  }

  function projectActions(project:Project) {
    const dialog = panel(project.name)
    if (canManage(project.role)) dialog.body.append(button("Project access…",()=>access(project,"project")))
    dialog.body.append(button("Rename project",()=>editProject(project)))
    if (owner() || project.standard || !data.files.some(f=>f.project_id===project.id)) dialog.body.append(
      button("Delete project…",()=>confirm("Delete project?", "Files will move to Unfiled. Files in trash stay there.",
        "Delete project",async()=>{
          await server.removeProject(project.id)
          data.projects = data.projects.filter(p=>p.id!==project.id)
          for (const file of data.files) if (file.project_id===project.id) file.project_id=null
          section = "drafts"
        }),"danger"))
  }

  function organize(file:DocumentCard,change:Organization) {
    return update(async()=>{
      Object.assign(file,await server.organize(file,change))
      changed(file,change.operation)
    })
  }

  function fileActions(file:DocumentCard) {
    const dialog = panel(file.name)
    const select = new Select({label:"Project",value:String(file.project_id ?? "none"),options:[
      {label:"Unfiled",value:"none"},...data.projects.filter(p=>owner() || p.standard).map(p=>({label:p.name,value:String(p.id)}))
    ]})
    if (canManage(file.role)) dialog.body.append(button("Document access…",()=>access(file,"file")))
    if (owner() || file.movable) dialog.body.append(select.root,
      button("Move",()=>void organize(file,{operation:"move",project_id:select.value==="none" ? null : Number(select.value)}),"primary"))
    dialog.body.append(
      button("Rename…",()=>rename("Rename file",file.name,120,async value=>{
        Object.assign(file,await server.organize(file,{operation:"rename",name:value}))
        changed(file,"rename")
      })),
      button("Move to trash",()=>void organize(file,{operation:"trash"}),"danger"))
  }

  function purge(files:DocumentCard[],all=false) {
    confirm(all ? "Empty trash?" : "Delete permanently?",
      (all ? "Delete all "+files.length+" files in trash" : "Delete “"+files[0].name+"”")+" and all versions? This cannot be undone.",
      "Delete permanently",async()=>{
        if (all) await server.emptyTrash(files)
        else await server.purge(files[0])
        const ids = new Set(files.map(file=>file.id))
        data.files = data.files.filter(file=>!ids.has(file.id))
      })
  }

  function drawFiles() {
    if (!loaded) return
    const offset = list.scrollTop
    thumbs.clear()
    list.replaceChildren()
    const query = search.value.trim().toLocaleLowerCase()
    const trash = section==="trash"
    const rows = data.files.filter(file=>{
      if (!!file.trashed_at!==trash || !file.name.toLocaleLowerCase().includes(query)) return false
      if (section==="favorites") return file.favorite
      if (section==="drafts") return file.project_id===null
      return typeof section!=="number" || file.project_id===section
    })
    rows.sort((a,b)=>sort.value==="name" ? a.name.localeCompare(b.name) :
      Date.parse(b.trashed_at ?? b.updated_at)-Date.parse(a.trashed_at ?? a.updated_at))
    if (!rows.length) list.append(element("div","empty-library",query ? "No matching files" :
      trash ? "Trash is empty" : section==="favorites" ? "Star a file to see it here." : "Save a copy of the canvas to get started."))
    for (const file of rows) {
      const tile = element("article","library-card")
      const cover = element("span","library-cover","Loading…")
      const name = element("strong","",file.name)
      const date = new Date(file.trashed_at ?? file.updated_at)
      const project = data.projects.find(p=>p.id===file.project_id)?.name ?? "Unfiled"
      const info = element("small","",(file.role ? file.role+" · " : "")+project+" · "+date.toLocaleDateString())
      info.title = date.toLocaleString()
      const doc = trash ? element("div","library-file") : button(file.name,()=>open(file),"library-file","Open "+file.name)
      doc.title = file.name
      doc.replaceChildren(cover,name,info)
      tile.append(doc)
      if (trash) {
        const actions = element("div","trash-buttons")
        if (editable(file.role)) actions.append(button("Restore",()=>void organize(file,{operation:"restore"})))
        if (owner()) actions.append(button("Delete…",()=>purge([file]),"danger"))
        tile.append(actions)
      } else {
        const star = button(file.favorite ? "★" : "☆",()=>void organize(file,{operation:"favorite",favorite:!file.favorite}),
          "star",(file.favorite ? "Unstar " : "Star ")+file.name)
        star.setAttribute("aria-pressed",String(file.favorite))
        tile.append(star)
        if (editable(file.role)) tile.append(button("•••",()=>fileActions(file),"file-more","Options for "+file.name))
      }
      list.append(tile)
      thumbs.add(cover,file)
    }
    list.scrollTop = offset
  }

  function draw() {
    const trash = section==="trash"
    const role = typeof section==="number" ? data.projects.find(p=>p.id===section)?.role : data.role
    form.hidden = trash || !editable(role)
    const scroll = sidebar.scrollTop
    sidebar.replaceChildren()
    notice.replaceChildren()
    const nav = (id:Section,label:string,count:number,project?:Project)=>{
      const row = element("div","library-row")
      const target = button(label,()=>{
        section=id
        search.value=""
        list.scrollTop=0
        draw()
      })
      target.replaceChildren(element("span","",label),element("small","",String(count)))
      target.title = label
      target.setAttribute("aria-pressed",String(id===section))
      if (id===section) title.textContent=label
      row.append(target)
      if (project && editable(project.role)) row.append(button("…",()=>projectActions(project),"project-more","Manage "+label))
      sidebar.append(row)
    }
    const active = data.files.filter(file=>!file.trashed_at)
    nav("all","All files",active.length)
    nav("favorites","Favorites",active.filter(f=>f.favorite).length)
    nav("drafts","Unfiled",active.filter(f=>!f.project_id).length)
    const deleted = data.files.filter(f=>f.trashed_at)
    nav("trash","Trash",deleted.length)
    const heading = element("div","projects-heading","Projects")
    if (editable(data.role)) heading.append(button("+",()=>editProject(),"add-project","New project"))
    sidebar.append(heading)
    for (const project of data.projects.sort((a,b)=>a.name.localeCompare(b.name))) {
      nav(project.id,project.name,active.filter(f=>f.project_id===project.id).length,project)
    }
    sidebar.scrollTop = scroll
    if (!trash && !editable(role)) notice.textContent="You can edit only files with an editor role. Other files open as local copies."
    if (trash) {
      notice.textContent = "Deleted files are kept for "+data.trash_days+" days."
      if (owner() && deleted.length) notice.append(button("Empty trash…",()=>purge(deleted,true),"danger"))
    }
    drawFiles()
  }

  modal.open()
  if (!form.hidden) {filename.focus();filename.select()}
  const offline = ()=>{notice.textContent=form.hidden ? "Server unavailable." : "Server unavailable. Save a copy here to sync when connected."}
  if (!navigator.onLine) offline()
  else {
    notice.textContent = "Loading files…"
    void server.library().then(result=>{
      if (!modal.isOpen) return
      data = result
      loaded = true
      draw()
    }).catch(offline)
  }
  return modal
}
