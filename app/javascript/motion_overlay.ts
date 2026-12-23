import { Matrix, Point, snapDirection } from "@agasyanc/palka/geometry"
import { CubicMotion } from "@agasyanc/palka/motion"
import { moveHandle } from "@agasyanc/palka/bezier"
import type { Canvas, CanvasKit, Paint } from "canvaskit-wasm"
import type { AnimationTrack } from "./animation"
import { motionPath, moveWaypoint, setMotion } from "./motion"

type Side = "incoming" | "outgoing"
type Hit = {index:number, part:Side | "anchor" | "segment", time:number}

export type MotionHost = {
  seek(time:number):void
  preview(tracks?:AnimationTrack[]):void
  commit(tracks:AnimationTrack[]):void
}

export function motionOverlay(tracks:AnimationTrack[], time:number, matrix:Matrix, zoom:number) {
  const {points,segments} = motionPath(tracks)
  if (!segments.length || !matrix.isInvertible) return
  const local = matrix.inverted()
  const world = (p:Point)=>matrix.transformPoint(p)
  const unit = 1/zoom
  const anchors = points.map(k=>world(k.p))
  const active = segments.findIndex(s=>time<s.b.time-1e-9)
  const index = active<0 ? segments.length-1 : active
  const segment = segments[index]
  const outgoing = world(segment.a.p.add(segment.motion.outgoing))
  const incoming = world(segment.b.p.add(segment.motion.incoming))
  const steps = 48
  const lines = segments.map(s=>s.held ? [] :
    Array.from({length:steps+1},(_,i)=>world(s.at(i/steps))))

  function draw(kit:CanvasKit, ctx:Canvas, paint:Paint) {
    const blue = kit.Color(51,85,220), gray = kit.Color(91,106,168)
    function line(a:Point,b:Point) { ctx.drawLine(a.x,a.y,b.x,b.y,paint) }
    function marker(p:Point,r:number,filled:boolean) {
      paint.setStyle(kit.PaintStyle.Fill)
      paint.setColor(filled ? blue : kit.WHITE)
      ctx.drawCircle(p.x,p.y,r*unit,paint)
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setStrokeWidth(1.6*unit)
      paint.setColor(filled ? kit.WHITE : blue)
      ctx.drawCircle(p.x,p.y,r*unit,paint)
    }
    function stroke(i:number) {
      paint.setColor(i===index ? blue : gray)
      paint.setStrokeWidth((i===index ? 2 : 1.25)*unit)
      const row = lines[i]
      for (let j=1;j<row.length;j++) line(row[j-1],row[j])
    }
    paint.setStyle(kit.PaintStyle.Stroke)
    lines.forEach((_,i)=>{if (i!==index) stroke(i)})
    stroke(index)
    if (!segment.held) {
      paint.setColor(gray)
      paint.setStrokeWidth(unit)
      line(anchors[index],outgoing)
      line(anchors[index+1],incoming)
      marker(outgoing,4,false)
      marker(incoming,4,false)
      for (let j=6;j<steps;j+=6) marker(lines[index][j],1.5,true)
      if (time>segment.a.time && time<segment.b.time)
        marker(world(segment.at((time-segment.a.time)/(segment.b.time-segment.a.time))),4,true)
    }
    anchors.forEach(p=>marker(p,5,false))
    points.forEach((k,i)=>{ if (Math.abs(k.time-time)<1e-9) marker(anchors[i],6,true) })
  }

  function hit(p:Point):Hit | undefined {
    const near = (a:Point)=>a.distance(p)<=7*unit
    let nearest:Hit | undefined
    for (let i=0;i<anchors.length;i++) if (near(anchors[i]) &&
      (!nearest || Math.abs(points[i].time-time)<Math.abs(nearest.time-time)))
      nearest = {index:i,part:"anchor",time:points[i].time}
    if (nearest) return nearest
    if (!segment.held) {
      if (near(outgoing)) return {index,part:"outgoing",time}
      if (near(incoming)) return {index,part:"incoming",time}
    }
    let best = 5*unit
    for (let offset=0;offset<segments.length;offset++) {
      const i = (index+offset)%segments.length
      const row = lines[i], {a,b} = segments[i]
      for (let j=1;j<row.length;j++) {
        const d = row[j].subtract(row[j-1])
        const t = Math.max(0,Math.min(1,p.subtract(row[j-1]).dot(d)/(d.dot(d)||1)))
        const dist = p.distance(row[j-1].add(d.multiply(t)))
        if (dist >= best-1e-8) continue
        best = dist
        nearest = {index:i,part:"segment",time:a.time+(b.time-a.time)*(j-1+t)/steps}
      }
    }
    return nearest
  }

  function edit(hit:Hit,start:Point,end:Point,event:PointerEvent) {
    const next = structuredClone(tracks)
    const delta = local.transformPoint(end).subtract(local.transformPoint(start))
    const {index:i,part} = hit
    const s = segments[i]
    if (part==="anchor") {
      moveWaypoint(next,points[i],event.shiftKey ? snapDirection(delta,Math.PI/4) : delta)
    } else if (part==="segment") {
      const d = delta.multiply(4/3)
      setMotion(next,s,new CubicMotion(s.motion.outgoing.add(d),s.motion.incoming.add(d)))
    } else {
      const prev = part==="incoming" ? s : segments[i-1]
      const following = part==="outgoing" ? s : segments[i+1]
      const pair = {incoming:prev?.motion.incoming ?? Point.zero(),outgoing:following?.motion.outgoing ?? Point.zero()}
      const raw = pair[part].add(delta)
      const moved = moveHandle(pair,part,event.shiftKey ? snapDirection(raw,Math.PI/4) : raw,event.altKey ? "mirrored" : "free")
      if (prev && !prev.held && (part==="incoming" || event.altKey))
        setMotion(next,prev,new CubicMotion(prev.motion.outgoing,moved.incoming))
      if (following && !following.held && (part==="outgoing" || event.altKey))
        setMotion(next,following,new CubicMotion(moved.outgoing,following.motion.incoming))
    }
    return next
  }

  function begin(e:PointerEvent,canvas:HTMLCanvasElement,worldPoint:(e:PointerEvent)=>Point,host:MotionHost,done:()=>void) {
    const start = worldPoint(e)
    const picked = hit(start)
    if (!picked) return
    const controller = new AbortController()
    const options = {capture:true,signal:controller.signal}
    e.preventDefault()
    canvas.focus({preventScroll:true})
    canvas.setPointerCapture(e.pointerId)
    let draft:AnimationTrack[] | undefined
    function move(event:PointerEvent) {
      if (event.pointerId!==e.pointerId) return
      const end = worldPoint(event)
      draft = end.distance(start)<2*unit ? undefined : edit(picked!,start,end,event)
      host.preview(draft)
    }
    function finish() {
      controller.abort()
      done()
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
      host.preview()
    }
    window.addEventListener("pointermove",move,options)
    window.addEventListener("pointerup",event=>{
      if (event.pointerId!==e.pointerId) return
      move(event)
      finish()
      if (draft) host.commit(draft)
      else if (event.altKey && picked.part!=="anchor" && segments[picked.index].spatial) {
        const next = structuredClone(tracks)
        setMotion(next,segments[picked.index])
        host.commit(next)
      }
      if (picked.part==="anchor" || (!draft && picked.part==="segment")) host.seek(picked.time)
    },options)
    canvas.addEventListener("lostpointercapture",finish,options)
    window.addEventListener("pointercancel",event=>{ if (event.pointerId===e.pointerId) finish() },options)
    window.addEventListener("blur",finish,options)
    window.addEventListener("keydown",event=>{
      if (event.code==="Escape") finish()
      event.preventDefault()
      event.stopImmediatePropagation()
    },options)
    return finish
  }
  return {draw,hit,begin}
}
