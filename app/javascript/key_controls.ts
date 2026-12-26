import { maxWidthFactor } from "./width_profile"
import { clipControls, remapHeight, remapY } from "./clip_controls"
import { snapTime } from "./timing"
import { curveEditor } from "./curve_editor"
import { Button, ColorInput, Input, NumberInput, Select, Toggle } from "@agasyanc/palka/ui"
import { Color, applyColorChange } from "@agasyanc/palka/color"
import { applyNumberChange } from "@agasyanc/palka/number"
import type { createEditor } from "./editor"
import type { AnimationKey } from "./animation"
import { editTracks, keyId, offsetKeys, type KeyRef } from "./keyframes"
import { notify } from "./notifications"

type Animation = ReturnType<typeof createEditor>["animation"]
type Property = ReturnType<Animation["properties"]>[number]
type Host = {
  scope: () => {members:Set<string>,timing:ReturnType<Animation["timing"]>,id:string}
  time: () => number
  stop: () => void
  show: (time: number) => void
  snap: (time: number) => number
  sync: () => void
}

const pathId = (path: string[]) => JSON.stringify(path)
const presets = ["linear","ease","easeIn","easeOut","easeInOut","hold"] as const
const option = (value: string) => ({ value, label: value })
const friendly = (name: string) => name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, c => c.toUpperCase())

function propertyLabels(properties: Property[]) {
  const groups = new Map<string, Map<string,number>>()
  return new Map(properties.map(p => {
    const parts = p.path.map((part, i, path) => {
      const group = path[i-1]
      if (["path","node","layer","run","stop","widthPoint"].includes(group)) {
        if (!groups.has(group)) groups.set(group,new Map())
        const ids = groups.get(group)!
        if (!ids.has(part)) ids.set(part,ids.size + 1)
        return String(ids.get(part))
      }
      if (part === "p") return "Position"
      if (part === "transform" && p.path.length === 2) return ""
      return friendly(part)
    })
    let label = parts.filter(Boolean).join(" · ")
    if (p.path[0] === "layer") {
      const role = parts[2] === "Gradient" ? parts.slice(3) : parts.slice(2)
      label = "Layer " + parts[1] + " · " + role.join(" ")
    }
    if (p.path[0]==="widthPoint") {
      label="Width point "+parts[1]+" · "+(p.path[2]==="at" ? "Position" : parts[2])
    }
    if (p.path[0] === "node") {
      const role = p.path[2] === "p" ? "" : parts[2] + " "
      label = ("Point " + parts[1] + " · " + role + (parts[3] ?? "")).trim()
    }
    if (p.path[0] === "transform" && ["x","y"].includes(p.path[1])) label = "Position " + label
    if (p.path.length === 1 && ["rotation","shear"].includes(p.path[0])) label = "Block " + label
    return [pathId(p.path),label]
  }))
}

