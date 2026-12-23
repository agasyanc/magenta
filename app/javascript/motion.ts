import { Curve } from "@agasyanc/palka/animation"
import { CubicMotion, velocityAt } from "@agasyanc/palka/motion"
import { Point } from "@agasyanc/palka/geometry"
import type { AnimationKey, AnimationTrack } from "./animation"

export type MotionHandles = [number,number,number,number]
type Axis = "x" | "y"
type Key = AnimationKey
type Easing = Key["easing"]

export function easingCurve(easing?:Easing) {
  if (easing===undefined || easing==="hold") return undefined
  if (Array.isArray(easing) && easing.length===4 && easing.every(Number.isFinite)) return Curve.bezier(...easing)
  if (typeof easing==="string" && ["linear","ease","easeIn","easeOut","easeInOut"].includes(easing)) return Curve[easing]
  throw new Error("Invalid easing")
}

const axisKeys = (tracks:AnimationTrack[],axis:Axis) =>
  tracks.find(t=>t.path[0]==="transform" && t.path[1]===axis)?.keys ?? []

function left(keys:{time:number}[], time:number) {
  let lo = 0, hi = keys.length
  while (lo < hi) {
    const mid = (lo+hi) >>> 1
    if (keys[mid].time <= time) lo = mid+1
    else hi = mid
  }
  return lo-1
}

function channel(keys:Key[]) {
  const curves = keys.map(k=>easingCurve(k.easing) ?? Curve.linear)
  return (time:number)=>{
    const i = left(keys,time)
    if (i<0) return Number(keys[0]?.value ?? 0)
    const a = keys[i], b = keys[i+1]
    if (!b || a.easing==="hold") return Number(a.value)
    return Number(a.value)+(Number(b.value)-Number(a.value))*curves[i].evaluate((time-a.time)/(b.time-a.time))
  }
}

export function spatialHandles(motion:CubicMotion):MotionHandles {
  return [motion.outgoing.x,motion.outgoing.y,motion.incoming.x,motion.incoming.y]
}

// Untouched intervals keep their original, independently timed X and Y channels.
// A spatial interval has paired endpoints and one progress curve, stored on X.
function buildPath(tracks:AnimationTrack[]) {
  const xs = axisKeys(tracks,"x"), ys = axisKeys(tracks,"y")
  const x = channel(xs), y = channel(ys)
  const times = [...new Set([...xs,...ys].map(k=>k.time))].sort((a,b)=>a-b)
  const points = times.map(time=>({time,p:new Point(x(time),y(time))}))
  const segments = points.slice(0,-1).map((a,i)=>{
    const b = points[i+1]
    const xi = left(xs,a.time), yi = left(ys,a.time)
    const kx = xs[xi], ky = ys[yi]
    const handles = kx?.time===a.time && ky?.time===a.time &&
      xs[xi+1]?.time===b.time && ys[yi+1]?.time===b.time ? kx.motion : undefined
    const delta = b.p.subtract(a.p).multiply(1/3)
    const motion = handles ? new CubicMotion(new Point(handles[0],handles[1]),new Point(handles[2],handles[3])) :
      new CubicMotion(delta,delta.multiply(-1))
    const driver = kx?.time===a.time ? kx : ky
    const easing = driver?.easing
    const curve = easingCurve(easing) ?? Curve.linear
    const held = (kx?.easing==="hold" && !!xs[xi+1]) || (ky?.easing==="hold" && !!ys[yi+1])
    function at(t:number) {
      if (t<=0) return a.p
      if (t>=1) return b.p
      if (handles && !held) return motion.mix(a.p,b.p,curve.evaluate(t))
      const time = a.time + (b.time-a.time)*t
      return new Point(x(time),y(time))
    }
    return {a,b,motion,spatial:!!handles,held,curve,easing,at}
  })
  return {points,segments}
}

export type MotionPath = ReturnType<typeof buildPath>
export type MotionSegment = MotionPath["segments"][number]
const paths = new WeakMap<AnimationTrack[],MotionPath>()
export function motionPath(tracks:AnimationTrack[]) {
  const cached = paths.get(tracks)
  if (cached) return cached
  const path = buildPath(tracks)
  if (tracks.every(t=>Object.isFrozen(t))) paths.set(tracks,path)
  return path
}

// Work in normalized interval time so the estimate is independent of FPS.
// A zero easing slope at an endpoint still has a well-defined travel direction.
function direction(s:MotionSegment,t:number) {
  if (s.spatial && !s.held) {
    const progress = s.curve.evaluate(t)
    const tangent = s.motion.tangent(s.a.p,s.b.p,progress)
    if (tangent) {
      const rate = s.curve.derivative(t) ||
        (t===1 ? progress-s.curve.evaluate(1-1e-5) : s.curve.evaluate(Math.min(1,t+1e-5))-progress)
      return rate<0 ? tangent.multiply(-1) : tangent
    }
  }
  // Sample strictly inside this interval, never across a Hold jump or corner.
  const u = Math.max(1e-5,Math.min(1-1e-5,t))
  const v = velocityAt(s.at,u,{step:1e-6,start:0,end:1})
  if (v && v.length()>1e-8) return v
}

