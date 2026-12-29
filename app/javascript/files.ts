import { svgFile } from "./files/svg_import"
import { assetPayload } from "./binary_asset"
import { isPackage, packageFiles } from "./files/packages"
import { liveEdits } from "./files/live"
import { editable } from "./teams"
import { fileManager, type LibraryServer } from "./files/library"
import { exportDialog } from "./files/export_dialog"
import { availableUpdates } from "./workspace_styles"
import { styleLibraries } from "./files/style_libraries"
import { versionHistory } from "./files/versions"
import { bindSync } from "./files/sync"
import { bindRecovery } from "./files/recovery"
import { Button, Dialog, MenuButton } from "@agasyanc/palka/ui"
import { notify } from "./notifications"
import type { createEditor } from "./editor"
import { Formats, exportName } from "./files/formats"
import { LocalStorageAdapter, ServerStorageAdapter, type ServerHandle, type LibraryAccount } from "./files/storage"

type Editor = Pick<ReturnType<typeof createEditor>, "styleUsage" | "styleEntries" | "styleSelection" | "styleAction" | "importSVG" | "openPackage" | "packageThumbnail" | "packageCheckpoint" | "pageId" | "prepareExport" | "exportArtwork" | "exportName" | "exportFile" | "openFile" | "fileSession" | "copyImage" | "watchDocument" | "sharedReady" | "applyShared">

