import { firstPage } from "./document"
import { Button, Dialog, Select, Toggle } from "@agasyanc/palka/ui"
import { Point } from "@agasyanc/palka/geometry"
import type { Camera } from "@agasyanc/palka/camera"
import type { bindDocumentFiles } from "./files"
import type { commentScene, Pin } from "./comment_anchors"
import { ServerError, type Thread } from "./files/storage"
import { notify } from "./notifications"

const button = (label:string,onClick:()=>void)=>new Button({label,onClick}).element
function line(text:string) {
  const div = document.createElement("div")
  div.textContent = text
  return div
}

export function bindComments(scene:ReturnType<typeof commentScene>, camera:Camera,
  files:ReturnType<typeof bindDocumentFiles>, refresh:()=>void) {
  const toggle = new Toggle({element:document.querySelector<HTMLButtonElement>("#comments")!,
    controlled:true,onChange:()=>switchMode()})
  const panel = document.createElement("aside")
  panel.id = "discussion-list"
  panel.hidden = true
  const pins = document.createElement("div")
  pins.id = "comment-pins"
  document.body.append(pins,panel)
  let session:ReturnType<typeof start> | undefined
  let space = false, connected = false

  function stop() {
    session?.dispose()
    session = undefined
    toggle.pressed = scene.enabled = false
    document.body.classList.remove("commenting")
    panel.hidden = true
    panel.replaceChildren()
    pins.replaceChildren()
    scene.begin()
  }

  function switchMode() {
    if (session) return stop()
    if (!document.querySelector("#account.avatar")) return notify("Sign in to comment on server files.")
    const {server,file} = files.current()
    if (!server || !file) return notify("Save or open a server file to use comments.")
    document.querySelector<HTMLButtonElement>('[data-tool="move"]')?.click()
    toggle.pressed = scene.enabled = true
    document.body.classList.add("commenting")
    panel.hidden = false
    panel.replaceChildren(line("Loading comments…"))
    session = start(server.discussions(file.id),()=>files.current().server===server && files.current().file?.id===file.id)
    refresh()
  }

  function start(api:ReturnType<import("./files/storage").ServerStorageAdapter["discussions"]>,current:()=>boolean) {
    let closed = false, writable = false, resolved = false, request = 0
    let threads:Thread[] = [], loading = false, retry = false
    let modal:Dialog | undefined
    let updateDialog:(()=>void)|undefined
    const markers = new Map<HTMLElement,Pin>()
    function valid() {
      if (closed) return false
      if (current()) return true
      stop()
      return false
    }
    let page = scene.page()
    function draw() {
      if (!valid()) return
      if (page!==scene.page()) {render();return}
      for (const [el,pin] of markers) {
        const p = scene.position(pin)
        el.style.transform = "translate("+p.x+"px,"+p.y+"px)"
      }
    }
    function render() {
      page = scene.page()
      markers.clear()
      pins.replaceChildren()
      const header = line("Comments")
      header.append(button("×",stop))
      const filter = button(resolved ? "Show open" : "Show resolved",()=>{resolved=!resolved;render()})
      panel.replaceChildren(header,filter)
      const list = document.createElement("section")
      panel.append(list)
      threads.forEach((thread,i)=>{
        if ((thread.anchor.pageId ?? firstPage)!==page || thread.resolved!==resolved) return
        const caption = (i+1)+" · "+thread.comments[0].author+" · "+thread.comments[0].body
        const pin = button(String(i+1),()=>open(thread))
        pin.title = caption
        pin.setAttribute("aria-label",caption)
        pin.className += " comment-pin"
        pins.append(pin)
        markers.set(pin,thread.anchor)
        list.append(button(caption,()=>{
          const p = scene.position(thread.anchor)
          camera.panBy(new Point(innerWidth/2-p.x,innerHeight/2-p.y))
          refresh()
          open(thread)
        }))
      })
      if (!markers.size) list.append(line(resolved ? "No resolved comments" : "No open comments"))
      panel.append(line(writable ? "Click the canvas to comment" : "View only"))
      draw()
    }
    async function load() {
      loading = true
      const sequence = ++request
      try {
        const result = await api.list()
        if (!valid() || sequence!==request) return
        retry = false
        writable = result.writable
        threads = result.threads
        render()
        updateDialog?.()
      } catch (error) {
        if (!valid() || sequence!==request) return
        if (error instanceof ServerError && [401,403,404].includes(error.status)) stop()
        else if (retry) return
        else retry = true
        notify(error instanceof Error ? error.message : "Could not load comments. Retrying…","error")
      } finally { if (sequence===request) loading=false }
    }

    function open(thread?:Thread,choices?:ReturnType<typeof scene.choices>) {
      if (!valid() || modal) return
      const dialog = new Dialog({title:thread ? "Discussion · "+thread.anchor.kind : "New comment",onClose:()=>{modal=undefined;updateDialog=undefined}})
      modal = dialog
      dialog.element.id = "discussion"
      const field = document.createElement("textarea")
      field.maxLength = 4000
      field.placeholder = thread ? "Write a reply…" : "Write a comment…"
      field.setAttribute("aria-label",field.placeholder)
      const select = choices && new Select({label:"Attach to",value:"0",
        options:choices.map(({label},i)=>({label:(i+1)+" · "+label,value:String(i)}))})
      if (select) dialog.body.append(select.root)
      const history = document.createElement("section")
      history.setAttribute("aria-live","polite")
      dialog.body.append(history)
      function messages() {
        history.replaceChildren()
        for (const message of thread?.comments ?? []) {
          const meta = document.createElement("small")
          meta.textContent = message.author+" · "+new Date(message.at).toLocaleString()
          history.append(meta,line(message.body))
        }
        if (thread?.resolved) history.append(line("Resolved"))
      }
      let busy = false
      async function send(task:()=>Promise<Thread>) {
        if (busy || !valid()) return
        busy = true
        request++
        loading = false
        try {
          const saved = await task()
          if (!valid()) return
          if (modal===dialog) dialog.close()
          threads = threads.filter(t=>t.id!==saved.id).concat(saved).sort((a,b)=>a.id-b.id)
          if (!thread) resolved = false
          render()
          void load()
        } catch (error) {
          if (valid()) notify(error instanceof Error ? error.message : "Could not save comment.","error")
        } finally { busy = false }
      }
      const post = button(thread ? "Reply" : "Post comment",()=>{
        const body = field.value.trim()
        if (!writable || thread?.resolved || !body) return
        const target = thread
        void send(()=>target ? api.reply(target.id,body) : api.create(choices![Number(select!.value)].pin,body))
      })
      post.disabled = true
      field.oninput = ()=>post.disabled = !field.value.trim()
      field.onkeydown = e=>{
        if (e.code==="Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); post.click() }
      }
      dialog.body.append(field)
      updateDialog = ()=>{
        if (thread) thread = threads.find(item=>item.id===thread!.id) ?? thread
        messages()
        dialog.footer.replaceChildren()
        const target = thread
        if (writable && target) dialog.footer.append(button(target.resolved ? "Reopen" : "Resolve",
          ()=>void send(()=>api.resolve(target.id,!target.resolved))))
        field.hidden = !writable || !!thread?.resolved
        if (!field.hidden) dialog.footer.append(post)
      }
      updateDialog()
      dialog.open()
      field.focus()
    }

    void load()
    const timer = setInterval(()=>{
      if (valid() && (!connected || retry) && !loading && !document.hidden) void load()
    },15000)
    return {draw,load,click:(p:Point)=>{if (valid() && writable) open(undefined,scene.choices(p))},
      dispose(){closed=true;clearInterval(timer);modal?.close()}}
  }

  document.querySelector("#tools")!.addEventListener("click",event=>{
    if (session && (event.target as Element).closest("[data-tool]")) stop()
  })
  window.addEventListener("keydown",event=>{
    if (event.isComposing || event.defaultPrevented || document.querySelector("dialog[open]") ||
      (event.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable],[role=menu]")) return
    if (event.code==="Space") space = true
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    if (event.code==="KeyM" || (session && event.code==="Escape")) {
      event.preventDefault()
      if (!event.repeat) switchMode()
    } else if (session && /^Key[VFTPBRLH]$/.test(event.code)) stop()
  },true)
  window.addEventListener("keyup",event=>{if (event.code==="Space") space=false})
  window.addEventListener("blur",()=>space=false)
  return {draw:()=>session?.draw(),down(event:PointerEvent) {
    if (!session || event.button!==0 || space || event.metaKey || event.ctrlKey) return false
    event.preventDefault()
    session.click(new Point(event.clientX,event.clientY))
    return true
  },check:()=>session?.draw(),stop,changed:()=>void session?.load(),online(value:boolean) {
    connected=value
    if (connected) void session?.load()
  }}
}
