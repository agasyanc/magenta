import { notify } from "./notifications"
import { motionPath } from "./motion"
import { keyControls } from "./key_controls"
import { Button, NumberInput, Select, Slider, Toggle } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import type { createEditor } from "./editor"
import { playbackTime, snapTime } from "./timing"

export function bindTimeline(editor: ReturnType<typeof createEditor>, refresh: () => void) {
  const { animation } = editor
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
  const panel = get("#timeline")
  const scroll = get(".tl-scroll")
  const sheet = get(".tl-sheet")
  const head = get(".tl-head")
  const range = get(".tl-range")
  const clock = get("#timeline time")
  const play = get<HTMLButtonElement>("#tl-play")
  const button = (id: string, onClick: () => void) =>
    new Button({ element: get<HTMLButtonElement>("#tl-" + id), onClick })

  let session = editor.fileSession(), page = editor.pageId()
  let revision = animation.revision()
  let timing = animation.timing()
  let scope = ""
  let members = new Set<string>()
  const views = new Map<string,{time:number,start:number,end:number,zoom:number,scroll:number}>()
  let time = 0, start = 0, end = timing.duration
  let zoom = 1, width = 1, left = 0
  let origin: number | undefined
  let request = 0

  function pause() {
    cancelAnimationFrame(request)
    origin = undefined
    panel.classList.remove("playing")
    refresh()
    play.textContent = "▶"
    play.setAttribute("aria-label", "Play")
  }
  function display(next: number, follow = false) {
    time = next
    keys.progress(time)
    const x = width * time / timing.duration
    head.hidden = x < scroll.scrollLeft
    head.style.left = left + x + "px"
    const pad = (n: number) => String(n).padStart(2, "0")
    clock.textContent = [Math.floor(time / 60), Math.floor(time % 60), Math.floor(time * timing.fps + 1e-7) % timing.fps].map(pad).join(":")
    if (follow && (x < scroll.scrollLeft || x > scroll.scrollLeft + scroll.clientWidth - left - 12))
      scroll.scrollLeft = x - 24
    refresh()
  }
  function seek(next: number) {
    pause()
    display(snapTime(next, timing), true)
    keys.update()
  }
  function tick(now: number) {
    if (origin === undefined) return
    const next = playbackTime(Math.max(start, (now - origin) / 1000), start, end, timing)
    if (time !== next.time) display(next.time, true)
    if (next.done) pause()
    else request = requestAnimationFrame(tick)
  }
  function togglePlayback() {
    if (origin !== undefined) return pause()
    if (time < start || time >= end) display(start, true)
    origin = performance.now() - time * 1000
    animation.autoKey()
    panel.classList.add("playing")
    play.textContent = "Ⅱ"
    play.setAttribute("aria-label", "Pause")
    request = requestAnimationFrame(tick)
  }

  function showRange() {
    range.style.left = left + width * start / timing.duration + "px"
    range.style.width = width * (end - start) / timing.duration + "px"
    clipOverlays()
  }
  function clipOverlays() {
    head.hidden = width * time / timing.duration < scroll.scrollLeft
    range.style.clipPath = "inset(-6px -6px -6px " + Math.max(-6, scroll.scrollLeft - width * start / timing.duration - 6) + "px)"
  }
  scroll.addEventListener("scroll", clipOverlays)
  function layout() {
    if (panel.hidden) return
    left = get(".tl-ruler b").offsetWidth + 10
    width = Math.max(1, scroll.clientWidth - left - 24) * zoom
    sheet.style.width = left + width + 24 + "px"
    const ticks = get(".tl-ticks")
    ticks.replaceChildren()
    const px = width / timing.duration
    const scale = 10 ** Math.floor(Math.log10(70 / px))
    const step = Math.max(1 / timing.fps, ([1,2,5].find(n => n * scale * px >= 70) ?? 10) * scale)
    sheet.style.setProperty("--interval", step * px + "px")
    for (let i = 0; i * step <= timing.duration + 1e-8; i++) {
      const label = document.createElement("span")
      label.textContent = Number((i * step).toFixed(4)) + "s"
      label.style.left = i * step * px + "px"
      ticks.append(label)
    }
    showRange()
    display(time)
  }
  const chooser = new Select<string>({element:get<HTMLSelectElement>("#tl-scope"),onChange:chooseTimeline})
  function chooseTimeline(id:string) {
    if (scope===id) return
    pause()
    keys.cancel()
    views.set(scope,{time,start,end,zoom,scroll:scroll.scrollLeft})
    const at = animation.previewTimeline(id,time)
    scope = id
    const saved = views.get(id)
    timing = animation.timelines(id).scopes.get(id)!.timing
    time = Math.min(timing.duration,saved?.time ?? at)
    start = saved && saved.start<timing.duration ? saved.start : 0
    end = saved && saved.end>start ? Math.min(timing.duration,saved.end) : timing.duration
    zoom = saved?.zoom ?? 1
    slider.value = Math.log2(zoom)
    sync(false,true)
    scroll.scrollLeft = saved?.scroll ?? 0
    panel.focus({preventScroll:true})
  }
  const local = new Toggle({element:get<HTMLButtonElement>("#tl-local"),onChange(enabled) {
    pause()
    animation.setTiming(enabled ? timing : undefined,scope)
    sync()
    panel.focus({preventScroll:true})
  }})
  const keys = keyControls(animation, {
    scope:()=>({id:scope,members,timing}),
    time: () => time, stop: pause, show: t => display(t),
    snap: t => snapTime(t,timing), sync
  })
  animation.focusLayer = id=>{
    if (!members.has(id)) chooseTimeline(animation.timelines().ownerClock.get(id) ?? "")
    keys.selectObject(id)
    refresh()
  }
  function sync(initial = false, switched = false) {
    const changed = session !== editor.fileSession() || page !== editor.pageId()
    let tree = animation.timelines(scope)
    if (changed || !tree.scopes.has(scope)) {
      keys.cancel()
      views.clear()
      scope = ""
      animation.previewTimeline("",0)
      tree = animation.timelines()
      switched = true
      zoom = 1
      slider.value = 0
      scroll.scrollLeft = 0
    }
    if (initial && !changed) {
      const selected = animation.owners().find(o=>o.selected)
      if (selected && !tree.members.has(selected.id))
        return chooseTimeline(tree.ownerClock.get(selected.id) ?? "")
    }
    members = tree.members
    const current = tree.scopes.get(scope)!
    const next = current.timing
    chooser.setOptions([...tree.scopes.values()].map(s=>({
      value:s.id,label:s.id && s.independent ? s.label+" · "+s.timing.duration+" s" : s.label
    })))
    chooser.value = scope
    local.element.hidden = !scope
    local.pressed = !!scope && current.independent
    const label = get(".tl-ruler b")
    label.textContent = current.label
    label.title = current.label
    if (changed || next.duration !== timing.duration || next.fps !== timing.fps) {
      pause()
      start = 0
      end = next.duration
      time = changed ? 0 : snapTime(time, next)
    }
    revision = animation.revision()
    session = editor.fileSession()
    page = editor.pageId()
    timing = next
    loop.pressed = timing.loop
    duration.sync(timing.duration)
    fps.sync(timing.fps)
    keys.render(changed || switched,initial || switched)
    layout()
  }

  function field(key: "duration" | "fps") {
    return new NumberInput({ element: get<HTMLInputElement>("#tl-" + key), value: timing[key],
      onCommit(change) {
        const value = applyNumberChange(timing[key], change) ?? timing[key]
        const n = key === "fps" ? Math.min(240, Math.max(1, Math.round(value))) : Math.min(86400, Math.max(0.1, value))
        animation.setTiming({ ...timing, [key]: n },scope)
        sync()
      } })
  }
  const fps = field("fps"), duration = field("duration")
  const loop = new Toggle({ element: get<HTMLButtonElement>("#tl-loop"), onChange(loop) {
    animation.setTiming({ ...timing, loop },scope)
    sync()
  } })
  const widthTool=new Toggle({element:get<HTMLButtonElement>("#tl-width"),onChange(enabled) {
    if (enabled) path.pressed=false
    panel.focus({preventScroll:true})
    refresh()
  }})
  const path = new Toggle({element:get<HTMLButtonElement>("#tl-path"),onChange(enabled) {
    if (enabled) widthTool.pressed=false
    const id = keys.ownerId()
    if (enabled && id && !motionPath(animation.tracks(id)).segments.length)
      notify("Move the object at a different time to create a path.")
    panel.focus({preventScroll:true})
    refresh()
  }})
  function scale(value: number, anchor = width * time / timing.duration - scroll.scrollLeft) {
    const x = (scroll.scrollLeft + anchor) / zoom
    zoom = 2 ** value
    layout()
    scroll.scrollLeft = x * zoom - anchor
  }
  const slider = new Slider({ element: get<HTMLInputElement>("#tl-scale"), min: 0, max: 6, step: 0.05, value: 0,
    onPreview: value => scale(value), onCancel: value => scale(value) })
  scroll.addEventListener("wheel", e => {
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    slider.value = Math.max(0, Math.min(6, slider.value - e.deltaY * 0.01))
    scale(slider.value, Math.max(0, e.clientX - scroll.getBoundingClientRect().left - left))
  }, { passive: false })

  function open(show: boolean) {
    if (show && !animation.startPreview()) return
    animate.pressed = show
    widthTool.pressed=show && animation.widthMode()
    if (widthTool.pressed) path.pressed=false
    document.body.classList.toggle("animating", show)
    panel.hidden = !show
    if (show) {
      panel.focus()
      sync(true)
    } else {
      pause()
      keys.cancel()
      animation.endPreview()
      get("canvas").focus()
    }
  }
  const animate = new Toggle({ element: get<HTMLButtonElement>("#animate"), controlled: true, onChange: open })
  button("close", () => open(false))
  button("play", togglePlayback)
  button("home", () => seek(start))
  button("prev", () => seek(time - 1 / timing.fps))
  button("next", () => seek(time + 1 / timing.fps))
  new ResizeObserver(layout).observe(scroll)
  const grip = get(".tl-resize")
  grip.onpointerdown = e => grip.setPointerCapture(e.pointerId)
  grip.onpointermove = e => {
    if (grip.hasPointerCapture(e.pointerId))
      document.body.style.setProperty("--dock", Math.max(216, Math.min(innerHeight * 0.7, innerHeight - e.clientY)) + "px")
  }
  sheet.onpointerdown = e => {
    if (e.button || !e.isPrimary || (e.target as HTMLElement).closest("b")) return
    sheet.onpointermove = null
    if (keys.pointer(e)) return
    panel.focus({ preventScroll: true })
    sheet.setPointerCapture(e.pointerId)
    pause()
    const edge = (e.target as HTMLElement).dataset.edge
    const move = (event: PointerEvent) => {
      if (!sheet.hasPointerCapture(event.pointerId)) return
      const x = event.clientX - sheet.getBoundingClientRect().left - left
      const value = snapTime(x / width * timing.duration, timing)
      if (edge === "start" && value < end) start = value
      if (edge === "end" && value > start) end = value
      showRange()
      display(edge === "start" ? start : edge === "end" ? end : value)
    }
    sheet.onpointermove = move
    move(e)
  }
  window.addEventListener("keydown", e => {
    if (panel.hidden || e.defaultPrevented || e.isComposing ||
        document.querySelector("dialog[open]") || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
    if (origin === undefined && keys.shortcut(e)) { e.preventDefault(); return }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const step = (e.shiftKey ? 10 : 1) / timing.fps
    switch (e.code) {
      case "KeyW": case "KeyV":
        widthTool.pressed=e.code==="KeyW"
        path.pressed=false
        refresh()
        break
      case "Escape": open(false); break
      case "Space": if (!e.repeat) togglePlayback(); break
      case "ArrowLeft": seek(time - step); break
      case "ArrowRight": seek(time + step); break
      case "Home": seek(start); break
      case "End": seek(end); break
      case "KeyI": if (time < end) start = time; showRange(); break
      case "KeyO": if (time > start) end = time; showRange(); break
      default: return
    }
    e.preventDefault()
  })
  return () => {
    if (panel.hidden) return undefined
    if (revision !== animation.revision()) sync()
    if (origin === undefined) keys.update()
    const id = keys.ownerId()
    animation.autoKey(origin === undefined && id ? {
      id,time,members,select:keys.selectObject,width:widthTool.pressed,
      motion:path.pressed ? {
        seek(at) {
          const axis = animation.tracks(id).find(t=>t.path[0]==="transform" && ["x","y"].includes(t.path[1]) &&
            t.keys.some(k=>k.time===at))?.path
          display(axis ? Math.min(timing.duration,at) : snapTime(at,timing),true)
          keys.selectObject(id,axis ?? ["transform","x"])
        },
        preview: tracks=>animation.previewCurve(tracks ? {id,tracks} : undefined),
        commit: tracks=>animation.replace(id,tracks)
      } : undefined
    } : undefined)
    return time
  }
}
