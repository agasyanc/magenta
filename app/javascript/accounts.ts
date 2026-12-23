import { notify } from "./notifications"
import { teamPanel, type Team } from "./teams"
import { Button, Dialog, Input } from "@agasyanc/palka/ui"
import { Outbox } from "./files/outbox"
import { ServerStorageAdapter, type LibraryAccount } from "./files/storage"

type Login = { id:number, current:boolean, device:string, created_at:string, last_active_at:string }
type User = { name:string, email:string|null, role:string, local_profile:boolean, verified_at:string|null }
type State = {
  teams:Team[], can_create_team:boolean, login_id?:number,
  user:User|null, mode:string, registration:string, guest:boolean, mail:boolean, can_setup:boolean, can_convert:boolean,
  public_url?:string, workspace?:string, guest_key?:string, count:number, csrf:string
}
type Result = State & { codes?:string[], pending?:boolean, moved?:number }
type Action = () => unknown
type Switch = (adapter:ServerStorageAdapter|undefined, claimed?:string, account?:LibraryAccount)=>void

export function bindAccount(change?:Switch, start?:()=>void) {
  const trigger = document.querySelector<HTMLButtonElement>("#account")
  if (!trigger) return
  const meta = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
  let state:State = JSON.parse(trigger.dataset.state!)
  trigger.removeAttribute("data-state")
  let dialog:Dialog
  let form:HTMLFormElement
  let busy = false
  const locked = !change
  const home = new URLSearchParams(location.search).has("canvas") ? "/?canvas" : "/"
  const error = document.createElement("div")
  error.setAttribute("role","alert")
  const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("magenta-account") : undefined
  let changed = false
  let current:Team|undefined
  let inviteToken = new URLSearchParams(location.hash.slice(1)).get("team") || ""
  const switcher = new Button({label:"Personal",onClick:()=>workspaces()}).element
  switcher.id = "workspace-switch"
  trigger.after(switcher)
  const storageKey = ()=>"magenta-team-"+state.workspace
  function select(team?:Team,claimed?:string) {
    current = team
    if (state.workspace) {
      try {
        if (team) sessionStorage.setItem(storageKey(),team.key)
        else sessionStorage.removeItem(storageKey())
      } catch { /* Tab storage can be disabled. */ }
    }
    const csrf = meta?.content ?? ""
    const adapter = (item?:Team)=>item ?
      new ServerStorageAdapter("/teams/"+item.id+"/server_files",csrf,item.key,{team:item,mail:state.mail,public_url:state.public_url}) :
      new ServerStorageAdapter("/server_files",csrf,state.workspace)
    change?.(state.workspace ? adapter(team) : undefined,claimed,
      state.user ? {teams:state.teams,adapter,select} : undefined)
    identity()
  }
  function workspaces(token?:string) {
    if (changed || !state.user || state.mode!=="team") return
    teamPanel({mail:state.mail,public_url:state.public_url,current,canCreate:state.can_create_team,token,select})
  }

  async function request<T=void>(action:string, data?:object, method=data?"POST":"GET"):Promise<T> {
    const response = await fetch("/account"+action,{
      method,credentials:"same-origin",cache:"no-store",
      headers:{"X-CSRF-Token":meta?.content ?? "","Content-Type":"application/json","Accept":"application/json"},
      body:data && JSON.stringify(data)
    })
    const body = await response.json().catch(()=>null)
    if (!response.ok) throw new Error(body?.error || (response.status===429 ? "Too many attempts. Try again later." :
      response.status===403 ? "Access denied. Check your account and permissions." : "Request failed. Check your details or refresh the page."))
    return body
  }

  async function run(action:Action) {
    if (busy) return
    busy = true
    error.textContent = ""
    if (dialog) { dialog.body.inert = true; dialog.header.inert = true }
    try { await action() }
    catch (e) { error.textContent = e instanceof Error ? e.message : "Could not complete the request." }
    finally { busy = false; if (dialog) { dialog.body.inert = false; dialog.header.inert = false } }
  }

  function page(title:string, text?:string) {
    if (!dialog?.isOpen) {
      dialog = new Dialog({title, onClose:()=>{
        dialog.body.replaceChildren()
        if (locked && state.user && !inviteToken) location.replace(home)
      }})
      dialog.element.id = "account-dialog"
      dialog.element.addEventListener("cancel",e=>{ if (busy) e.preventDefault() })
      dialog.open()
    }
    dialog.title = title
    dialog.element.setAttribute("aria-label",title)
    form = document.createElement("form")
    form.onsubmit = e=>e.preventDefault()
    dialog.body.replaceChildren(form)
    error.textContent = ""
    dialog.footer.replaceChildren(error)
    if (text) note(text)
    const current = form
    requestAnimationFrame(()=>{
      if (current === form && !current.contains(document.activeElement)) {
        current.querySelector<HTMLElement>("input,button")?.focus()
      }
    })
  }

  function note(text:string) {
    const line = document.createElement("div")
    line.className = "account-note"
    line.textContent = text
    form.append(line)
  }

  function field(name:string,label:string,type="text",optional=false,value="") {
    const box = document.createElement("label")
    const input = document.createElement("input")
    input.type = type
    input.name = name
    input.required = !optional
    input.maxLength = name==="name" ? 80 : type==="password" ? 72 : 512
    input.setAttribute("autocomplete",type==="password" ? (label.startsWith("New") ? "new-password" : "current-password") :
      name==="email" ? "email" : name==="name" ? "name" : "off")
    new Input({element:input,label,value})
    input.addEventListener("keydown",event=>{
      if (event.key==="Enter" && !event.isComposing) {event.preventDefault();form.requestSubmit()}
    },true)
    box.append(label,input)
    form.append(box)
    return input
  }

  function button(label:string,action:Action,primary=false) {
    const control = new Button({label,onClick:()=>void run(action)}).element
    control.type = "button"
    if (primary) control.classList.add("primary")
    form.append(control)
    return control
  }

  function submit(label:string,action:(data:Record<string,string>)=>Promise<unknown>) {
    const target = form
    target.onsubmit = e=>{
      e.preventDefault()
      const fields = Object.fromEntries(new FormData(target)) as Record<string,string>
      void run(()=>action(fields))
    }
    const control = new Button({label}).element
    control.type = "submit"
    control.classList.add("primary")
    target.append(control)
  }

  function identity() {
    const user = state.user
    switcher.hidden = !user || state.mode!=="team" || locked
    switcher.textContent = current?.name ?? "Personal"
    switcher.setAttribute("aria-label","Workspaces · "+switcher.textContent)
    trigger!.textContent = user ? user.name.slice(0,1).toUpperCase() : "Sign in"
    trigger!.setAttribute("aria-label",user ? "Account · "+user.name : "Sign in")
    trigger!.classList.toggle("avatar",!!user)
    const template = document.querySelector<HTMLTemplateElement>("#server-content")?.content
    const caption = template?.querySelector("[data-owner]")
    if (caption) caption.textContent = current ? current.name+" · "+current.role : (user ? "Personal workspace." : "Access is tied to this browser’s cookie.")+" Keep a local backup."
    const link = template?.querySelector("a")
    if (link) link.hidden = !user || !state.guest_key
  }

  function apply(result:Result,claimed?:string) {
    const {codes,pending,moved,...next} = result
    state = next
    if (meta) meta.content = state.csrf
    select(claimed ? undefined : state.teams.find(t=>t.key===current?.key),claimed)
    if (!claimed) channel?.postMessage(state.workspace ?? null)
  }

  function saveSecret(text:string,filename?:string) {
    const output = document.createElement("pre")
    output.textContent = text
    form.append(output)
    button("Copy",async()=>{
      await navigator.clipboard.writeText(text)
      note("Copied to clipboard.")
    })
    if (filename) button("Download codes",()=>{
      const link = document.createElement("a")
      link.href = URL.createObjectURL(new Blob([text+"\n"],{type:"text/plain"}))
      link.download = filename
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),10000)
    })
  }

  function afterLogin() {
    if (inviteToken && locked) location.replace("/#team="+encodeURIComponent(inviteToken))
    else if (inviteToken) {
      dialog.close()
      workspaces(inviteToken)
      inviteToken=""
    }
    else if (state.count && state.guest_key) claim()
    else if (locked) location.replace(home)
    else {dialog.close(); if (home==="/") start?.()}
  }

  function codes(result:Result) {
    page("Save recovery codes","Each code works once. Keep these somewhere safe. You won’t see them again.")
    saveSecret(result.codes!.join("\n"),"magenta-recovery.txt")
    if (result.pending) note("Your account is waiting for administrator approval.")
    if (state.mail && !state.user?.verified_at) note("Check your inbox to verify your email for recovery.")
    button("I’ve saved my codes",!state.user ? login : afterLogin,true)
  }

  function login() {
    page("Sign in",inviteToken ? "Sign in to accept the workspace invitation." : "Access your documents on this Magenta server.")
    field("email","Email","email")
    field("password","Password","password")
    submit("Sign in",async data=>{apply(await request<Result>("/login",data));afterLogin()})
    button("Forgot password?",()=>recovery())
    if (state.can_setup) button("Set up this server…",()=>{ window.open("/setup","_blank","noopener") })
    if (state.registration!=="closed") button(state.registration==="invite" && !inviteToken ? "Use invitation" : "Create account",()=>register(inviteToken))
  }

  function register(token="",convert=false) {
    const invite = !convert && (state.registration==="invite" || !!token)
    page(convert ? "Enable Team mode" : "Create account",convert ?
      "Keep your workspace and become the server owner. Automatic sign-in will end. Save your password before continuing." :
      state.registration==="approval" ? "An administrator must approve your account." : undefined)
    if (invite) field("invitation","Invitation link or code","text",false,token)
    field("name","Name","text",false,state.user?.name ?? "")
    field("email","Email","email")
    field("password","New password · 12–72 characters","password").minLength = 12
    submit(convert ? "Enable Team and set password" : "Create account",async data=>{
      if (invite) data.invitation = data.invitation.split(/#(?:invite|team)=/).pop()!.trim()
      const result = await request<Result>(convert ? "/enable_team" : "/register",data)
      inviteToken = ""
      apply(result)
      if (result.user && result.teams.length===1) select(result.teams[0])
      codes(result)
    })
    button(convert ? "Cancel" : "Back to sign in",convert ? profile : login)
  }

  function recovery(token="",mail=false) {
    page("Recover access",token ? "Choose a new password. Previous recovery codes will expire." :
      mail ? "Request a reset link for your verified email." : "Use one of your saved recovery codes. If you have none, contact your server owner.")
    if (!token) field("email","Email","email")
    if (!mail) {
      if (!token) field("code","Recovery code")
      field("password","New password · 12–72 characters","password").minLength = 12
    }
    submit(mail ? "Send reset link" : "Reset password",async data=>{
      await request(mail ? "/recover" : "/reset",{...data,token})
      page(mail ? "Check your email" : "Password updated",mail ?
        "If the address is verified, a reset link will arrive shortly." : "Sign in with your new password.")
      button("Sign in",login,true)
    })
    if (state.mail && !token) button(mail ? "Use recovery code" : "Email a reset link",()=>recovery("",!mail))
    button("Back to sign in",login)
  }

  function claim() {
    page("Move browser files?",state.count+" server files belong to this browser. Move them and their version history to "+(state.user?.email || "your local profile")+"? Local drafts stay on this device.")
    button("Move files",async()=>{
      const key = state.guest_key!
      if (typeof indexedDB!=="undefined" && (await new Outbox(key).list()).length)
        throw new Error("Finish pending saves in the guest workspace first.")
      const result = await request<Result>("/claim",{guest_key:key,workspace:state.workspace,count:state.count})
      apply(result,key)
      page("Files moved","Moved "+result.moved+" files into your personal workspace.")
      button("Done",()=>dialog.close(),true)
    },true)
    button("Later",()=>dialog.close())
  }

  function accessLink(kind:string,token:string) {
    page(kind==="invite" ? "Invitation created" : "Password reset link",kind==="invite" ?
      "Share this link privately. It expires in seven days and works once." :
      "Share only after verifying identity. This link expires in 30 minutes.")
    saveSecret((state.public_url || location.origin)+"/#"+kind+"="+encodeURIComponent(token))
    button("Done",profile,true)
  }

  async function invitations() {
    const rows = await request<{email:string|null,id:number,expires_at:string}[]>("/invitations")
    page("Invitations","Links allow one registration and expire in seven days.")
    if (state.registration!=="closed") {
      const email = field("email","Email · optional","email",true)
      submit("Create link",async data=>accessLink("invite",(await request<{token:string}>("/invitations",data)).token))
      if (state.mail) button("Send invitation by email",async()=>{
        if (!email.value || !email.reportValidity()) throw new Error("Enter an email address.")
        accessLink("invite",(await request<{token:string}>("/invitations",{email:email.value,send_mail:true})).token)
      })
    }
    if (rows.length) note("Active invitations")
    for (const row of rows) {
      note((row.email || "Any email")+" · "+new Date(row.expires_at).toLocaleDateString())
      button("Revoke",async()=>{await request("/invitations/"+row.id,undefined,"DELETE");await invitations()})
    }
    button("Back",profile)
  }

  async function approvals() {
    const users = await request<{id:number,email:string}[]>("/pending")
    page("Registration requests",users.length ? undefined : "No pending requests.")
    for (const user of users) button("Approve "+user.email,async()=>{
      await request("/approve",{id:user.id})
      await approvals()
    })
    button("Back",profile)
  }

  function sessionTime(value:string) {
    return new Date(value).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"medium"})
  }

  function confirmEnd(login?:Login) {
    const title = login ? "End session" : "End all other sessions"
    page(title,login ? login.device+" · First seen "+sessionTime(login.created_at)+" · Last active "+sessionTime(login.last_active_at) :
      "Only this browser will stay signed in. Other devices will need to sign in again.")
    note("Live editing will stop on the signed-out devices. Local files and browser drafts stay on those devices.")
    button(title,async()=>{
      await request("/sessions/"+(login?.id ?? "others"),undefined,"DELETE")
      await sessions()
    }).classList.add("danger")
    button("Cancel",sessions)
  }

  async function sessions() {
    const list = await request<Login[]>("/sessions")
    if (!dialog.isOpen || changed) return
    page("Devices and sessions","Each browser profile has its own session. Tabs in the same profile share a session.")
    const current = list.find(entry=>entry.current)
    for (const login of [current,...list.filter(entry=>!entry.current)]) {
      if (!login) continue
      const row = document.createElement("section")
      row.className = "login-device"
      const name = document.createElement("strong")
      name.textContent = login.device
      row.append(name)
      if (login.current) {
        const badge = document.createElement("span")
        badge.textContent = "This session"
        row.append(badge)
      } else {
        const end = button("End session",()=>confirmEnd(login))
        end.classList.add("danger")
        end.title = login.device+" · "+sessionTime(login.created_at)
        row.append(end)
      }
      const active = document.createElement("small")
      active.textContent = "Last active "+sessionTime(login.last_active_at)
      const created = document.createElement("small")
      created.textContent = "First seen "+sessionTime(login.created_at)
      row.append(active,created)
      form.append(row)
    }
    if (list.length===1) note("No other active sessions.")
    button("End all other sessions",()=>confirmEnd()).classList.add("danger")
    button("Refresh",sessions)
    button("Back",profile)
  }

  function profile() {
    const user = state.user!
    page(user.name,user.local_profile ? "Local profile · Personal mode" : user.email+" · "+user.role)
    if (user.role==="owner" || (state.mode==="team" && user.role==="admin"))
      button("Administration",()=>{ window.open("/admin","_blank","noopener") })
    if (state.mode==="team") button("Workspaces",()=>{dialog.close();workspaces()})
    if (state.guest_key) button(state.count ? "Move browser files ("+state.count+")" : "Check for browser files",async()=>{
      const fresh = await request<State>("")
      if (fresh.workspace !== state.workspace) throw new Error("Session changed. Reload the page.")
      state = fresh
      if (state.count) claim()
      else note("No guest server files to move.")
    },!!state.count)
    if (state.guest_key) button("Open guest workspace",()=>window.open("/guest","_blank","noopener"))
    if (user.local_profile) {
      if (state.can_convert) button("Enable Team mode…",()=>register("",true))
      else note("Mode is managed by environment.")
      return
    }
    button("Devices and sessions",sessions)
    if (state.mail && !user.verified_at) button("Verify email",async()=>{
      await request("/send_verification",{})
      note("Check your email for a verification link.")
    })
    if (state.mode==="team" && user.role!=="user") {
      button("Invitations",invitations)
      button("Registration requests",approvals)
      button("Help a user recover access",()=>{
        page("User recovery","Verify the person’s identity before providing a reset link. Only regular user accounts are eligible.")
        field("email","User email","email")
        field("password","Your password","password")
        submit("Create reset link",async data=>accessLink("reset",(await request<{token:string}>("/admin_reset",data)).token))
        button("Back",profile)
      })
    }
    button("Replace recovery codes",()=>{
      page("Replace recovery codes","All previous codes will stop working.")
      field("password","Password","password")
      submit("Create new codes",async data=>codes(await request<Result>("/codes",data)))
      button("Back",profile)
    })
    note("Signing out closes this canvas. Download unsaved edits first. Drafts stay on this device.")
    button("Sign out",async()=>{
      await request<Result>("/logout",{})
      channel?.postMessage(null)
      disconnected()
      location.replace(home)
    }).classList.add("danger")
  }

  function open() {
    if (changed) {
      page("Account changed","This session ended or changed. Download unsaved edits, then reload to reconnect.")
      return
    }
    if (state.user) profile()
    else login()
  }

  identity()
  if (change) {
    let saved:string|null = null
    try { saved = sessionStorage.getItem(storageKey()) } catch { /* Optional preference */ }
    const team = state.teams.find(item=>item.key===saved)
    select(team)
  }
  new Button({element:trigger,onClick:open})
  function disconnected() {
    if (changed) return
    changed = true
    switcher.hidden=true
    document.querySelector<HTMLDialogElement>("#team-dialog")?.close()
    change?.(undefined)
    dialog?.close()
    trigger!.textContent = "Reconnect"
    trigger!.setAttribute("aria-label","Reconnect")
    trigger!.classList.remove("avatar")
    notify("Session ended · Server sync paused. Your canvas stays open.","error")
  }
  if (channel) channel.onmessage = disconnected
  let checking = false, active = false
  async function checkSession() {
    const user = state.user
    if (!user || user.local_profile || changed || checking || busy || !navigator.onLine) return
    checking = true
    try {
      const response = await fetch("/account/sessions/current"+(active ? "?active=1" : ""),{cache:"no-store",signal:AbortSignal.timeout(10000)})
      const id = response.ok ? (await response.json()).id : undefined
      if (state.user!==user || busy) return
      if (response.status===401 || response.status===403 || (response.ok && id!==state.login_id)) disconnected()
      if (response.ok) active = false
    } catch { /* A network outage does not end a session. */ }
    finally { checking = false }
  }
  window.addEventListener("online",checkSession)
  window.addEventListener("focus",checkSession)
  window.addEventListener("magenta:session-check",checkSession)
  window.addEventListener("pointerdown",()=>{active=true})
  window.addEventListener("keydown",()=>{active=true})
  window.setInterval(()=>{if (!document.hidden) void checkSession()},30000)
  const link = new URLSearchParams(location.hash.slice(1))
  const token = link.get("invite") || link.get("reset") || link.get("verify")
  if (inviteToken) {
    history.replaceState(null,"",location.pathname+location.search)
    if (state.user) {workspaces(inviteToken);inviteToken=""}
    else login()
  } else if (token) {
    history.replaceState(null,"",location.pathname+location.search)
    if (link.has("verify")) {
      page("Verify email")
      button("Confirm email",async()=>{
        await request("/verify",{token})
        page("Email verified")
        button(state.user ? "Done" : "Sign in",state.user ? ()=>dialog.close() : login,true)
      },true)
    } else if (state.user) {
      page("Already signed in","Open this link in a signed-out browser to continue.")
      saveSecret(location.origin+"/#"+link.toString())
    } else if (link.has("reset")) recovery(token)
    else register(token)
  } else if (locked) login()
  else if (state.user && home==="/") start?.()
}
