import { applyDelta, drawingDelta } from "./delta"
import { parseDocument, snapshotContent } from "../document"
import type { Checkpoint, createEditor } from "../editor"
import { notify } from "../notifications"
import { editable } from "../teams"
import type { DraftManager } from "./drafts"
import { mergeDrawing, type Drawing } from "./merge"
import { ServerError, type ServerHandle, type ServerStorageAdapter } from "./storage"

type Editor = Pick<ReturnType<typeof createEditor>,"sharedReady"|"applyShared">
type Source = {file?:ServerHandle,server?:Pick<ServerStorageAdapter,"team"|"write"|"changes"|"patchDrawing">,blocked:boolean}

// The exact checkpoint acknowledged by Rails belongs to the handle, never
// to the document ID inside an imported file. Serialize writes per tab.
export function liveEdits(editor:Editor,manager:DraftManager,current:()=>Source,detach:()=>void) {
  const paused = new WeakMap<ServerHandle,object>()
  const bases = new WeakMap<ServerHandle,Checkpoint>()
  let active:ServerHandle|undefined
  let running = false, force = false, check = false, latest = -1
  let retryAt = 0, pollAt = 0, offline = false
  let observed:object|undefined, changedAt = 0

  function attach(file:ServerHandle,state:Checkpoint) {
    bases.set(file,state)
  }
  function pause(file:ServerHandle) {
    if (bases.has(file)) paused.set(file,manager.checkpoint().version)
  }
  function resume(file:ServerHandle) {
    const version = paused.get(file)
    paused.delete(file)
    if (!version || version===manager.checkpoint().version) return
    detach()
    manager.opened(file.name,false)
    notify("Changes made outside the team remain local. Save a new copy to share them.")
  }
  function signal(revision?:number) {
    if (revision===undefined) check=true
    else latest=Math.max(latest,revision)
    retryAt=0
    void tick()
  }
  function save() {
    const {file,server} = current()
    if (!server?.team || !file || !bases.has(file) || !navigator.onLine || offline) return false
    force=true
    signal()
    return true
  }
  async function tick() {
    if (running) return
    const {server,file,blocked} = current()
    const base = file && bases.get(file)
    if (!server?.team || !file || !base) {active=undefined;return}
    const now = Date.now()
    if (active!==file) {
      active=file
      latest=-1
      check=true
      retryAt=0
      offline=false
    }
    if (blocked || !navigator.onLine || !editor.sharedReady() || now<retryAt) return
    const state = manager.checkpoint()
    if (base.session!==state.session) return
    const valid = ()=>{
      const next = current()
      return next.server===server && next.file===file && !next.blocked
    }
    const differs = (checkpoint:Checkpoint)=>checkpoint.version!==base.version &&
      (checkpoint.content!==base.content || checkpoint.assets!==base.assets)
    if (observed!==state.version) {observed=state.version;changedAt=now}
    running=true
    try {
      if (check || latest>file.lock_version || now>=pollAt) {
        check=false
        const remote = await server.changes(file)
        if (!valid() || !editor.sharedReady()) {check=true;return}
        pollAt=Date.now()+20000
        offline=false
        const local = manager.checkpoint()
        const modified = differs(local)
        if (modified && (!editable(file.role) || !editable(remote.role))) {
          if (editable(file.role) || editable(remote.role)) throw new Error("Access changed")
          // Viewer edits belong to the private local copy.
          latest=-1
          return
        }
        const {content,delta,from_version,...handle}=remote
        if (content===undefined && !delta) {
          const changed=editable(file.role)!==editable(handle.role)
          Object.assign(file,handle)
          if (changed) manager.opened(file.name,editable(file.role))
          if (force && !modified) {force=false;notify("All changes are saved.")}
          return
        }
        let incoming:Drawing
        if (delta) {
          if (from_version!==file.lock_version) throw new Error("Mismatched revision")
          incoming=applyDelta(base,delta,handle.name)
        } else {
          // A pruned base or a document replacement requires a fresh snapshot.
          const doc = parseDocument(content!)
          incoming={content:snapshotContent(doc),assets:doc.assets}
        }
        const next = modified ? mergeDrawing(base,local,incoming) : incoming
        editor.applyShared(next)
        const applied=manager.checkpoint()
        const clean = next.content===incoming.content && next.assets.length===incoming.assets.length &&
          next.assets.every((asset,i)=>asset.data===incoming.assets[i].data && asset.id===incoming.assets[i].id)
        const saved = clean ? applied : {...applied,...incoming,version:{}}
        Object.assign(file,handle)
        attach(file,saved)
        manager.saved(saved,file.name,editable(file.role),false,true)
        return
      }
      if (!differs(state) || !editable(file.role) || (!force && now-changedAt<120)) return
      const delta = drawingDelta(base,state)
      let saved:ServerHandle
      try {
        saved = Object.keys(delta).length ? await server.patchDrawing(file,delta) : file
      } catch (error) {
        // A pre-v12 drawing needs a one-time migration to the current format.
        if (!(error instanceof ServerError && error.status===415) || !valid()) throw error
        const content = JSON.stringify({...JSON.parse(state.content),assets:state.assets,name:file.name})
        saved = await server.write({name:file.name+".magenta",blob:new Blob([content])},file)
      }
      if (!valid()) return
      Object.assign(file,saved)
      attach(file,state)
      manager.saved(state,file.name,true)
      force=false
      offline=false
    } catch (error) {
      if (!valid()) return
      check=true
      if (error instanceof ServerError && error.status===409) return
      if (error instanceof TypeError || error instanceof DOMException || error instanceof ServerError && error.retryable) {
        retryAt=Date.now()+3000
        if (!offline) notify("Live sync interrupted. Retrying…")
        offline=true
        return
      }
      detach()
      manager.opened(file.name,false)
      notify(error instanceof ServerError ? error.message+" Working on a local copy." :
        "Could not safely combine these edits. Your canvas is now a local copy. Save a new copy to keep both versions.","error")
    } finally { running=false }
  }
  setInterval(()=>void tick(),100)
  window.addEventListener("online",()=>signal())
  return {attach,signal,save,pause,resume,rename(old:ServerHandle,next:ServerHandle){
    const base=bases.get(old)
    if (base) attach(next,base)
  }}
}
