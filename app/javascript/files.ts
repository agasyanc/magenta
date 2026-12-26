import { liveEdits } from "./files/live"
import { editable } from "./teams"
import { fileManager, type LibraryServer } from "./files/library"
import { versionHistory } from "./files/versions"
import { bindSync } from "./files/sync"
import { bindRecovery } from "./files/recovery"
import { Button, Dialog, MenuButton } from "@agasyanc/palka/ui"
import { notify } from "./notifications"
import type { createEditor } from "./editor"
import { Formats } from "./files/formats"
import { LocalStorageAdapter, ServerStorageAdapter, type ServerHandle, type LibraryAccount } from "./files/storage"

type Editor = Pick<ReturnType<typeof createEditor>, "pageId" | "exportFile" | "openFile" | "fileSession" | "copyImage" | "watchDocument" | "sharedReady" | "applyShared">

export function bindDocumentFiles(editor: Editor, formats = new Formats(),
  local = new LocalStorageAdapter(), server?: LibraryServer & Pick<ServerStorageAdapter, "read" | "write" | "list" | "workspace" | "versions" | "version" | "labelVersion" | "restore" | "discussions" | "changes" | "patchDrawing">) {
  // Undo can return to an earlier open document. Never infer the write
  // destination from a document ID supplied by an imported file.
  const scopes = new Map<string,WeakMap<object, ServerHandle>>()
  function handles(scope = "") {
    if (!scopes.has(scope)) scopes.set(scope,new WeakMap())
    return scopes.get(scope)!
  }
  let destinations = handles(server?.workspace)
  const trigger = document.getElementById?.("files") as HTMLButtonElement | null
  const destination = () => destinations.get(editor.fileSession())
  let dialog: Dialog | undefined
  let busy = false
  let account:LibraryAccount|undefined
  const recovery = bindRecovery(editor,formats,local,()=>!busy && !dialog?.isOpen && !document.getElementById?.("account-dialog"))
  const initial = recovery?.manager.checkpoint().version
  const live:ReturnType<typeof liveEdits>|undefined = recovery && liveEdits(editor,recovery.manager,()=>({
    server,file:destination(),blocked:busy || !!pending()
  }),()=>destinations.delete(editor.fileSession()))
  const connect = () => server && recovery && bindSync(server,local,recovery.manager,destinations,content=>{
    editor.openFile(content)
    notify("Opened local copy · The queued save is unchanged")
  },live?.attach)
  let sync = connect()
  const pending = ()=>sync?.current(editor.fileSession())

  async function run(task: () => Promise<void>) {
    if (busy) { notify("Another file operation is in progress."); return }
    busy = true
    try { await task() }
    catch (error) {
      notify(error instanceof Error ? error.message : "Could not complete the file operation.", "error")
    } finally { busy = false }
  }

  function download(extension = "magenta",primary = false) {
    const file = editor.exportFile()
    if (!file) return
    const name = pending()?.name ?? destination()?.name ?? file.name
    const state = recovery?.manager.checkpoint()
    return run(async () => {
      const content = name === file.name ? file.content : JSON.stringify({ ...JSON.parse(file.content),name })
      await local.write(formats.write({ content,name,pageId:editor.pageId() },extension))
      if (primary && state) recovery?.manager.saved(state,name,false)
    })
  }

  function browse() {
    local.pick(formats.accept, file => run(async () => {
      const content = await formats.read(await local.read(file))
      editor.openFile(content)
      notify("Opened locally · " + file.name)
    }))
  }

  function saveServer(name: string, previous?: ServerHandle, newCopy=false, projectId?:number) {
    const file = editor.exportFile()
    if (!server || !file) return
    const adapter = server
    const session = editor.fileSession()
    const state = recovery?.manager.checkpoint()
    return run(async () => {
      const content = JSON.stringify({ ...JSON.parse(file.content), name })
      const payload = formats.write({content,name})
      if (projectId) payload.projectId = projectId
      if (sync && state) {
        await sync.save(payload,name,state,previous,newCopy)
        dialog?.close()
        return
      }
      const saved = await adapter.write(payload,previous)
      if (adapter !== server) return
      destinations.set(session,saved)
      if (state) { live?.attach(saved,state); recovery?.manager.saved(state,saved.name,true) }
      dialog?.close()
      notify("Saved on server · " + saved.name)
    })
  }

  function save() {
    const handle = destination()
    const queued = pending()
    if (!editable(handle?.role)) return download("magenta",true)
    if (!queued && live?.save()) return
    return queued || handle ? saveServer(queued?.name ?? handle!.name,handle) : download("magenta",true)
  }

  function history() {
    const handle = destination()
    if (!server || !handle || busy) return
    const session = editor.fileSession()
    const clean = () => editor.fileSession() === session && !pending() && !recovery?.manager.dirty()
    dialog = versionHistory(server,handle,formats,local,run,clean,({content,...current}) => {
      if (dialog?.isOpen && clean()) {
        editor.openFile(content)
        destinations.set(editor.fileSession(),current)
        if (recovery) live?.attach(current,recovery.manager.checkpoint())
        recovery?.manager.opened(current.name,true)
        dialog.close()
      }
      notify("Restored on server · " + current.name)
    })
  }

  async function start() {
    await recovery?.ready
    if (!account || busy || dialog?.isOpen || recovery?.isOpen() || recovery?.manager.dirty() ||
        sync?.isOpen() || pending() || destination() || recovery?.manager.checkpoint().version!==initial ||
        document.querySelector("dialog[open]")) return
    serverFiles(true)
  }

  function serverFiles(home=false,all=false) {
    if (!server || busy) return
    const adapter = server
    const modal = fileManager({
      server:adapter,formats,account,home,all,browse,
      switchTeam:team=>{account?.select(team);serverFiles(home,true)},
      name:home ? "" : destination()?.name ?? editor.exportFile()?.name ?? "",
      save:(name,projectId)=>void saveServer(name,undefined,true,projectId),
      open:entry=>void run(async()=>{
        const team = "opened_at" in entry ? entry.team ?? undefined : adapter.team?.team
        const target = account ? account.adapter(team) : adapter
        const file = await target.read(entry)
        const content = await formats.read(file)
        if (!modal.isOpen || adapter!==server) return
        if (target.workspace!==adapter.workspace) account?.select(team)
        editor.openFile(content)
        destinations.set(editor.fileSession(),file.current)
        if (account) void account.adapter(team).recordOpen(entry.id).catch(()=>notify("Could not update Recent.","error"))
        if (recovery) live?.attach(file.current,recovery.manager.checkpoint())
        recovery?.manager.opened(file.current.name,editable(file.current.role))
        modal.close()
        notify(editable(file.current.role) ? (target.team ? "Live editing · " : "Opened from server · ") + file.current.name : "View access · Changes save as a local copy")
      }),
      changed:(file,operation)=>{
        const current = destination()
        if (adapter!==server || current?.id!==file.id) return
        if (operation==="trash") {
          destinations.delete(editor.fileSession())
          recovery?.manager.opened(current.name,false)
          notify("Moved to trash · The canvas is now a local copy")
        } else if (operation==="rename" && current.lock_version===file.lock_version-1) {
          const next = {...file}
          live?.rename(current,next)
          destinations.set(editor.fileSession(),next)
          recovery?.manager.opened(file.name,true)
        }
      }
    })
    dialog = modal
  }

  if (trigger) {
    new Button({ element: trigger })
    new MenuButton(trigger, {
      label: "Files", placement: "bottom-start", offset: 6,
      items: () => {
        const handle = pending() ?? destination()
        const writable = editable(destination()?.role)
        return [
          { label: handle ? (writable ? "Server · " : "View only · ") + handle.name : "Local file", disabled: true },
          { label: "Open local file…", action: browse },
          { label: handle && writable ? "Save to server" : "Save locally", action: save },
          server ? { label: "Server files…", action: ()=>serverFiles() } :
            { label: "Sign in for server files…", action: ()=>document.getElementById("account")?.click() },
          { label: "Version history…", action: history, disabled: !destination() || !navigator.onLine },
          { label: "Server sync…", action: ()=>void sync?.browse(), disabled: !sync },
          { label: "Recovery drafts…", action: ()=>void recovery?.browse() },
          { divider: true },
          { label: "Download .magenta copy", action: () => download() },
          { label: "Export SVG", action: () => download("svg") },
          { label: "Copy selection as PNG", action: () => void editor.copyImage() }
        ]
      }
    })
  }

  window.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.shiftKey || event.altKey ||
        !(event.ctrlKey || event.metaKey) || !["KeyO", "KeyS"].includes(event.code)) return
    event.preventDefault()
    if (document.getElementById?.("account-dialog") || document.getElementById?.("team-dialog") || event.repeat || dialog?.isOpen || recovery?.isOpen() || sync?.isOpen()) return
    if (event.code === "KeyS") void save()
    else browse()
  })

  const change = (next: ServerStorageAdapter | undefined, claimed?: string, identity?:LibraryAccount) => {
    // A disconnected canvas still belongs to the last signed-in account.
    if (identity && recovery) recovery.manager.store.owner = identity.adapter().workspace
    account = identity
    const session = editor.fileSession()
    const previous = destination()
    if (previous && server?.team) live?.pause(previous)
    const queued = pending()
    dialog?.close()
    sync?.dispose()
    server = next
    destinations = handles(next?.workspace)
    if (claimed) {
      const file = scopes.get(claimed)?.get(session)
      if (file) destinations.set(session,file)
      scopes.delete(claimed)
    }
    const current = destination()
    if (queued) recovery?.manager.cancelQueued(session,current?.name)
    if (current || previous) recovery?.manager.opened(current?.name ?? previous!.name,!!current && editable(current.role))
    if (current && server?.team) live?.resume(current)
    sync = connect()
  }
  function revoked() {
    const file=destination()
    if (!file || !server?.team) return
    const session=editor.fileSession()
    destinations.delete(session)
    sync?.detach(session,file.id)
    recovery?.manager.opened(file.name,false)
    notify("Access to this document ended. Your canvas is now a local copy.","error")
  }
  return Object.assign(change,{live,revoked,start,current:()=>({server,file:destination()})})
}
