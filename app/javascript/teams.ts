import { Button, Dialog, Input, Select } from "@agasyanc/palka/ui"

export type Team = { id:number, key:string, name:string, role:string }
export type TeamContext = { team:Team, mail:boolean, public_url?:string }
type Target = {kind:"project"|"file", resource_id:number, name:string}
type Member = { id:number, name:string, email:string, role:string, self:boolean, rule?:string }
type Invite = { id:number, email?:string, role:string, expires_at:string, project_id?:number, server_file_id?:number }
type Details = Team & { members?:Member[], invitations?:Invite[] }
type Picker = { current?:Team, select:(team?:Team)=>void, canCreate:boolean, token?:string }
type Options = { mail:boolean, public_url?:string } & (Picker | {team:Team,target:Target})

export const editable = (role?:string)=>!role || ["editor","admin","owner"].includes(role)
const title = (role:string)=>role[0].toUpperCase()+role.slice(1)
const roles = ["viewer","commenter","editor"]

export function teamPanel(options:Options) {
  const picker = "select" in options ? options : undefined
  const target = "target" in options ? options.target : undefined
  const dialog = new Dialog({title:"Workspaces"})
  dialog.element.id = "team-dialog"
  const body = dialog.body
  const error = document.createElement("div")
  error.setAttribute("role","alert")
  dialog.footer.append(error)
  dialog.open()

  async function request<T=void>(path:string,method="GET",data?:object):Promise<T> {
    const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? ""
    const response = await fetch("/account/teams"+path,{
      method,cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(20000),
      headers:{"Content-Type":"application/json","Accept":"application/json","X-CSRF-Token":csrf},
      body:data ? JSON.stringify(data) : undefined
    })
    const result = await response.json().catch(()=>null)
    if (!response.ok) throw new Error(result?.error || (response.status===404 ?
      "This link or workspace is unavailable. Check your account and invitation." :
      response.status===403 ? "Access denied. Check your role and password." :
      response.status===429 ? "Too many attempts. Try again later." : "Check the details and try again."))
    return result
  }

  async function run(task:()=>unknown) {
    if (body.inert) return
    body.inert = true
    error.textContent = ""
    try { await task() }
    catch (e) { error.textContent = e instanceof Error ? e.message : "Request failed" }
    finally { body.inert=false }
  }

  function page(label:string) {
    dialog.title = label
    dialog.element.setAttribute("aria-label",label)
    body.replaceChildren()
    body.scrollTop = 0
  }
  function note(text:string) {
    const row = document.createElement("small")
    row.textContent = text
    body.append(row)
  }
  function button(label:string,task:()=>unknown,style="") {
    const node = new Button({label,onClick:()=>void run(task)}).element
    if (style) node.classList.add(style)
    body.append(node)
    return node
  }
  function field(label:string,value="",type="text") {
    const input = document.createElement("input")
    input.type=type
    if (type==="password") input.autocomplete="current-password"
    const wrapper = document.createElement("label")
    wrapper.append(label,input)
    new Input({element:input,value,label})
    body.append(wrapper)
    return input
  }
  function select(label:string,items:string[],value:string) {
    const control = new Select({label,options:items.map(item=>({label:title(item),value:item})),value})
    body.append(control.root)
    return control
  }
  function choose(team?:Team) {
    if (!dialog.isOpen) return
    picker?.select(team)
    dialog.close()
  }
  function join(token="") {
    page("Join workspace")
    const input = field("Invitation link or code",token)
    button("Accept invitation",async()=>{
      const token = input.value.trim().split("#team=").pop()
      choose(await request<Team>("/accept","POST",{token}))
    },"primary")
    button("Back",list)
  }

  async function list() {
    const teams = await request<Team[]>("")
    page("Workspaces")
    note("The canvas stays open. Server files and pending saves belong to the selected workspace.")
    button("Personal",()=>choose(),picker?.current ? "" : "active")
    for (const team of teams) {
      const row = document.createElement("div")
      row.className="team-row"
      row.append(button(team.name+" · "+title(team.role),()=>choose(team),picker?.current?.id===team.id ? "active" : ""),
        button("•••",()=>details(team.id)))
      row.lastElementChild!.setAttribute("aria-label","Manage "+team.name)
      body.append(row)
    }
    if (picker?.canCreate) button("New workspace",()=>{
      page("New workspace")
      const name = field("Workspace name")
      name.maxLength=80
      button("Create workspace",async()=>choose(await request<Team>("","POST",{name:name.value.trim()})),"primary")
      button("Cancel",list)
    },"primary")
    button("Join with a link",()=>join())
  }

  function invite(team:Team) {
    page(target ? "Invite to "+target.name : "Invite to "+team.name)
    note(target ? "Access is limited to this "+(target.kind==="file" ? "document." : "project.") :
      "This grants workspace access. Each link can be used once within seven days.")
    note("The server’s registration policy applies to new accounts.")
    const email = field("Email · optional","","email")
    const role = select("Role",!target && team.role==="owner" ? [...roles,"admin"] : roles,"viewer")
    note("Commenters can view files and participate in discussions.")
    const back = ()=>target ? access(team,target) : details(team.id)
    async function issue(send_mail=false) {
      if (!email.reportValidity() || (send_mail && !email.value)) throw new Error("Enter a valid email address.")
      const result = await request<{token:string}>("/"+team.id+"/invite","POST",{
        email:email.value,role:role.value,send_mail,kind:target?.kind,resource_id:target?.resource_id
      })
      page("Invitation created")
      note("Share privately. This link is shown once and expires in seven days.")
      const link = field("Invitation link",(options.public_url || location.origin)+"/#team="+result.token)
      link.readOnly = true
      button("Copy link",async()=>{await navigator.clipboard.writeText(link.value);note("Copied to clipboard.")},"primary")
      button("Done",back)
    }
    button("Create link",()=>issue(),"primary")
    if (options.mail) button("Send invitation by email",()=>issue(true))
    button("Back",back)
  }

  function memberPage(team:Team,member:Member) {
    page(member.name)
    note(member.email+" · "+title(member.role))
    const path = "/"+team.id
    const role = select("Workspace role",team.role==="owner" ? [...roles,"admin"] : roles,
      member.role==="limited" ? "viewer" : member.role)
    if (member.role==="limited") note("Saving this role grants access beyond individual shared items.")
    const back = ()=>details(team.id)
    button("Save role",async()=>{
      await request(path+"/member_role","PATCH",{membership_id:member.id,role:role.value})
      await back()
    },"primary")
    if (team.role==="owner" && member.role!=="limited") button("Transfer ownership…",()=>{
      page("Transfer ownership")
      note(member.email+" will own this workspace. You will become an admin.")
      const password = field("Your password","","password")
      button("Confirm transfer",async()=>{
        await request(path+"/transfer","POST",{membership_id:member.id,password:password.value})
        choose(await request<Team>(path))
      },"danger")
      button("Cancel",back)
    })
    button("Remove member…",()=>{
      page("Remove "+member.name+"?")
      note("This also removes their individual permissions, favorites and pending invitations they issued.")
      button("Remove member",async()=>{
        await request(path+"/remove_member","DELETE",{membership_id:member.id})
        await back()
      },"danger")
      button("Cancel",back)
    },"danger")
    button("Back",back)
  }

  async function details(id:number) {
    const path = "/"+id
    const team = await request<Details>(path)
    page(team.name)
    note("Your role · "+title(team.role))
    if (team.members) {
      button("Invite member",()=>invite(team),"primary")
      button("Rename workspace",()=>{
        page("Rename workspace")
        const name = field("Workspace name",team.name)
        button("Rename",async()=>{
          const updated = await request<Team>(path,"PATCH",{name:name.value})
          if (picker?.current?.id===id) picker.select(updated)
          await list()
        },"primary")
        button("Back",()=>details(id))
      })
      note("Members")
      for (const m of team.members) {
        const label = m.name+" · "+m.email+" · "+title(m.role)
        if (m.self || m.role==="owner" || (m.role==="admin" && team.role!=="owner")) note(label)
        else button(label,()=>memberPage(team,m))
      }
      if (team.invitations?.length) note("Pending invitations")
      for (const link of team.invitations ?? []) {
        const scope = link.project_id ? "Project "+link.project_id : link.server_file_id ? "Document "+link.server_file_id : "Workspace"
        note([scope,link.email || "Any email",title(link.role),new Date(link.expires_at).toLocaleDateString()].join(" · "))
        button("Revoke",async()=>{
          await request(path+"/revoke","DELETE",{invitation_id:link.id})
          await details(id)
        },"danger")
      }
    }
    const owner = team.role==="owner"
    button(owner ? "Delete workspace…" : "Leave workspace…",()=>{
      page(owner ? "Delete empty workspace?" : "Leave workspace?")
      note(owner ? "Remove all files, trash and projects first." : "You will need another invitation to rejoin.")
      const password = owner ? field("Your password","","password") : undefined
      button(owner ? "Delete workspace" : "Leave workspace",async()=>{
        if (owner) await request(path,"DELETE",{password:password!.value})
        else await request(path+"/remove_member","DELETE",{leave:true})
        if (picker?.current?.id===id) choose()
        else await list()
      },"danger")
      button("Cancel",()=>details(id))
    },"danger")
    button("Back",list)
  }

  async function access(team:Team,target:Target) {
    const query = {kind:target.kind,resource_id:target.resource_id}
    const path = "/"+team.id
    const data = await request<{restricted:boolean,members:Member[]}>(path+"/access?kind="+target.kind+"&resource_id="+target.resource_id)
    page("Access · "+target.name)
    const apply = async (change:object)=>{
      await request(path+"/permissions","PATCH",{...query,...change})
      await access(team,target)
    }
    note(data.restricted ? "Restricted. Only the owner and people granted access can open this item." :
      "Inherits access from its parent. A document rule overrides its project rule.")
    if (team.role==="owner") button(data.restricted ? "Enable inheritance" : "Restrict access",()=>apply({restricted:!data.restricted}))
    button("Invite to "+(target.kind==="file" ? "document" : "project"),()=>invite(team),"primary")
    for (const member of data.members) {
      if (member.role==="owner" || member.self || (team.role!=="owner" && member.role==="admin")) continue
      note(member.name+" · "+member.email+" · "+title(member.role))
      const role = select("Access for "+member.name,["inherit",...roles,"none"],member.rule || "inherit")
      button("Apply to "+member.name,()=>apply({membership_id:member.id,role:role.value}))
    }
    button("Done",()=>dialog.close())
  }

  if ("team" in options) void run(()=>access(options.team,options.target))
  else if (options.token) join(options.token)
  else void run(list)
  return dialog
}
