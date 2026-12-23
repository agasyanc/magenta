import { remapSampler, type AnimationTrack } from "./animation"
import { Button, NumberInput, Toggle } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import { normalPlayback, type Clip, type FramePlayback, type Timeline } from "./timing"
import type { createEditor } from "./editor"

type Animation = ReturnType<typeof createEditor>["animation"]
type Host = {
  timing():Timeline
  stop():void
  sync():void
  select(id:string,remap?:boolean):void
  gesture(e:PointerEvent,move:(event:PointerEvent)=>void,finish:()=>void,cancel:()=>void):void
}

export const remapHeight = 56
export const remapY = (value:number,duration:number)=>8+remapHeight*(1-Math.max(0,Math.min(1,value/duration)))
const rounded = (n:number)=>Number(n.toFixed(6))
const speedLimit = (n:number)=>Math.max(.01,Math.min(100,n))
const startLimit = (n:number)=>Math.max(-86400,Math.min(86400,n))

export function clipControls(panel:HTMLElement,animation:Animation,host:Host) {
  const box = panel.querySelector<HTMLElement>(".tl-playback")!
  let active:Clip | undefined

  function commit(change:Partial<FramePlayback>) {
    if (!active) return
    host.stop()
    animation.setPlayback(active.id,{...active.playback,...change})
    host.sync()
  }
  function field(key:"start" | "speed") {
    return new NumberInput({element:box.querySelector<HTMLInputElement>("#tl-"+key)!,value:normalPlayback[key],
      onCommit(change) {
        if (!active) return
        const current = active.playback[key]
        const n = applyNumberChange(current,change)
        if (n===null || !Number.isFinite(n)) return show(active)
        const value = key==="start" ? startLimit(n) : speedLimit(n)
        if (value!==current) commit({[key]:value})
        else show(active)
      }})
  }
  const remap = new Toggle({element:box.querySelector("#tl-remap")!,onChange(enabled) {
    if (!active) return
    const id = active.id
    host.stop()
    animation.setTimeRemap(id,enabled)
    host.sync()
    host.select(id,enabled)
  }})
  const start = field("start"), speed = field("speed")
  const reverse = new Toggle({element:box.querySelector("#tl-reverse")!,onChange:reverse=>commit({reverse})})
  new Button({element:box.querySelector("#tl-playback-reset")!,onClick:()=>commit(normalPlayback)})

  function show(clip?:Clip) {
    active = clip
    box.hidden = !clip
    if (!clip) return
    remap.pressed = !!clip.remap
    box.classList.toggle("remapped",!!clip.remap)
    const p = clip.playback
    start.sync(rounded(p.start))
    speed.sync(rounded(p.speed))
    reverse.pressed = p.reverse
    box.querySelector("span")!.textContent = clip.remap ?
      "Local time · 0 – "+clip.timing.duration+" s" : rounded(clip.timing.duration/p.speed)+" s / cycle"
  }

  function lane(clip:Clip,label:string) {
    const row = document.createElement("div")
    row.className = "tl-clip"
    row.classList.toggle("editing",active?.id===clip.id)
    const name = document.createElement("b")
    name.textContent = label
    name.title = label+" · Frame playback"
    name.onclick = ()=>host.select(clip.id)
    const rail = document.createElement("div")
    rail.className = "clip-rail"
    const strip = document.createElement("div")
    strip.className = "clip-strip"
    const text = document.createElement("span")
    const edge = document.createElement("div")
    edge.className = "clip-edge"
    edge.title = "Drag to change playback speed"
    strip.append(text)
    rail.append(strip,edge)
    row.append(name,rail)
    const {duration,fps} = host.timing()
    const percent = (seconds:number)=>100*seconds/duration+"%"

    function position(p:FramePlayback) {
      const cycle = clip.timing.duration/p.speed
      const end = p.start+cycle
      const left = Math.max(0,p.start)
      const right = clip.timing.loop ? duration : Math.min(duration,end)
      strip.style.left = percent(left)
      strip.style.width = percent(Math.max(0,right-left))
      strip.hidden = right<=left
      if (right>left) {
        const period = 100*cycle/(right-left)
        const offset = 100*((p.start-left)%cycle)/(right-left)
        strip.style.setProperty("--period",period+"%")
        strip.style.setProperty("--offset",offset+"%")
      }
      edge.hidden = end<=0 || end>duration
      edge.style.left = percent(end)
      text.textContent = (p.reverse ? "◀ " : "▶ ")+rounded(p.speed)+"×"+(clip.timing.loop ? "  ↻" : "")
      strip.title = "Start "+rounded(p.start)+" s · "+text.textContent
    }
    position(clip.playback)
    rail.onpointerdown = e=>{
      if (e.button!==0 || !e.isPrimary) return
      e.stopPropagation()
      e.preventDefault()
      host.stop()
      panel.focus({preventScroll:true})
      const stretch = e.target===edge
      const initial = clip.playback
      const width = rail.getBoundingClientRect().width
      let next = initial
      function move(event:PointerEvent) {
        const dx = event.clientX-e.clientX
        const shift = Math.round(dx*duration/width*fps)/fps
        if (Math.abs(dx)<2 || !shift || e.target===rail) next = initial
        else if (stretch) {
          const length = Math.max(1/fps,clip.timing.duration/initial.speed+shift)
          next = {...initial,speed:speedLimit(clip.timing.duration/length)}
        } else next = {...initial,start:startLimit(rounded(initial.start+shift))}
        position(next)
        if (active?.id===clip.id) show({...clip,playback:next})
        animation.previewPlayback({...clip,playback:next})
      }
      host.gesture(e,move,()=>{
        animation.previewPlayback()
        if (next!==initial) animation.setPlayback(clip.id,next)
        if (active?.id!==clip.id) host.select(clip.id)
        host.sync()
      },()=>{
        animation.previewPlayback()
        position(initial)
        if (active?.id===clip.id) show(clip)
      })
    }
    return row
  }
  // The graph uses the same Palka track as playback, before FPS quantization.
  function graph(line:HTMLElement,clip:Clip,track:AnimationTrack) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg")
    svg.setAttribute("viewBox","0 0 400 "+(remapHeight+16))
    svg.setAttribute("preserveAspectRatio","none")
    svg.classList.add("remap-graph")
    const plot = document.createElementNS(svg.namespaceURI,"polyline")
    const sample = remapSampler(clip.id,track)
    const duration = host.timing().duration
    const points = Array.from({length:401},(_,x)=>{
      return x+","+rounded(remapY(sample(x/400*duration),clip.timing.duration))
    })
    plot.setAttribute("points",points.join(" "))
    svg.append(plot)
    line.querySelector(".remap-graph")?.remove()
    line.prepend(svg)
  }

  function preview(track?:AnimationTrack) {
    if (!active?.remap) return
    const line = panel.querySelector<HTMLElement>(".current .tl-marks")
    if (line && line.dataset.path===JSON.stringify(active.remap.path)) graph(line,active,track ?? active.remap)
  }
  return {show,lane,graph,preview}
}
