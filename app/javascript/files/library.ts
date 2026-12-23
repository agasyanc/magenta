import { Button, Dialog, Input, Select } from "@agasyanc/palka/ui"
import type { Formats } from "./formats"
import type { DocumentCard, RecentCard, LibraryAccount, Library, Organization, Project, ServerStorageAdapter } from "./storage"
import { teamPanel, editable } from "../teams"
import { previews } from "./previews"

export type LibraryServer = Pick<ServerStorageAdapter,"library"|"organize"|"project"|"removeProject"|"preview"|"purge"|"emptyTrash"|"workspace"|"team">
type Section = "recent"|"all"|"favorites"|"drafts"|"trash"|number
type Options = {
  server:LibraryServer, formats:Formats, name:string,
  account?:LibraryAccount, home:boolean, all:boolean, browse:()=>void, switchTeam:LibraryAccount["select"],
  open:(file:DocumentCard|RecentCard)=>void, save:(name:string,project?:number)=>void,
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

export function fileManager({server,formats,name,save,open,changed,account,home,all,browse,switchTeam}:Options) {
  let data:Library = {files:[],projects:[],trash_days:30}
  const team = server.team
  const canManage = (role?:string)=>!!team && (role==="owner" || role==="admin")
  const owner = ()=>!team || data.role==="owner"
  let section:Section = home && !all ? "recent" : "all"
  let recent:RecentCard[] = []
  let recentLoaded = false
  const personal = account?.adapter()
  let generation = 0
  let timer:number|undefined
  let action:Dialog|undefined
  let working = false
  let loaded = false
  const modal = new Dialog({title:home ? "Magenta" : "Server files",onClose:()=>{
    window.clearInterval(timer)
    window.removeEventListener("focus",refreshRecent)
    window.removeEventListener("online",refreshRecent)
    document.removeEventListener("visibilitychange",refreshRecent)
    thumbs.clear()
    action?.close()
  }})
  modal.element.id = "server-files"
  modal.body.append(document.querySelector<HTMLTemplateElement>("#server-content")!.content.cloneNode(true))
  const list = modal.body.querySelector<HTMLElement>("[data-list]")!
  const thumbs = previews(list,file=>"opened_at" in file ? account!.adapter(file.team ?? undefined) : server,formats)
  if (home) {
    modal.element.classList.add("library-home")
    const bar = element("div","library-start")
    if (account?.teams.length) {
      const picker = new Select({label:"Workspace",value:team?.team.key ?? "",
        options:[{label:"Personal",value:""},...account.teams.map(t=>({label:t.name,value:t.key}))],
        onChange:value=>switchTeam(account.teams.find(t=>t.key===value))})
      bar.append(picker.root)
    } else bar.append(element("strong","","Personal workspace"))
    bar.append(button("Open local file…",()=>{modal.close();browse()}),
      button("Blank canvas",()=>modal.close(),"library-new"))
    modal.body.prepend(bar)
  }
  const form = modal.body.querySelector("form")!
  const filename = form.querySelector("input")!
  const submit = form.querySelector("button")!
  form.hidden=home || !!team && !editable(team.team.role)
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
    const rows:(DocumentCard|RecentCard)[] = section==="recent" ?
      recent.filter(file=>file.name.toLocaleLowerCase().includes(query)) : data.files.filter(file=>{
      if (!!file.trashed_at!==trash || !file.name.toLocaleLowerCase().includes(query)) return false
      if (section==="favorites") return file.favorite
      if (section==="drafts") return file.project_id===null
      return typeof section!=="number" || file.project_id===section
    })
    const dateOf = (file:DocumentCard|RecentCard)=>"opened_at" in file ? file.opened_at : file.trashed_at ?? file.updated_at
    if (section!=="recent") rows.sort((a,b)=>sort.value==="name" ? a.name.localeCompare(b.name) :
      Date.parse(dateOf(b))-Date.parse(dateOf(a)))
    if (section==="recent" && !recentLoaded) {
      list.append(element("div","empty-library","Loading recent files…"))
      return
    }
    if (!rows.length && !notice.dataset.failed && section==="recent" && !query) {
      const empty = element("div","empty-library","Open a server file to see it here across your devices.")
      empty.append(button("Browse all files",()=>{section="all";draw()}))
      list.append(empty)
    } else if (!rows.length) list.append(element("div","empty-library",query ? "No matching files" :
      section==="recent" ? "Refresh to try again." :
      trash ? "Trash is empty" : section==="favorites" ? "Star a file to see it here." : home ? "Create a drawing with Blank canvas, then save it to this workspace." : "Save a copy of the canvas to get started."))
    for (const file of rows) {
      const tile = element("article","library-card")
      const cover = element("span","library-cover","Loading…")
      const name = element("strong","",file.name)
      const date = new Date(dateOf(file))
      const context = "opened_at" in file ? [file.team?.name ?? "Personal",file.project].filter(Boolean).join(" · ") :
        (file.role ? file.role+" · " : "")+(data.projects.find(p=>p.id===file.project_id)?.name ?? "Unfiled")
      const info = element("small","",context+("opened_at" in file ? "" : " · "+date.toLocaleDateString()))
      info.title = context+" · "+date.toLocaleString()
      const doc = trash ? element("div","library-file") : button(file.name,()=>open(file),"library-file","Open "+file.name)
      doc.title = file.name
      doc.replaceChildren(cover,name,info)
      tile.append(doc)
      if ("opened_at" in file) {
        const stamp = element("small","library-opened","Opened "+date.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}))
        doc.append(stamp)
        tile.append(button("×",()=>void update(async()=>{
          await account!.adapter(file.team ?? undefined).forget(file.id)
          generation++
          recent = recent.filter(item=>item.id!==file.id)
        }),"star","Remove "+file.name+" from Recent"))
      } else if (trash) {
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
    form.hidden = home || section==="recent" || trash || !editable(role)
    sort.root.hidden = section==="recent"
    const scroll = sidebar.scrollTop
    sidebar.replaceChildren()
    notice.replaceChildren()
    const nav = (id:Section,label:string,count:number,project?:Project)=>{
      const row = element("div","library-row")
      const target = button(label,()=>{
        section=id
        if (id==="recent") refreshRecent()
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
    if (account) nav("recent","Recent",recent.length)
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
    if (section==="recent") notice.textContent=notice.dataset.failed ? "Recent files unavailable." : "Across all workspaces"
    else if (!trash && !editable(role)) notice.textContent="You can edit only files with an editor role. Other files open as local copies."
    if (trash) {
      notice.textContent = "Deleted files are kept for "+data.trash_days+" days."
      if (owner() && deleted.length) notice.append(button("Empty trash…",()=>purge(deleted,true),"danger"))
    }
    drawFiles()
  }

  async function refreshRecent() {
    if (!personal || !modal.isOpen || document.hidden) return
    const id = ++generation
    try {
      const entries = await personal.recent()
      if (id!==generation || !modal.isOpen) return
      if (!recentLoaded || JSON.stringify(entries)!==JSON.stringify(recent) || notice.dataset.failed) {
        recentLoaded = true
        recent = entries
        delete notice.dataset.failed
        if (loaded) draw()
      }
    } catch {
      if (id!==generation || !modal.isOpen) return
      recentLoaded = true
      recent = []
      notice.dataset.failed = "true"
      if (loaded) draw()
    }
  }

  modal.open()
  if (home) modal.body.querySelector<HTMLButtonElement>(".library-new")?.focus()
  else if (!form.hidden) {filename.focus();filename.select()}
  if (personal) {
    window.addEventListener("focus",refreshRecent)
    window.addEventListener("online",refreshRecent)
    document.addEventListener("visibilitychange",refreshRecent)
    timer = window.setInterval(()=>{if(section==="recent") void refreshRecent()},20000)
    void refreshRecent()
  }
  notice.textContent = "Loading files…"
  void server.library().then(result=>{
    if (!modal.isOpen) return
    data = result
    loaded = true
    draw()
  }).catch(()=>{
    if (!modal.isOpen) return
    loaded = true
    draw()
    notice.textContent=form.hidden ? "Workspace unavailable." : "Server unavailable. Save a copy here to sync when connected."
  })
  return modal
}