export function keyControls(animation: Animation, host: Host) {
  const panel = document.querySelector<HTMLElement>("#timeline")!
  const list = panel.querySelector<HTMLElement>(".tl-rows")!
  const bar = panel.querySelector<HTMLElement>(".tl-edit")!
  const box = panel.querySelector<HTMLElement>("#tl-value")!
  const sheet = panel.querySelector<HTMLElement>(".tl-sheet")!
  const select = (name: string, onChange: (value: string) => void) =>
    new Select<string>({element: panel.querySelector<HTMLSelectElement>("#tl-" + name)!, onChange})
  let id = "", path = '["transform","x"]'
  let fields: Property[] = []
  let selection: KeyRef[] = [], clipboard: KeyRef[] = []
  let marks = new Map<HTMLElement, KeyRef>()
  let input: NumberInput | ColorInput | Select<string> | Input | undefined
  let cancelDrag: (() => void) | undefined
  let currentTime = -1
  const owner = select("owner", value => choose(value,path))
  const property = select("property", value => choose(id,value))
  const orient = new Toggle({element:panel.querySelector("#tl-orient")!, onChange(enabled) {
    host.stop()
    animation.setAutoOrient(id,enabled)
    host.sync()
    focus()
  }})
  const clips = clipControls(panel,animation,{
    timing:()=>host.scope().timing,stop:host.stop,sync:host.sync,select:(id,remap)=>choose(id,remap ? pathId(["timeRemap"]) : path),gesture
  })
  const graph = curveEditor(panel,{
    stop:host.stop, inspect:inspector,
    preview(ref) {
      if (!ref) {
        clips.preview()
        return animation.previewCurve()
      }
      const tracks = animation.tracks(ref.id)
      const track = tracks.find(t=>pathId(t.path) === pathId(ref.path))!
      track.keys[track.keys.findIndex(k=>k.time === ref.key.time)] = ref.key
      if (ref.path[0]==="timeRemap") clips.preview(track)
      animation.previewCurve({id:ref.id,tracks})
    },
    commit(ref) {
      host.stop()
      try {
        animation.setKey(ref.id,ref.path,ref.key)
      } catch (error) {
        notify(error instanceof Error ? error.message : "Invalid curve","error")
      }
      host.sync()
    }
  })
  const ease = select("easing", value => {
    const easing = presets.find(p => p === value)
    if (easing && graph.active()) return graph.commit(easing)
    if (easing && selection.length) apply(selection,selection.map(k => ({ ...k,key:{ ...k.key,easing } })))
  })
  const add = new Button({element: panel.querySelector("#tl-add")!,onClick: () => put()})
  const remove = new Button({element: panel.querySelector("#tl-delete")!,onClick: () => erase()})
  const focus = () => panel.focus({preventScroll:true})
  const field = () => fields.find(p => pathId(p.path) === path)
  function reveal() {
    const current = list.querySelector<HTMLElement>(".current")
    if (!current) return
    const scroll = sheet.parentElement!
    const top = current.getBoundingClientRect().top - scroll.getBoundingClientRect().top
    const ruler = list.offsetTop
    if (top < ruler) scroll.scrollTop += top - ruler
    else if (top + current.offsetHeight > scroll.clientHeight)
      scroll.scrollTop += top + current.offsetHeight - scroll.clientHeight
  }
  function choose(next: string, target: string, keepFocus = false) {
    host.stop()
    selection = []
    id = next
    path = target
    if (!keepFocus) focus()
    render()
    reveal()
  }
  function apply(deleted: KeyRef[], added: KeyRef[]) {
    host.stop()
    try {
      animation.replaceMany(editTracks(animation.tracks,deleted,added))
    } catch (error) {
      notify(error instanceof Error ? error.message : "Invalid keyframe", "error")
      render()
      return
    }
    selection = added
    if (added.length) {
      id = added[0].id
      path = pathId(added[0].path)
      host.show(added[0].key.time)
    }
    focus()
    host.sync()
    reveal()
  }
  function here() {
    return [...marks.values()].find(k => k.id === id && pathId(k.path) === path && Math.abs(k.key.time-host.time()) < 1e-9)
  }
  function put(value?: AnimationKey["value"]) {
    const p = field()
    if (!p) return
    const old = here()
    const time = old?.key.time ?? host.time()
    const key = { ...old?.key, time, value: value ?? old?.key.value ?? animation.valueAt(id,p.path,time) }
    apply(old ? [old] : [], [{id,path:p.path,key}])
  }
  function erase() {
    if (selection.length) apply(selection,[])
  }
  function highlight() {
    const selected = new Set(selection.map(keyId))
    for (const [element,ref] of marks) element.classList.toggle("selected",selected.has(keyId(ref)))
    remove.disabled = !selection.length
    remove.element.textContent = selection.length > 1 ? "Delete (" + selection.length + ")" : "Delete"
  }
  function inspector() {
    const p = field()
    if (!p) return
    currentTime = host.time()
    const key = here()?.key
    const value = key?.value ?? (animation.tracks(id).some(t => pathId(t.path) === path) ?
      animation.valueAt(id,p.path,currentTime) : p.value)
    const many = selection.length > 1
    box.hidden = many
    add.disabled = many
    add.element.textContent = key ? "◆ Key" : "◇ Add key"
    add.element.classList.toggle("keyed",!!key)
    const discrete = typeof value !== "number" && p.type !== "rgba"
    const lane = [...marks.values()].filter(k=>k.id===id && pathId(k.path)===path)
    const segment = graph.show(lane,currentTime,many ? "Select one key or click between keys to edit a curve." :
      discrete ? "This property uses step interpolation." : "")
    const easing = (segment ?? selection[0])?.key.easing ?? "linear"
    const custom = Array.isArray(easing)
    ease.setOptions([...presets.map(value => ({value, label:friendly(value)})),
      ...(custom ? [{value:"custom",label:"Custom",disabled:true}] : [])])
    ease.value = discrete ? "hold" : custom ? "custom" : easing
    ease.disabled = !segment && !selection.length || discrete
    input?.destroy()
    box.replaceChildren()
    if (many) return
    if (p.path[0] === "appearance") { box.textContent = "Layer layout"; return }
    const remap = p.path[0]==="timeRemap"
    const label = remap ? "Local time in seconds" : "Key value"
    if (typeof value === "number") {
      const factor = p.path.at(-1) === "rotation" ? 180 / Math.PI :
        p.path[0]==="widthPoint" || ["opacity","alpha","scaleX","scaleY"].includes(p.path.at(-1)!) ? 100 : 1
      const shown = Number((value * factor).toFixed(6))
      input = new NumberInput({label, hideLabel:true, value:shown,
        unit: remap ? " s" : factor === 100 ? "%" : factor !== 1 ? "°" : undefined,
        onCommit(change) {
          const n = applyNumberChange(shown,change)
          if (n===null || n===shown) return
          if (p.path[0]==="widthPoint") return put(Math.max(0,Math.min(p.path[2]==="at" ? 1 : maxWidthFactor,n/factor)))
          put(remap ? Math.max(0,Math.min(n,animation.timelines().scopes.get(id)!.timing.duration)) : n / factor)
        }})
    } else if (p.type === "rgba") {
      const color = new Color(String(value))
      input = new ColorInput({label,hideLabel:true,value:color,alpha:true,
        onCommit: change => put(applyColorChange(color,change).toRgbaString())})
    } else if (p.choices || typeof value === "boolean") {
      input = new Select<string>({label,hideLabel:true,value:String(value),
        options:(p.choices ?? ["true","false"]).map(option),
        onChange: v => put(typeof value === "boolean" ? v === "true" : v)})
    } else {
      input = new Input({label,hideLabel:true,value,onCommit: v => put(v)})
    }
    box.append(input.root)
  }
  function render(reset = false, initial = false) {
    if (reset) {
      clipboard = []
      id = ""
      path = '["transform","x"]'
    }
    const scope = host.scope()
    const owners = animation.owners().filter(o=>scope.members.has(o.id))
    if (reset || initial) {
      selection = []
      id = owners.find(o => o.selected)?.id ?? id
    }
    if (!owners.some(o => o.id === id)) id = (owners.find(o => o.animated) ?? owners[0])?.id ?? ""
    const clip = owners.find(o=>o.id===id)?.clip
    clips.show(clip)
    bar.hidden = !id
    marks = new Map()
    list.replaceChildren()
    if (!id) {
      graph.show([],0,"")
      fields = []
      selection = []
      input?.destroy()
      input = undefined
      box.replaceChildren()
      const hint = document.createElement("small")
      hint.textContent = scope.id ? "This frame has no objects on its timeline." : "Close Animate and draw an object to start."
      list.append(hint)
      return
    }
    orient.pressed = owners.find(o=>o.id===id)!.autoOrient
    owner.setOptions(owners.map(o => ({value:o.id,label:o.label})))
    owner.value = id
    fields = animation.properties(id).filter(p=>p.path[0]!=="timeRemap" || clip?.remap)
    const labels = propertyLabels(fields)
    if (!labels.has(path)) path = pathId(fields[0].path)
    property.setOptions([...labels].map(([value,label]) => ({value,label})))
    property.value = path
    for (const obj of owners) {
      if (obj.clip && !obj.clip.remap) list.append(clips.lane(obj.clip,obj.label))
      if (!obj.animated && obj.id !== id) continue
      const names = obj.id === id ? labels : propertyLabels(animation.properties(obj.id))
      const tracks = animation.tracks(obj.id)
      if (obj.id === id && !tracks.some(t => pathId(t.path) === path)) tracks.push({path:field()!.path,keys:[]})
      for (const track of tracks) {
        const remap = track.path[0]==="timeRemap"
        if (remap && !obj.clip?.remap) continue
        const channel = pathId(track.path)
        const lane = document.createElement("div")
        lane.classList.toggle("current",obj.id === id && channel === path)
        const name = document.createElement("b")
        name.textContent = remap ? obj.label+" / Time Remap" : obj.label.split(" · ")[0] + " / " + names.get(channel)
        name.title = obj.label + " / " + names.get(channel)
        name.onclick = () => choose(obj.id,channel)
        const line = document.createElement("div")
        line.className = "tl-marks"
        line.dataset.owner = obj.id
        line.dataset.path = channel
        if (remap && obj.clip) {
          lane.classList.add("remap-lane")
          lane.style.height = (remapHeight+16)+"px"
          clips.graph(line,obj.clip,track)
        }
        lane.append(name,line)
        list.append(lane)
        for (const key of track.keys) {
          if (key.time > host.scope().timing.duration) continue
          const mark = document.createElement("i")
          mark.title = name.textContent + " · " + key.time + "s"
          if (remap && obj.clip) {
            mark.style.top = remapY(Number(key.value),obj.clip.timing.duration)-4+"px"
            mark.title += " → "+key.value+"s"
          }
          mark.style.left = key.time / host.scope().timing.duration * 100 + "%"
          line.append(mark)
          marks.set(mark,{id:obj.id,path:track.path,key})
        }
      }
    }
    if (initial) reveal()
    const ids = new Set(selection.map(keyId))
    selection = [...marks.values()].filter(k => ids.has(keyId(k)))
    const existing = here()
    if (!selection.length && existing) selection = [existing]
    highlight()
    inspector()
  }

  function gesture(e: PointerEvent, move: (e: PointerEvent) => void, finish: () => void, cancel: () => void) {
    const controller = new AbortController()
    const {signal} = controller
    sheet.onpointermove = null
    sheet.setPointerCapture(e.pointerId)
    function end() {
      controller.abort()
      cancelDrag = undefined
      if (sheet.hasPointerCapture(e.pointerId)) sheet.releasePointerCapture(e.pointerId)
    }
    cancelDrag = () => { end(); cancel() }
    sheet.addEventListener("pointermove", event => {
      if (event.pointerId === e.pointerId) move(event)
    },{signal})
    sheet.addEventListener("pointerup", event => {
      if (event.pointerId !== e.pointerId) return
      move(event)
      end()
      finish()
    },{signal})
    sheet.addEventListener("pointercancel", event => {
      if (event.pointerId === e.pointerId) cancelDrag?.()
    },{signal})
    sheet.addEventListener("lostpointercapture", event => {
      if (event.pointerId === e.pointerId) cancelDrag?.()
    },{signal})
    window.addEventListener("blur", () => cancelDrag?.(),{signal})
  }

  function pointer(e: PointerEvent) {
    const target = e.target as HTMLElement
    if (!list.contains(target)) return false
    const ref = marks.get(target)
    const previous = selection
    const oldTime = host.time()
    const undo = () => {
      selection = previous
      host.show(oldTime)
      render()
    }
    focus()
    host.stop()
    if (!ref) {
      const area = document.createElement("div")
      area.className = "tl-marquee"
      sheet.append(area)
      const bounds = sheet.getBoundingClientRect()
      const origin = e.clientX - bounds.left
      const lane = target.closest(".tl-marks")
      const line = (lane ?? list.querySelector(".tl-marks"))?.getBoundingClientRect()
      const time = line ? host.snap((e.clientX - line.left) / line.width * host.scope().timing.duration) : oldTime
      let dragged = false
      gesture(e,event => {
        if (Math.hypot(event.clientX-e.clientX,event.clientY-e.clientY) < 3 && !dragged) return
        dragged = true
        const rect = sheet.getBoundingClientRect()
        const x = event.clientX - rect.left
        const y = event.clientY - rect.top
        const top = e.clientY - bounds.top
        Object.assign(area.style, {left:Math.min(origin,x)+"px",top:Math.min(top,y)+"px",
          width:Math.abs(x-origin)+"px",height:Math.abs(y-top)+"px"})
        const box = area.getBoundingClientRect()
        const hits = new Set(e.shiftKey ? previous : [])
        for (const [mark,k] of marks) {
          const r = mark.getBoundingClientRect()
          if (r.left <= box.right && r.right >= box.left && r.top <= box.bottom && r.bottom >= box.top) hits.add(k)
        }
        selection = [...hits]
        highlight()
      },() => {
        area.remove()
        if (!dragged) {
          selection = []
          host.show(time)
          if (lane instanceof HTMLElement) {
            id = lane.dataset.owner!
            path = lane.dataset.path!
          }
        } else if (selection.length) {
          id = selection[0].id
          path = pathId(selection[0].path)
          host.show(selection[0].key.time)
        }
        render()
      },() => { area.remove(); undo() })
      return true
    }
    if (e.shiftKey && selection.includes(ref)) {
      selection = selection.filter(k => k !== ref)
      if (selection.length) {
        id = selection[0].id
        path = pathId(selection[0].path)
        host.show(selection[0].key.time)
        render()
      } else {
        highlight()
        inspector()
      }
      return true
    }
    const group = selection.includes(ref) ? selection : e.shiftKey ? [...selection,ref] : [ref]
    selection = group
    highlight()
    // Retiming one coordinate of a spatial waypoint must move its partner too.
    const dragGroup = new Set(group)
    for (const k of group) {
      if (k.path[0]!=="transform" || !["x","y"].includes(k.path[1])) continue
      const position = [...marks.values()].filter(m=>m.id===k.id && m.path[0]==="transform" &&
        ["x","y"].includes(m.path[1]))
      const xs = position.filter(m=>m.path[1]==="x")
      const i = xs.findIndex(m=>m.key.time===k.key.time)
      if (i>=0 && (xs[i].key.motion || xs[i-1]?.key.motion))
        for (const other of position) if (other.key.time===k.key.time) dragGroup.add(other)
    }
    const moving = [...dragGroup]
    const duration = host.scope().timing.duration
    const width = target.parentElement!.getBoundingClientRect().width
    const ghosts = new Map<KeyRef,HTMLElement>()
    const local = ref.path[0]==="timeRemap" && moving.length===1 && !e.altKey ?
      animation.timelines().scopes.get(ref.id)?.timing : undefined
    let vertical = false
    let next: KeyRef[] | undefined
    gesture(e,event => {
      const dx = event.clientX - e.clientX
      const dy = event.clientY-e.clientY
      if (!next) {
        if (Math.max(Math.abs(dx),local ? Math.abs(dy) : 0)<3) return
        vertical = !!local && Math.abs(dy)>Math.abs(dx)
      }
      const delta = vertical ? 0 : host.snap(ref.key.time + dx / width * duration) - ref.key.time
      next = offsetKeys(moving,delta,duration)
      if (!ghosts.size) for (const [mark,k] of marks) {
        if (!dragGroup.has(k)) continue
        const ghost = mark.cloneNode() as HTMLElement
        ghost.classList.add("ghost")
        mark.parentElement!.append(ghost)
        ghosts.set(k,ghost)
        if (!e.altKey) mark.style.opacity = "0.25"
      }
      if (vertical && local) {
        const value = snapTime(Number(ref.key.value)-dy*local.duration/remapHeight,local)
        next[0].key.value = value
        ghosts.get(ref)!.style.top = remapY(value,local.duration)-4+"px"
        const tracks = editTracks(animation.tracks,[ref],next).get(ref.id)!
        const track = tracks.find(t=>t.path[0]==="timeRemap")!
        track.keys.sort((a,b)=>a.time-b.time)
        clips.preview(track)
        animation.previewCurve({id:ref.id,tracks})
      }
      moving.forEach((k,i) => ghosts.get(k)!.style.left = next![i].key.time / duration * 100 + "%")
      host.show(next[group.indexOf(ref)].key.time)
    },() => {
      if (vertical) animation.previewCurve()
      if (next && (Math.abs(next[0].key.time-group[0].key.time)>1e-9 || next[0].key.value!==group[0].key.value)) {
        apply(e.altKey ? [] : moving,next)
      } else {
        selection = e.shiftKey ? group : [ref]
        id = ref.id
        path = pathId(ref.path)
        host.show(ref.key.time)
        render()
      }
    },()=>{ if (vertical) animation.previewCurve(); undo() })
    return true
  }

  function shortcut(e: KeyboardEvent) {
    if (graph.dragging()) {
      if (e.code === "Escape") graph.cancel()
      return true
    }
    if (cancelDrag) {
      if (e.code === "Escape") cancelDrag()
      return true
    }
    if (!id || e.altKey) return false
    if (e.metaKey || e.ctrlKey) {
      if (e.shiftKey) return false
      if (e.code === "KeyA") {
        selection = [...marks.values()]
        highlight()
        inspector()
      } else if (e.code === "KeyC" && selection.length) clipboard = structuredClone(selection)
      else if (e.code === "KeyV" && clipboard.length) {
        const first = Math.min(...clipboard.map(k => k.key.time))
        apply([],offsetKeys(clipboard,host.time()-first,host.scope().timing.duration))
      } else if (e.code === "KeyD" && selection.length) {
        const times = selection.map(k => k.key.time)
        apply([],offsetKeys(selection,Math.max(...times)-Math.min(...times)+1/host.scope().timing.fps,host.scope().timing.duration))
      } else return false
    } else if (e.code === "KeyK") put()
    else if (e.code === "Backspace" || e.code === "Delete") erase()
    else if (e.code === "Escape" && selection.length) {
      selection = []
      highlight()
      inspector()
    } else return false
    return true
  }

  function update() {
    if (!id || cancelDrag || currentTime === host.time()) return
    const key = here()
    selection = key ? [key] : []
    highlight()
    inspector()
  }
  function selectObject(next: string, channel?: string[]) {
    choose(next,channel ? pathId(channel) : path,!!document.activeElement?.closest("#appearance, #text-panel, #inspector"))
  }
  return { render, pointer, shortcut, update, selectObject, ownerId:()=>id, progress:graph.progress, cancel() { graph.cancel(); cancelDrag?.() } }
}