// Resolve pauses from the path itself, so seeking and playback agree.
export function motionHeading(tracks:AnimationTrack[], time:number) {
  const path = motionPath(tracks)
  const {segments} = path
  if (!segments.length) return 0
  const i = Math.max(0,Math.min(segments.length-1,left(path.points,time)))
  const {a,b} = segments[i]
  const t = Math.max(0,Math.min(1,(time-a.time)/(b.time-a.time)))
  let v = direction(segments[i],t)
  for (let j=i-1; !v && j>=0; j--) v = direction(segments[j],1)
  for (let j=i+1; !v && j<segments.length; j++) v = direction(segments[j],0)
  return v ? Math.atan2(v.y,v.x) : 0
}

export function spatialPosition(tracks:AnimationTrack[],time:number) {
  if (!axisKeys(tracks,"x").some(k=>k.motion)) return
  const path = motionPath(tracks)
  const segment = path.segments[left(path.points,time)]
  if (segment?.spatial && !segment.held)
    return segment.at((time-segment.a.time)/(segment.b.time-segment.a.time))
}

function ensure(tracks:AnimationTrack[],axis:Axis,time:number,p:Point) {
  let track = tracks.find(t=>t.path[0]==="transform" && t.path[1]===axis)
  if (!track) {
    track = {path:["transform",axis],keys:[]}
    tracks.push(track)
  }
  const old = track.keys.find(k=>k.time===time)
  if (old) return old
  const key:Key = {time,value:p[axis]}
  track.keys.push(key)
  track.keys.sort((a,b)=>a.time-b.time)
  return key
}

export function moveWaypoint(tracks:AnimationTrack[],point:{time:number,p:Point},delta:Point) {
  for (const axis of ["x","y"] as const) {
    if (!delta[axis]) continue
    // A formerly stationary axis must stay put at the other waypoints.
    const keys = axisKeys(tracks,axis)
    if (!keys.some(k=>k.time===point.time)) {
      const {points} = motionPath(tracks)
      const i = points.findIndex(k=>k.time===point.time)
      for (const other of [points[i-1],points[i+1]]) if (other) ensure(tracks,axis,other.time,other.p)
    }
    ensure(tracks,axis,point.time,point.p).value = point.p[axis]+delta[axis]
  }
}

export function setMotion(tracks:AnimationTrack[],segment:MotionSegment,motion?:CubicMotion) {
  const {a,b,easing} = segment
  for (const axis of ["x","y"] as const) {
    const start = ensure(tracks,axis,a.time,a.p)
    ensure(tracks,axis,b.time,b.p)
    start.easing = easing
    if (axis==="x") {
      if (motion) start.motion = spatialHandles(motion)
      else delete start.motion
    }
  }
}

function timing(curve:Curve):Easing {
  return curve.controls ? [...curve.controls] : "linear"
}

// Reconcile scalar timeline edits with paired spatial intervals, including Auto Key.
export function reconcileMotion(previous:AnimationTrack[],tracks:AnimationTrack[]) {
  if (!axisKeys(previous,"x").some(k=>k.motion)) return tracks
  const xs = axisKeys(tracks,"x"), ys = axisKeys(tracks,"y")
  const path = motionPath(previous)
  for (const segment of path.segments) {
    if (!segment.spatial) continue
    const {a,b,curve,motion} = segment
    const x = xs.find(k=>k.time===a.time), y = ys.find(k=>k.time===a.time)
    if (!x?.motion || !y || !xs.some(k=>k.time===b.time) || !ys.some(k=>k.time===b.time)) continue
    if (JSON.stringify(y.easing)!==JSON.stringify(segment.easing) && JSON.stringify(x.easing)===JSON.stringify(segment.easing))
      x.easing = y.easing
    y.easing = x.easing
    const mid = [...xs,...ys].find(k=>a.time<k.time && k.time<b.time)
    if (!mid || segment.held) continue
    const t = (mid.time-a.time)/(b.time-a.time)
    const halves = motion.split(a.p,b.p,curve.evaluate(t)), curves = curve.split(t)
    if (!halves || !curves) continue
    const p = segment.at(t)
    const mx = ensure(tracks,"x",mid.time,p), my = ensure(tracks,"y",mid.time,p)
    x.motion = spatialHandles(halves[0])
    mx.motion = spatialHandles(halves[1])
    x.easing = y.easing = timing(curves[0])
    mx.easing = my.easing = timing(curves[1])
  }
  return tracks
}
