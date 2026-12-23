import { storagePanel } from "./admin_storage"
import { Button, Checkbox, Dialog, Input, Select, Toggle } from "@agasyanc/palka/ui"

type Member = {
  id:number, name:string, email:string|null, role:string, suspended_at:string|null,
  pending_approval:boolean, activation_pending:boolean, verified_at:string|null
}
type Backup = { id:string, name:string, bytes:number, at:string, status:string }
type Settings = { registration:string, team_creation:string, guest_access:boolean, guest_storage:boolean, trash_days:number }
type State = {
  me:number, owner:boolean, local:boolean, mode:string, users:Member[], mail:boolean, public_url?:string,
  values:Settings, managed:string[], version:string, backups:Backup[],
  full:boolean, events:{actor:string,operation:string,subject:string,at:string}[]
}
type Tab = "Users" | "Server" | "Storage" | "Backups" | "Activity"
type Action = () => void | Promise<void>

function node<K extends keyof HTMLElementTagNameMap>(tag:K, cls="", text="") {
  const element = document.createElement(tag)
  element.className = cls
  element.textContent = text
  return element
}

export function bindAdmin() {
  const content = document.querySelector<HTMLElement>("#ad-content")!
  const tabs = document.querySelector<HTMLElement>("#ad-tabs")!
  const status = document.querySelector<HTMLElement>("#ad-status")!
  const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')!.content
  let state:State, active:Tab = "Users", busy=false, timer=0, query=""
  let dialog:Dialog|undefined
  const when = (value:string) => new Date(value).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})

  async function request(path:string, data?:object, method=data?"POST":"GET") {
    const response = await fetch(path,{method, cache:"no-store", headers:{
      "Content-Type":"application/json","Accept":"application/json","X-CSRF-Token":csrf
    },body:data && JSON.stringify(data)})
    if (!response.ok) {
      const problem = await response.json().catch(()=>null)
      if (response.status===403 || response.status===401) {
        dialog?.close()
        content.replaceChildren()
        tabs.replaceChildren()
        throw Error("Access denied. Sign in with an authorized account.")
      }
      throw Error(problem?.error || (response.status===409 ? "This record changed or already exists. Refresh and retry." :
        response.status===429 ? "Too many requests. Try again later." : "Request failed. Refresh and try again."))
    }
    return response
  }

  async function run(action:Action) {
    if (busy) return
    busy = true
    status.textContent = ""
    if (dialog) dialog.footer.textContent = ""
    try { await action() }
    catch (error) {
      const target = dialog?.isOpen ? dialog.footer : status
      target.textContent = error instanceof Error ? error.message : "Something went wrong."
    } finally { busy = false }
  }

  function button(label:string, action:Action, cls="") {
    const el = new Button({label,onClick:()=>void run(action)}).element
    el.type = "button"
    if (cls) el.classList.add(cls)
    return el
  }

  function field(label:string,type="text",value="") {
    const element = node("input")
    element.type = type
    new Input({element,label,value})
    element.required = true
    return element
  }

  function popup(title:string) {
    dialog?.close()
    const current = new Dialog({title,onClose:()=>{
      current.body.replaceChildren()
      if (dialog===current) dialog=undefined
    }})
    dialog = current
    current.element.classList.add("ad-dialog")
    current.footer.setAttribute("role","alert")
    current.open()
    return current
  }

  function confirm(title:string, explanation:string, password:boolean, action:(password:string)=>Promise<void>, create=false) {
    const box = popup(title)
    const form = node("form")
    form.method = "post"
    form.append(node("div","ad-muted",explanation))
    const add = (name:string, type:string) => {
      const label = node("label","",name)
      const input = field(name,type)
      label.append(input)
      form.append(label)
      return input
    }
    const name = create ? add("Display name","text") : undefined
    const email = create ? add("Email","email") : undefined
    const secret = password && !state.local ? add("Current password","password") : undefined
    secret?.setAttribute("autocomplete","current-password")
    const submit = new Button({label:title}).element
    submit.type = "submit"
    submit.classList.add("ad-primary")
    form.append(submit)
    box.body.append(form)
    form.addEventListener("keydown",event=>{
      if (event.key==="Enter" && event.target instanceof HTMLInputElement && !event.isComposing) {
        event.preventDefault()
        form.requestSubmit()
      }
    },true)
    form.onsubmit = event=>{
      event.preventDefault()
      void run(async()=>{
        if (name && email) {
          const result = await request("/admin/users",{name:name.value,email:email.value})
          await showLink(result)
        } else await action(secret?.value ?? "")
        box.close()
        await refresh()
      })
    }
    form.querySelector<HTMLElement>("input,button")?.focus()
  }

  async function showLink(response:Response) {
    const {token} = await response.json()
    const box = popup("Set a password")
    const link = field("Private link","text",(state.public_url || location.origin)+"/#reset="+encodeURIComponent(token))
    link.readOnly = true
    box.body.append(node("div","ad-muted","Share privately with the verified account holder. The link works once for 30 minutes."),
      link,button("Copy link",async()=>{await navigator.clipboard.writeText(link.value); box.close()},"ad-primary"))
  }

  function heading(detail:string, action?:HTMLElement) {
    const wrap = node("div","ad-heading")
    const title = node("div")
    title.append(node("h1","",active),node("div","ad-muted",detail))
    wrap.append(title)
    if (action) wrap.append(action)
    content.replaceChildren(wrap)
  }

  function row(title:string, note:string, controls:HTMLElement[]) {
    const line = node("div","ad-row")
    const info = node("div","ad-info")
    info.append(node("strong","",title),node("div","ad-muted",note))
    const actions = node("div","ad-actions")
    actions.append(...controls)
    line.append(info,actions)
    return line
  }

  function users() {
    const team = state.mode==="team"
    heading(team ? state.users.length+" accounts · Server roles are separate from workspace access." :
      "Personal mode has one owner. Registration is closed.",team ? button("Add user",()=>{
        confirm("Create account","Create a regular account even when registration is closed. Share the password link privately.",false,async()=>{},true)
      },"ad-primary") : undefined)
    const search = field("Search users","search",query)
    search.placeholder = "Search by name or email"
    search.required = false
    const list = node("div","ad-list")
    const paint = () => {
      list.replaceChildren()
      for (const user of state.users) {
        if (!(user.name+" "+(user.email || "")).toLowerCase().includes(query.trim().toLowerCase())) continue
        const options:HTMLElement[] = []
        const suspended = !!user.suspended_at
        const status = suspended ? "Suspended" : user.pending_approval ? "Awaiting approval" :
          user.activation_pending ? "Needs password" : state.mail && !user.verified_at ? "Unverified" : "Active"
        options.push(node("span","ad-badge "+(status==="Active" ? "ok" : ""),status))
        if (team && user.id!==state.me && (user.role==="user" || (state.owner && user.role==="admin"))) {
          if (user.pending_approval && !suspended) options.push(button("Approve",async()=>{
            await request("/account/approve",{id:user.id})
            await refresh()
          },"ad-primary"))
          const change = (title:string,operation:string,detail:string,secret=false) => button(title,()=>{
            confirm(title,user.email+" · "+detail,secret,async password=>{
              await request("/admin/users/"+user.id,{operation,password},"PATCH")
            })
          })
          if (!suspended && !user.pending_approval && user.role==="user")
            options.push(button("Reset link",()=>confirm("Create reset link","Verify the identity of "+user.email+" before sharing this link.",true,
              async password=>showLink(await request("/account/admin_reset",{email:user.email,password})))))
          if (state.owner && !suspended && !user.pending_approval && !user.activation_pending)
            options.push(user.role==="admin" ? change("Remove admin","demote","Remove server administration rights and end sessions.",true) :
              change("Make admin","promote","Allow management of regular accounts and end existing sessions.",true))
          options.push(suspended ? change("Restore access","resume","Allow sign-in again.") :
            change("Suspend","suspend","End sessions and revoke unused invitations. Files are preserved."))
        }
        list.append(row(user.name+(user.id===state.me ? " · You" : ""),[user.email,user.role].filter(Boolean).join(" · "),options))
      }
      if (!list.childElementCount) list.append(node("div","ad-empty","No matching accounts"))
    }
    search.oninput=()=>{query=search.value;paint()}
    if (team) content.append(search)
    content.append(list)
    paint()
  }

  function settings() {
    heading("Server policies · "+(state.mail ? "Email delivery configured" : "Email delivery off"))
    const list = node("div","ad-list")
    const values = {...state.values}
    const save = button("Save changes",()=>{
      const changes = Object.fromEntries(Object.entries(values).filter(([key,value])=>value!==state.values[key as keyof Settings]))
      const submit = async()=>{
        await request("/admin/settings",{changes,version:state.version},"PATCH")
        await refresh()
        status.textContent = "Server settings saved."
      }
      if (values.trash_days < state.values.trash_days)
        confirm("Shorten retention","Older trashed files may be permanently deleted at the next cleanup.",false,
          async()=>{await request("/admin/settings",{changes,version:state.version},"PATCH")})
      else return submit()
    },"ad-primary")
    const update = () => {
      save.disabled = JSON.stringify(values)===JSON.stringify(state.values) || !Number.isInteger(values.trash_days) ||
        values.trash_days<1 || values.trash_days>36500
    }
    function option(key:keyof Settings, title:string, note:string, control:HTMLInputElement|HTMLSelectElement) {
      if (state.managed.includes(key)) {
        control.disabled=true
        note="Managed by environment · MAGENTA_"+key.toUpperCase()
      }
      list.append(row(title,note,[control]))
    }
    function select(key:"registration"|"team_creation", title:string, note:string, choices:Record<string,string>) {
      const element=node("select")
      for (const [value,label] of Object.entries(choices)) element.add(new Option(label,value))
      new Select({element,label:title,value:values[key],onChange:value=>{values[key]=value;update()}})
      option(key,title,note,element)
    }
    if (state.mode==="team") {
      select("registration","Registration","Who can create an account",{invite:"Invitation only",open:"Everyone",approval:"Require approval",closed:"Closed"})
      select("team_creation","Create teams","Who can create a shared workspace",{everyone:"All users",admins:"Administrators",disabled:"Nobody"})
    }
    const checks = {} as Record<string,HTMLInputElement>
    for (const key of ["guest_access","guest_storage"] as const) {
      const access = key==="guest_access"
      const title = access ? "Guest editing" : "Guest storage"
      const element = checks[key] = node("input")
      element.type="checkbox"
      new Checkbox({element,label:title,checked:values[key],onChange:checked=>{
        values[key]=checked
        checks.guest_storage.disabled=!values.guest_access || state.managed.includes("guest_storage")
        update()
      }})
      option(key,title,access ? "Allow editing without signing in." : "Save files on the server while guest editing is enabled.",element)
    }
    checks.guest_storage.disabled ||= !values.guest_access
    const days = field("Trash retention in days","number",String(values.trash_days))
    days.min="1"
    days.max="36500"
    days.oninput=()=>{values.trash_days=days.valueAsNumber;update()}
    option("trash_days","Trash retention","Days before permanent removal · 1 to 36,500",days)
    update()
    content.append(list,save)
  }

  function backups() {
    const pending = state.backups.some(item=>item.status==="pending")
    const create = button("Create backup",()=>confirm("Create backup",
      state.full ? "Snapshot each database and copy uploads while the server is online. For a coordinated offline backup use bin/backup." :
        "Save a snapshot of the local SQLite database. This includes all server documents and accounts.",true,
      async password=>{await request("/admin/backups",{password})}),"ad-primary")
    create.disabled = pending
    heading(state.full ? "Online snapshots · Keep the original Rails key separately." : "Local SQLite snapshots · Browser drafts stay on this device.",create)
    const list = node("div","ad-list")
    for (const item of state.backups) {
      const actions:HTMLElement[]=[]
      if (item.status==="ready") actions.push(button("Download",()=>confirm("Download backup",
        "This file contains private data and is not encrypted. Store it securely.",true,async password=>{
          const response=await request("/admin/backups/"+item.id+"/download",{password})
          const link=node("a")
          link.download=item.name
          link.href=URL.createObjectURL(await response.blob())
          link.click()
          setTimeout(()=>URL.revokeObjectURL(link.href),30000)
        })))
      if (item.status!=="pending") actions.push(button("Delete",()=>confirm("Delete backup",
        "Permanently remove "+item.name+" from this server?",true,async password=>{
          await request("/admin/backups/"+item.id,{password},"DELETE")
        }),"ad-danger"))
      list.append(row(when(item.at),item.status==="ready" ? item.name+" · "+(item.bytes/1048576).toFixed(2)+" MB" :
        item.status==="pending" ? "Waiting for the worker or preparing the snapshot…" : "Failed · Check the worker logs.",actions))
    }
    if (!list.childElementCount) list.append(node("div","ad-empty","No snapshots yet"))
    content.append(list,node("div","ad-muted",state.full ?
      "Download a snapshot and restore it to an empty installation with bin/restore. Snapshots on this server share its disk. Keep a copy off-site." :
      "To restore locally, stop the server and keep a copy of the old database and its WAL files. Use the downloaded file as the database in a fresh checkout with the same secret."))
    if (pending) timer=window.setTimeout(()=>{if (active==="Backups" && !dialog) void run(refresh)},2500)
  }

  async function refresh() {
    clearTimeout(timer)
    state = await (await request("/admin/state")).json()
    const me=state.users.find(u=>u.id===state.me)!
    document.querySelector("#ad-identity")!.replaceChildren(node("strong","",me.name),node("div","ad-muted",me.role+" · "+state.mode))
    tabs.replaceChildren()
    const available:Tab[]=state.owner ? ["Users","Server","Storage","Backups","Activity"] : ["Users"]
    if (!available.includes(active)) active="Users"
    for (const tab of available) {
      const toggle=new Toggle({label:tab,controlled:true,onChange:()=>{
        if (busy) return
        active=tab
        void run(refresh)
      }})
      toggle.pressed=tab===active
      tabs.append(toggle.element)
    }
    if (active==="Users") users()
    if (active==="Server") settings()
    if (active==="Storage") {
      heading("All workspaces · Logical usage and server maintenance",button("Refresh",refresh))
      const poll=(action:Action)=>{
        timer=window.setTimeout(()=>{
          if (active!=="Storage") return
          if (dialog || busy) poll(action)
          else void run(action)
        },2000)
      }
      await storagePanel({content,request,button,confirm,refresh,poll,run})
    }
    if (active==="Backups") backups()
    if (active==="Activity") {
      heading("Most recent 100 administrative actions")
      const list=node("div","ad-list")
      for (const event of state.events)
        list.append(row(event.operation,event.actor+" · "+event.subject,[node("time","ad-muted",when(event.at))]))
      if (!state.events.length) list.append(node("div","ad-empty","No activity yet"))
      content.append(list)
    }
  }
  void run(refresh)
}
