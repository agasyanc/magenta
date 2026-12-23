import { Curve } from "@agasyanc/palka/animation"
import { NumberInput, Toggle } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import { easingCurve } from "./motion"
import type { AnimationKey } from "./animation"
import type { KeyRef } from "./keyframes"

type Easing = NonNullable<AnimationKey["easing"]>
type Controls = Extract<Easing, number[]>
type Interval = { start: KeyRef, end: number }
type Host = {
  stop(): void
  inspect(): void
  preview(ref?: KeyRef): void
  commit(ref: KeyRef): void
}

const rounded = (n: number) => Number(n.toFixed(4))
const clamp = (x: number) => Math.max(0, Math.min(1, x))

export function curveEditor(panel: HTMLElement, host: Host) {
  const box = panel.querySelector<HTMLElement>(".tl-curve")!
  const svg = box.querySelector("svg")!
  const hint = box.querySelector("small")!
  const caption = box.querySelector("header span")!
  const handles = [...svg.querySelectorAll<SVGCircleElement>(".handle")]
  const dot = svg.querySelector<SVGCircleElement>(".progress")!
  const path = (name: string, d: string) => svg.querySelector("." + name)!.setAttribute("d",d)
  const toggle = new Toggle({element: panel.querySelector("#tl-curve")!, onChange() {
    host.inspect()
    panel.focus({preventScroll:true})
  }})
  let interval: Interval | undefined
  let lane: KeyRef[] = []
  const highlight = document.createElement("div")
  highlight.className = "curve-interval"
  let controls: Controls = [1/3,1/3,2/3,2/3]
  let curve: Curve | undefined
  let time = 0
  let low = 0, high = 1
  let cancel: (() => void) | undefined
  const inputs = [...box.querySelectorAll("input")].map((element,i) =>
    new NumberInput({element, value:0, onCommit(change) {
      const n = applyNumberChange(controls[i],change)
      if (n === null || !Number.isFinite(n)) return draw()
      const next: Controls = [...controls]
      next[i] = i % 2 ? n : clamp(n)
      if (next[i] !== controls[i]) commit(next)
      else draw()
    }}))

  function changed(easing: Easing): KeyRef {
    const ref = interval!.start
    return {...ref,key:{...ref.key,easing}}
  }
  function commit(easing: Easing) {
    if (interval) host.commit(changed(easing))
  }

  const width = () => Math.max(1,svg.clientWidth - 36)
  const height = () => Math.max(1,svg.clientHeight - 24)
  const x = (n: number) => 18 + n * width()
  const y = (n: number) => 12 + (high - n) / (high - low) * height()
  const point = (a: number,b: number) => x(a) + " " + y(b)
  function place(circle: SVGCircleElement,a: number,b: number) {
    circle.setAttribute("cx",String(x(a)))
    circle.setAttribute("cy",String(y(b)))
  }
  function progress(next: number) {
    time = next
    if (!interval) return
    const start = interval.start.key.time
    const t = (time-start)/(interval.end-start)
    dot.style.display = t < 0 || t > 1 ? "none" : ""
    place(dot,clamp(t),curve ? curve.evaluate(t) : Number(t >= 1))
  }
  function draw() {
    if (!interval) return
    const [a,b,c,d] = controls
    if (!cancel) {
      low = Math.min(-.25,b,d)
      high = Math.max(1.25,b,d)
    }
    const start = point(0,0), end = point(1,1)
    const first = point(a,b), last = point(c,d)
    path("grid",[0,.25,.5,.75,1].map(t=>"M"+point(t,0)+"V"+y(1)+"M"+point(0,t)+"H"+x(1)).join(""))
    path("guide","M"+start+"L"+end)
    path("line","M"+start+(curve ? "C"+first+" "+last+" "+end : "H"+x(1)+"V"+y(1)))
    path("arms",curve ? "M"+start+"L"+first+"M"+end+"L"+last : "")
    place(handles[0],a,b)
    place(handles[1],c,d)
    for (const handle of handles) handle.style.display = curve ? "" : "none"
    inputs.forEach((input,i) => {
      input.disabled = !curve
      input.sync(rounded(controls[i]))
    })
    progress(time)
  }
  new ResizeObserver(draw).observe(svg)

  function follow(next: number) {
    if (interval && !cancel && (next < interval.start.key.time && interval.start !== lane[0] ||
        next >= interval.end && interval.end !== lane.at(-1)!.key.time)) {
      show(lane,next,"")
    } else progress(next)
  }

  function show(keys: KeyRef[], current: number, message: string) {
    cancel?.()
    interval = undefined
    highlight.remove()
    lane = keys
    box.hidden = !toggle.pressed || !!panel.querySelector(".tl-edit[hidden]")
    if (box.hidden) return
    time = current
    caption.textContent = ""
    hint.textContent = message || (keys.length < 2 ? "Add two keys to edit interpolation." : "")
    if (hint.textContent) return
    let index = 0
    while (index < keys.length-2 && keys[index+1].key.time <= time + 1e-9) index++
    const start = keys[index], end = keys[index+1].key.time
    interval = {start,end}
    caption.textContent = rounded(start.key.time) + " → " + rounded(end) + " s"
    const easing = start.key.easing ?? "linear"
    curve = easingCurve(easing)
    box.classList.toggle("held", !curve)
    const row = panel.querySelector(".current .tl-marks")
    if (row) {
      const marks = row.querySelectorAll<HTMLElement>("i:not(.ghost)")
      highlight.style.left = marks[index].style.left
      highlight.style.right = "calc(100% - " + marks[index+1].style.left + ")"
      row.prepend(highlight)
    }
    controls = curve?.controls ? [...curve.controls] : [1/3,1/3,2/3,2/3]
    draw()
    return start
  }

  handles.forEach((handle,index) => handle.onpointerdown = e => {
    if (e.button !== 0 || !interval || cancel) return
    e.preventDefault()
    host.stop()
    panel.focus({preventScroll:true})
    const before = controls, original = curve
    const w = width(), h = height() / (high-low)
    const i = index*2
    const controller = new AbortController()
    const {signal} = controller
    handle.setPointerCapture(e.pointerId)
    function end() {
      controller.abort()
      cancel = undefined
      if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId)
      host.preview()
    }
    cancel = () => {
      end()
      controls = before
      curve = original
      draw()
    }
    function move(event: PointerEvent) {
      if (event.pointerId !== e.pointerId) return
      controls = [...before]
      controls[i] = rounded(clamp(before[i]+(event.clientX-e.clientX)/w))
      controls[i+1] = rounded(before[i+1]-(event.clientY-e.clientY)/h)
      curve = Curve.bezier(...controls)
      draw()
      host.preview(changed(controls))
    }
    handle.addEventListener("pointermove",move,{signal})
    handle.addEventListener("pointerup",event => {
      if (event.pointerId !== e.pointerId) return
      if (event.clientX === e.clientX && event.clientY === e.clientY) return cancel?.()
      move(event)
      end()
      commit(controls)
    },{signal})
    handle.addEventListener("lostpointercapture",()=>cancel?.(),{signal})
    handle.addEventListener("pointercancel",()=>cancel?.(),{signal})
    window.addEventListener("blur",()=>cancel?.(),{signal})
  })
  return {show,progress:follow,commit,active:()=>!!interval,dragging:()=>!!cancel,cancel:()=>cancel?.()}
}
