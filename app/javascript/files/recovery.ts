import { Button, Dialog } from "@agasyanc/palka/ui"
import { notify } from "../notifications"
import { DraftManager, DraftStore, type Draft } from "./drafts"
import type { createEditor } from "../editor"
import type { Formats } from "./formats"
import type { LocalStorageAdapter } from "./storage"

type Editor = Pick<ReturnType<typeof createEditor>,"openFile"|"watchDocument">

export function bindRecovery(editor:Editor, formats:Formats,local:LocalStorageAdapter,canPrompt:()=>boolean) {
  const button = document.getElementById?.("file-state")
  if (!button) return
  const store = new DraftStore()
  let unavailable = false
  let recovery:Dialog | undefined
  const time = (stamp:number)=>new Date(stamp).toLocaleTimeString()
  const manager = new DraftManager(store,(s,dirty)=>{
    const source = s.server ? "Server" : "Local"
    const destination = source+" · "+s.name
    const saved = s.savedAt ? (s.queued ? "Saved offline" : s.server ? "Server saved" : "Download started")+" "+time(s.savedAt) : ""
    const error = s.failed || (unavailable && !s.draftAt)
    const status = dirty ? (error ? "Unsaved · Draft failed" : s.draftAt ? "Unsaved · Draft saved" : "Unsaved · Saving draft…")
      : s.queued ? "Saved locally" : error ? "Drafts unavailable" : saved || source
    const text = s.server && dirty ? "Server · "+status : status
    if (button.textContent!==text) button.textContent = text
    button.dataset.state = error ? "error" : dirty ? "dirty" : "clean"
    button.title = [destination,saved,s.draftAt && "Browser draft "+time(s.draftAt),
      error && "Save manually. Check browser storage and available space.","Open recovery drafts"].filter(Boolean).join(" · ")
    button.setAttribute("aria-label",destination+" · "+status+" · Recovery drafts")
    document.title = (dirty ? "● " : "")+s.name+" — Magenta"
    if (manager.atRisk()) window.addEventListener("beforeunload",warn)
    else window.removeEventListener("beforeunload",warn)
  })
  function warn(e:BeforeUnloadEvent) {
    manager.flush()
    if (manager.atRisk()) {e.preventDefault();e.returnValue=true}
  }
  editor.watchDocument(state=>manager.change(state))
  document.addEventListener("visibilitychange",()=>{
    if (document.visibilityState==="hidden") manager.flush()
  })
  window.addEventListener("pagehide",()=>manager.flush())

  // A browser lock is released on tab close or crash. On origins without
  // Web Locks each tab still writes to a separate random draft ID.
  const prefix = "magenta-recovery-"
  const locks = navigator.locks
  const own = ()=>locks?.request(prefix+store.tab,()=>new Promise<void>(resolve=>{
    window.addEventListener("pagehide",()=>resolve(),{once:true})
  })).catch(()=>{})
  void own()
  window.addEventListener("pageshow",e=>{if (e.persisted) void own()})

  async function browse(automatic=false) {
    if (recovery?.isOpen) return
    let entries:Draft[]
    try {
      const drafts = await store.list()
      const held = (await locks?.query().catch(()=>undefined))?.held ?? []
      const open = new Set(held.map(lock=>lock.name))
      entries = drafts.filter(d=>d.id!==manager.currentId() &&
        (d.tab===store.tab ? !automatic : !open.has(prefix+d.tab))).sort((a,b)=>b.updated-a.updated)
      unavailable=false
    } catch {
      unavailable=true
      notify("Browser drafts unavailable. Save your work manually.","error")
      return
    } finally { manager.change(manager.checkpoint()) }
    if (!canPrompt() || recovery?.isOpen || (automatic && (!entries.length || manager.dirty()))) return
    const modal = new Dialog({title:automatic ? "Recover unsaved work" : "Recovery drafts"})
    recovery = modal
    modal.element.id = "recovery"
    const intro = document.createElement("small")
    intro.textContent = entries.length ? "Restore opens a local copy. Server files stay unchanged." :
      "No other drafts in this browser."
    modal.body.append(intro)
    const list = document.createElement("div")
    list.className = "draft-list"
    modal.body.append(list)
    for (const draft of entries) {
      const row = document.createElement("section")
      const title = document.createElement("strong")
      title.textContent = draft.name
      const info = document.createElement("small")
      info.textContent = (draft.server ? "Server" : "Local")+" · "+new Date(draft.updated).toLocaleString()
      const actions = document.createElement("div")
      let busy = false
      async function action(kind:"restore"|"download"|"discard") {
        if (busy) return
        busy=true
        try {
          if (kind==="discard") {
            if (discard.element.textContent!=="Confirm discard") {
              discard.element.textContent="Confirm discard"
              return
            }
            await store.remove(draft.id,draft.stamp)
            row.remove()
            if (!list.childElementCount) modal.close()
            return
          }
          const data = await store.read(draft)
          if (!modal.isOpen) return
          const content = JSON.stringify({...JSON.parse(data.content),name:draft.name,assets:data.assets})
          if (kind==="download") return await local.write(formats.write({name:draft.name,content}))
          editor.openFile(content)
          manager.opened(draft.name,false,draft)
          modal.close()
          notify("Recovered local copy · "+draft.name)
        } catch { notify("Could not read or update this draft. Reopen recovery drafts and try again.","error") }
        finally { busy=false }
      }
      const discard = new Button({label:"Discard",onClick:()=>void action("discard")})
      actions.append(new Button({label:"Restore",onClick:()=>void action("restore")}).element,
        new Button({label:"Download",onClick:()=>void action("download")}).element,discard.element)
      row.append(title,info,actions)
      list.append(row)
    }
    modal.footer.append(new Button({label:"Continue editing",onClick:()=>modal.close()}).element)
    modal.open()
  }
  new Button({element:button as HTMLButtonElement,onClick:()=>void browse()})
  const ready = browse(true)
  return {manager,ready,browse,isOpen:()=>recovery?.isOpen}
}
