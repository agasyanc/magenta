import { Button, Dialog } from "@agasyanc/palka/ui"
import { newId } from "../document"
import type { Checkpoint } from "../editor"
import { notify } from "../notifications"
import type { DraftManager } from "./drafts"
import { enqueue, latest, Outbox, type Pending, type Result, SyncQueue } from "./outbox"
import type { LocalStorageAdapter, Payload, ServerHandle, ServerStorageAdapter } from "./storage"

type Binding = {id:string,request:string,name:string,state:Checkpoint,previous?:ServerHandle}
type Server = Pick<ServerStorageAdapter,"write"|"workspace">

export function bindSync(server:Server,local:LocalStorageAdapter,manager:DraftManager,
  destinations:WeakMap<object,ServerHandle>,openLocal:(content:string)=>void,attach?:(file:ServerHandle,state:Checkpoint)=>void) {
  const workspace = server.workspace
  const badge = document.getElementById("sync-state")
  if (!workspace || !badge) return
  const life = new AbortController()
  const {signal} = life
  const db = new Outbox(workspace)
  const sessions = new WeakMap<object,Binding>()
  const pending = new Map<string,Binding>()
  const channel = typeof BroadcastChannel!=="undefined" ? new BroadcastChannel("magenta-sync-"+workspace) : undefined
  let modal:Dialog|undefined
  let running=false, again=false, delay=2000
  let timer:ReturnType<typeof setTimeout>|undefined

  function receive(event:Result) {
    if (signal.aborted) return
    const link = pending.get(event.id)
    if (!link || link.request!==event.request) return
    if (event.replacement) {
      link.request=event.replacement
      link.previous=undefined
      return
    }
    const session = link.state.session
    pending.delete(event.id)
    if (sessions.get(session)!==link) return
    sessions.delete(session)
    if (event.denied!==undefined && destinations.get(session)?.id===event.denied) {
      destinations.delete(session)
      manager.cancelQueued(session)
      notify("Server file unavailable. Your edits are now a local draft.","error")
    } else if (event.saved) {
      destinations.set(session,event.saved)
      attach?.(event.saved,link.state)
      manager.saved(link.state,event.saved.name,true)
    } else manager.cancelQueued(session,destinations.get(session)?.name)
  }
  const queue = new SyncQueue(db,server,event=>{
    receive(event)
    if (!signal.aborted) channel?.postMessage(event)
  })
  if (channel) channel.onmessage = e=>{
    if (e.data) receive(e.data)
    void status()
  }

  async function status() {
    try {
      const rows = await db.list()
      if (signal.aborted) return false
      const blocked = rows.some(row=>row.issue)
      badge!.hidden = !rows.length
      badge!.dataset.blocked = String(blocked)
      badge!.textContent = (blocked ? "Sync needs attention" : running ? "Syncing" :
        navigator.onLine ? "Pending sync" : "Offline") + " · "+rows.length
      return rows.some(row=>!row.issue)
    } catch {
      if (signal.aborted) return false
      badge!.hidden=false
      badge!.textContent="Sync storage unavailable"
      return false
    }
  }

  async function drain() {
    if (signal.aborted) return
    if (running) {again=true;return}
    clearTimeout(timer)
    if (!navigator.onLine) { await status();return }
    running=true
    void status()
    try {
      if (navigator.locks) await navigator.locks.request("magenta-sync-"+workspace,()=>queue.pump())
      else await queue.pump()
      delay=2000
    } catch {
      delay=Math.min(60000,delay*2)
    } finally {
      running=false
      if (await status() && navigator.onLine) timer=setTimeout(drain,delay)
      if (!signal.aborted) channel?.postMessage(null)
      if (again) {again=false;void drain()}
    }
  }

  async function save(file:Payload,name:string,state:Checkpoint,previous?:ServerHandle,newCopy=false) {
    const current = !newCopy && sessions.get(state.session)
    const id = current ? current.id : newId()
    const job:Pending = {id,workspace:workspace!,file,previous:current ? current.previous : previous,request:newId()}
    const detached = ()=>signal.aborted || (previous && destinations.get(state.session)!==previous)
    try {
      await db.change(id,old=>enqueue(old,job))
    } catch {
      if (detached()) return
      // Manual online saving remains usable with browser storage disabled.
      if (current || !navigator.onLine) throw new Error("Cannot queue this save. Download a local copy.")
      const saved = await server.write(file,previous,job.request)
      if (detached()) return
      destinations.set(state.session,saved)
      attach?.(saved,state)
      manager.saved(state,saved.name,true)
      notify("Saved on server · "+saved.name)
      return
    }
    if (detached()) { void status(); return }
    const link = {id,request:job.request,name,state,previous:job.previous}
    sessions.set(state.session,link)
    pending.set(id,link)
    manager.saved(state,name,true,true)
    void drain()
  }

  async function browse() {
    if (modal?.isOpen) return
    const entries = await db.list().catch(()=>undefined)
    if (!entries) return notify("Sync storage unavailable. Download a local copy.","error")
    const dialog = new Dialog({title:"Server sync"})
    modal=dialog
    dialog.element.id="sync-queue"
    const intro = document.createElement("small")
    intro.textContent=entries.length ? "These saves are stored in this browser until the server confirms them." : "All saves are synced."
    dialog.body.append(intro)
    for (const job of entries) {
      const row=document.createElement("section")
      const {file}=latest(job)
      const title=document.createElement("strong")
      title.textContent=file.name
      const info=document.createElement("small")
      info.textContent=job.issue ?? (navigator.onLine ? "Waiting for server" : "Waiting for connection")
      const actions=document.createElement("div")
      function button(label:string,action:()=>Promise<unknown>) {
        const control=new Button({label,onClick:()=>{
          void action().catch(error=>notify(error instanceof Error ? error.message : "Could not update queue","error"))
        }})
        actions.append(control.element)
        return control
      }
      async function resolve(action:"discard"|"copy"|"retry") {
        await queue.resolve(job,action)
        dialog.close()
        void drain()
      }
      button("Open copy",async()=>{
        const content=await file.blob.text()
        if (!dialog.isOpen) return
        openLocal(content)
        dialog.close()
      })
      button("Download",()=>local.write(file))
      if (job.issue) button("Save as new",()=>resolve("copy"))
      button("Retry",()=>resolve("retry"))
      const discard=button("Cancel sync",async()=>{
        if (discard.element.textContent!=="Confirm cancel") discard.element.textContent="Confirm cancel"
        else await resolve("discard")
      })
      row.append(title,info,actions)
      dialog.body.append(row)
    }
    dialog.open()
  }

  const control = new Button({element:badge as HTMLButtonElement,onClick:()=>void browse()})
  window.addEventListener("online",drain,{signal})
  window.addEventListener("offline",()=>void status(),{signal})
  window.addEventListener("pageshow",()=>void drain(),{signal})
  window.addEventListener("focus",()=>void drain(),{signal})
  void drain()
  function dispose() {
    modal?.close()
    life.abort()
    clearTimeout(timer)
    channel?.close()
    control.destroy()
    badge!.hidden=true
  }
  // Keep the durable queue entry available for download. A late reply
  // for a revoked document must not reconnect the current canvas.
  function detach(session:object,fileId:number) {
    const link=sessions.get(session)
    if (link?.previous?.id!==fileId) return
    sessions.delete(session)
    pending.delete(link.id)
    manager.cancelQueued(session)
  }
  return {save,browse,dispose,detach,current:(session:object)=>sessions.get(session),isOpen:()=>modal?.isOpen}
}