export function bindDocumentFiles(editor: Editor, formats = new Formats(),
  local = new LocalStorageAdapter(), server?: LibraryServer & Pick<ServerStorageAdapter, "styleLibraries" | "read" | "write" | "list" | "workspace" | "versions" | "version" | "labelVersion" | "restore" | "discussions" | "changes" | "patchDrawing">,
  canvas?:HTMLCanvasElement) {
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
  const packages=canvas?.dataset.packageWorker ? packageFiles(canvas.dataset.packageWorker,editor,local) : undefined
  const portable=()=>packages && recovery?.manager.isPackage()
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

  function openExport() {
    if (busy || dialog?.isOpen) return
    try {
      const name=pending()?.name ?? destination()?.name ?? editor.exportName()
      dialog=exportDialog(editor.prepareExport(name),local,()=>{dialog=undefined})
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to open export.","error")
    }
  }

  function download(extension = "magenta",primary = false) {
    if (extension==="svg") return run(async()=>{
      const name=pending()?.name ?? destination()?.name ?? editor.exportName()
      const blob=editor.exportArtwork({kind:"page"},"svg")
      if (blob) await local.write({name:exportName(name)+".svg",blob})
    })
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

  function openLocal(file:File){
    return run(async()=>{
      if(packages && isPackage(file.name)){
        await packages.open(file,()=>{
          recovery?.manager.markPackage()
          notify("Opened locally · "+file.name)
        })
        return
      }
      if(svgFile(file)){
        if(!await editor.importSVG({kind:"file",file:await local.read(file)},"open")) return
      } else editor.openFile(await formats.read(await local.read(file)))
      notify("Opened locally · " + file.name)
    })
  }
  function place() {
    if(!busy) local.pick(".svg,image/svg+xml",file=>run(async()=>{
      await editor.importSVG({kind:"file",file:await local.read(file)},"place")
    }))
  }
  function browse() {
    if(!busy) local.pick(formats.accept+(packages ? ",.magentapack" : ""),openLocal)
  }

  function downloadPackage(primary=false){
    if(!packages) return
    return run(async()=>{
      const state=recovery?.manager.checkpoint()
      const name=pending()?.name ?? destination()?.name
      await packages.write(primary,name,()=>{
        if(primary && state){
          recovery?.manager.markPackage(state)
          recovery?.manager.saved(state,state.name,false)
        }
        notify(primary ? "Package download started" : "Package copy download started")
      })
    })
  }

  if(packages && canvas){
    document.addEventListener("dragover",event=>{
      if(event.target instanceof Element && event.target.closest("#server-files") &&
        event.dataTransfer?.types.includes("Files")) event.preventDefault()
    })
    document.addEventListener("drop",event=>{
      const manager=event.target instanceof Element && event.target.closest("#server-files")
      if(!manager && event.target!==canvas) return
      const files=Array.from(event.dataTransfer?.files ?? [])
      if(!files.some(file=>isPackage(file.name))) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if(files.length!==1){ notify("Drop one package at a time.","error");return }
      if(busy || (!manager && document.querySelector("dialog[open]"))) return
      if(manager) dialog?.close()
      void openLocal(files[0])
    },true)
  }

  function saveServer(name: string, previous?: ServerHandle, newCopy=false, projectId?:number) {
    if (!server) return
    const adapter = server
    const session = editor.fileSession()
    const state = recovery?.manager.checkpoint()
    return run(async () => {
      const limit=32*1024*1024
      const tooLarge="This document exceeds the 32 MiB server limit. Save a local .magentapack instead."
      let content:string
      if (state) {
        if (!editor.sharedReady()) throw Error("Finish the current edit first.")
        // Each ID expands independently on the wire, even for shared originals.
        // Count Base64 without invoking binary assets' lazy data getters.
        let encoded=0
        const assets=state.assets.map(asset=>{
          const data=assetPayload(asset)
          encoded+=typeof data==="string" ? data.length : 4*Math.ceil(data.byteLength/3)
          return {id:asset.id,data:""}
        })
        if (encoded>limit) throw Error(tooLarge)
        const scene={...JSON.parse(state.content),name,assets}
        if (encoded+new Blob([JSON.stringify(scene)]).size>limit) throw Error(tooLarge)
        content=JSON.stringify({...scene,assets:state.assets})
      } else {
        const file=editor.exportFile()
        if (!file) return
        content=name===file.name ? file.content : JSON.stringify({...JSON.parse(file.content),name})
      }
      const payload = formats.write({content,name})
      if (payload.blob.size>limit) throw Error(tooLarge)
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
    if(busy) return
    const handle = destination()
    const queued = pending()
    if (!queued && !handle && portable()) return downloadPackage(true)
    if (!editable(handle?.role)) return download("magenta",true)
    if (!queued && live?.save()) return
    return queued || handle ? saveServer(queued?.name ?? handle!.name,handle) : download("magenta",true)
  }

  let checkedSession:object|undefined
  let lastCheck=0,announced="",checking=false
  async function checkUpdates(force=false) {
    const session=editor.fileSession()
    if (session!==checkedSession) {
      checkedSession=session
      lastCheck=0
      announced=""
    }
    const adapter=server
    if (!account || !adapter || checking || !navigator.onLine || document.hidden || dialog?.isOpen ||
        !force && Date.now()-lastCheck<60_000) return
    if (!editor.styleEntries().some(s=>s.source && "libraryId" in s.source)) {
      announced=""
      return
    }
    lastCheck=Date.now()
    checking=true
    try {
      // Only request the signed-in workspace catalog. Document IDs never drive network requests.
      const rows=await adapter.styleLibraries().list()
      if (server!==adapter || editor.fileSession()!==session || dialog?.isOpen) return
      const pending=availableUpdates(editor.styleEntries(),rows,destination()?.id)
      const key=pending.map(row=>row.id+"/"+row.number).sort().join()
      if (key && key!==announced) notify("Library updates available · "+(pending.length===1 ?
        pending[0].name+" v"+pending[0].number : pending.length+" libraries")+" · Libraries → Updates")
      announced=key
    } catch { /* Offline documents continue using their saved values. */ }
    finally { checking=false }
  }

  function libraries() {
    if (busy || dialog?.isOpen) return
    if (!account || !server) { document.getElementById("account")?.click(); return }
    dialog=styleLibraries(editor,server,destination(),destination,()=>!pending() && !recovery?.manager.dirty())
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
      name:home ? "" : destination()?.name ?? recovery?.manager.checkpoint().name ?? editor.exportFile()?.name ?? "",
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
    window.setInterval(()=>void checkUpdates(),3000)
    window.addEventListener("online",()=>void checkUpdates(true))
    window.addEventListener("focus",()=>void checkUpdates(true))
    new Button({ element: trigger })
    new MenuButton(trigger, {
      label: "Files", placement: "bottom-start", offset: 6,
      items: () => {
        const handle = pending() ?? destination()
        const writable = editable(destination()?.role)
        return [
          { label: handle ? (writable ? "Server · " : "View only · ") + handle.name : portable() ? "Local · .magentapack" : "Local file", disabled: true },
          { label: "Open local file…", action: browse },
          { label: "Place SVG…", action: place },
          { label: handle && writable ? "Save to server" : !handle && portable() ? "Save .magentapack" : "Save locally", action: save },
          ...(packages && !handle && !portable() ? [{label:"Save as .magentapack",action:()=>downloadPackage(true)}] : []),
          server ? { label: "Server files…", action: ()=>serverFiles() } :
            { label: "Sign in for server files…", action: ()=>document.getElementById("account")?.click() },
          ...(account ? [{label:"Libraries…",action:libraries}] : []),
          { label: "Version history…", action: history, disabled: !destination() || !navigator.onLine },
          { label: "Server sync…", action: ()=>void sync?.browse(), disabled: !sync },
          { label: "Recovery drafts…", action: ()=>void recovery?.browse() },
          { divider: true },
          ...(packages ? [{label:"Export .magentapack copy",action:()=>downloadPackage()}] : []),
          { label: "Download .magenta copy", action: () => download() },
          { label: "Export…", action: openExport },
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
    packages?.cancel()
    // A disconnected canvas still belongs to the last signed-in account.
    if (identity && recovery) recovery.manager.store.owner = identity.adapter().workspace
    account = identity
    checkedSession=undefined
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
    packages?.cancel()
    if (dialog && ["artwork-export","style-libraries"].includes(dialog.element.id)) dialog.close()
    const session=editor.fileSession()
    destinations.delete(session)
    sync?.detach(session,file.id)
    recovery?.manager.opened(file.name,false)
    notify("Access to this document ended. Your canvas is now a local copy.","error")
  }
  return Object.assign(change,{live,revoked,start,libraries,current:()=>({server,file:destination()})})
}
