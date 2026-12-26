import { firstPage } from "./document"
import { editable } from "./teams"
import { createConsumer } from "@rails/actioncable"
import type { Camera } from "@agasyanc/palka/camera"
import type { createEditor } from "./editor"
import type { bindDocumentFiles } from "./files"
import type { bindComments } from "./comments"

type Person = { user:number, name:string }
type State = { pageId?:string, paths:string[], cursor:[number,number]|null, selection:string[][] }
type Message = {type:"revision",revision:number} | ({type:"self"} & Person) | {type:"comments"|"permissions"|"revoked"} |
  {type:"leave",peer:string} | ({type:"presence",peer:string,hello:boolean,sequence:number} & State & Person)
type Peer = State & Person & {updated:number, sequence:number, element:HTMLElement}
const palette = ["#9c3b9e","#2360c7","#08796a","#b34a10","#6437ca","#b42b4a","#156785"]
const color = (user:number)=>palette[user%palette.length]
function svg<K extends keyof SVGElementTagNameMap>(tag:K,attrs:Record<string,string>) {
  const node = document.createElementNS("http://www.w3.org/2000/svg",tag)
  for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v)
  return node
}

export function bindPresence(canvas:HTMLCanvasElement,camera:Camera,editor:ReturnType<typeof createEditor>,
  files:ReturnType<typeof bindDocumentFiles>,comments:ReturnType<typeof bindComments>,refresh:()=>void) {
  const people = document.createElement("div")
  people.id = "participants"
  people.setAttribute("aria-label","In this document")
  document.querySelector(".save-state")!.append(people)
  const outlines = svg("svg",{id:"peer-selections","aria-hidden":"true"})
  const cursors = document.createElement("div")
  cursors.id = "peer-cursors"
  document.body.append(outlines,cursors)
  const scene = editor.comments
  let room:ReturnType<typeof join>|undefined
  let pointer:[number,number]|null = null
  let suspended = false

  function join(file:number,team:number|undefined,current:()=>boolean) {
    const peers = new Map<string,Peer>()
    const consumer = createConsumer("/cable")
    let self:Person|undefined
    let connected = false, disposed = false, dirty = false
    let sequence = 0, last = 0, selection:string[][] = [], encoded = "[]"
    const active = ()=>!disposed && current()
    function roster() {
      people.replaceChildren()
      if (!team) return
      const users = new Map<number,Person>()
      if (self) users.set(self.user,self)
      for (const peer of peers.values()) users.set(peer.user,peer)
      for (const person of users.values()) {
        const avatar = document.createElement("span")
        avatar.style.background = color(person.user)
        avatar.title = person.name+(person.user===self?.user ? " (you)" : "")
        avatar.setAttribute("aria-label",avatar.title)
        avatar.textContent = Array.from(person.name.trim())[0]?.toUpperCase() ?? "?"
        people.append(avatar)
      }
    }
    const visible = (peer:Peer)=>(peer.pageId ?? firstPage)===editor.pageId()
    function highlights() {
      scene.highlighted.clear()
      for (const peer of peers.values()) if (visible(peer)) for (const [id] of peer.selection) scene.highlighted.add(id)
      refresh()
    }
    function move(peer:Peer) {
      peer.element.hidden = !peer.cursor || !visible(peer)
      if (!peer.cursor) return
      const {x,y} = camera.toScreen(...peer.cursor)
      peer.element.style.transform = "translate("+x+"px,"+y+"px)"
    }
    function remove(key:string) {
      peers.get(key)?.element.remove()
      peers.delete(key)
      roster()
      highlights()
    }
    function clear() {
      connected = false
      self = undefined
      peers.clear()
      people.replaceChildren()
      outlines.replaceChildren()
      cursors.replaceChildren()
      scene.highlighted.clear()
      comments.online(false)
    }
    function send(hello=false) {
      if (!team || !connected || !active()) return
      const world = pointer && camera.toWorld(...pointer)
      const paths = peers.size && editable(files.current().file?.role) ? editor.gesturePaths() : []
      subscription.perform("presence",{pageId:editor.pageId(),paths,sequence:++sequence,hello,cursor:world ? [world.x,world.y] : null,selection})
      last = performance.now()
      dirty = false
    }
    function received(event:Message) {
      if (!active()) return
      if (event.type==="self") { self=event; roster() }
      if (event.type==="revoked") {
        clear()
        comments.stop()
        files.revoked()
        consumer.disconnect()
      }
      if (event.type==="revision") files.live?.signal(event.revision)
      if (event.type==="permissions") files.live?.signal()
      if (event.type==="comments" || event.type==="permissions") comments.changed()
      if (event.type==="leave") remove(event.peer)
      if (!team || event.type!=="presence") return
      event.paths ??= []
      let peer = peers.get(event.peer)
      if (peer && event.sequence<=peer.sequence) return
      if (!peer) {
        const element = document.createElement("div")
        element.style.color = color(event.user)
        const arrow = svg("svg",{width:"18",height:"22",viewBox:"0 0 18 22"})
        arrow.append(svg("path",{d:"M1 1L16 14H9L5 20Z",fill:"currentColor",stroke:"white","stroke-width":"1.5"}))
        const name = document.createElement("span")
        name.style.background = color(event.user)
        name.textContent = event.name
        element.append(arrow,name)
        cursors.append(element)
        peer = {...event,element,updated:0}
        peers.set(event.peer,peer)
        roster()
        highlights()
      } else if (peer.pageId!==event.pageId || JSON.stringify(event.selection)!==JSON.stringify(peer.selection)) {
        peer.pageId = event.pageId
        peer.selection = event.selection
        highlights()
      }
      if (peer.paths.length || event.paths.length) refresh()
      peer.paths=event.paths
      peer.sequence = event.sequence
      peer.updated = performance.now()
      peer.cursor = event.cursor
      move(peer)
      if (event.hello) dirty = true
    }
    const subscription = consumer.subscriptions.create({channel:"DocumentChannel",file,team},{
      connected() {
        if (!active()) return
        connected = true
        send(true)
        comments.online(true)
        files.live?.signal()
      },
      disconnected(){
        if (disposed) return
        clear()
        window.dispatchEvent(new Event("magenta:session-check"))
      },
      rejected(){ if (!disposed) {clear(); comments.stop(); consumer.disconnect()} },
      received
    })
    const timer = setInterval(()=>{
      if (!connected || !team) return
      const now = performance.now()
      if ((dirty && peers.size) || now-last>6000) send()
      for (const [key,peer] of peers) if (now-peer.updated>22000) remove(key)
    },60)
    let page = editor.pageId()
    function draw() {
      if (page!==editor.pageId()) {page=editor.pageId(); dirty=true; highlights()}
      if (!team || !active()) return
      const next = editor.sharedSelection()
      const text = JSON.stringify(next)
      if (text!==encoded) {encoded=text; selection=next; dirty=true}
      outlines.replaceChildren()
      for (const peer of peers.values()) {
        move(peer)
        if (!visible(peer)) continue
        if (peer.paths.length) {
          const transform = "translate("+camera.pan.x+" "+camera.pan.y+") scale("+camera.zoom+")"
          const stroke = color(peer.user)
          for (const d of peer.paths) outlines.append(svg("path",{d,transform,stroke,fill:stroke,
            "fill-opacity":"0.13","stroke-width":"2","vector-effect":"non-scaling-stroke","data-preview":""}))
        }
        for (const [id,...ids] of peer.selection) {
          const shape = scene.outline(id,ids)
          if (!shape) continue
          const stroke = color(peer.user)
          outlines.append(svg("path",{d:shape.path,transform:shape.matrix,fill:"none",stroke,
            "stroke-width":"2","vector-effect":"non-scaling-stroke"}))
          for (const point of shape.dots) outlines.append(svg("circle",{cx:String(point.x),cy:String(point.y),
            r:"4",fill:stroke,stroke:"white"}))
        }
      }
    }
    return {current,draw,moved(){dirty=true},dispose(){
      disposed = true
      clearInterval(timer)
      subscription.unsubscribe()
      consumer.disconnect()
      clear()
    }}
  }

  function check() {
    if (room && !room.current()) { room.dispose(); room=undefined }
    if (room || suspended || !document.querySelector("#account.avatar")) return
    const {server,file} = files.current()
    if (!server || !file) return
    room = join(file.id,server.team?.team.id,()=>{
      const next = files.current()
      return !suspended && server===next.server && file.id===next.file?.id
    })
    refresh()
  }
  function hide() {pointer=null;room?.moved()}
  canvas.addEventListener("pointermove",e=>{pointer=[e.clientX,e.clientY];room?.moved()})
  window.addEventListener("pointerup",()=>room?.moved())
  window.addEventListener("pointercancel",()=>room?.moved())
  canvas.addEventListener("pointerleave",hide)
  window.addEventListener("blur",hide)
  window.addEventListener("pagehide",()=>{suspended=true;hide();check()})
  window.addEventListener("pageshow",()=>{suspended=false;check()})
  // Queued saves can acquire a server destination without a canvas redraw.
  setInterval(check,750)
  let view = ""
  return {check,draw(){
    check()
    const next = [camera.zoom,camera.pan.x,camera.pan.y].join()
    if (view!==next) {view=next;room?.moved()}
    room?.draw()
  }}
}
