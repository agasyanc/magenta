import { remapSampler, type AnimationTrack } from "./animation"

// Timeline owners share playback settings. Keys always use seconds in the owner's clock.
export type Timeline = Readonly<{ duration: number, fps: number, loop: boolean }>
export const defaultTimeline: Timeline = { duration: 5, fps: 30, loop: true }

export function readTimeline(value: Timeline): Timeline {
  if (!value || !Number.isFinite(value.duration) || value.duration < 0.1 || value.duration > 86400 ||
      !Number.isInteger(value.fps) || value.fps < 1 || value.fps > 240 || typeof value.loop !== "boolean")
    throw new Error("Invalid timeline settings")
  return { duration: value.duration, fps: value.fps, loop: value.loop }
}

export function snapTime(seconds: number, { duration, fps }: Timeline) {
  if (seconds >= duration) return duration
  return Math.max(0, Math.min(duration, Math.round(seconds * fps) / fps))
}

export function playbackTime(seconds: number, start: number, end: number, timing: Timeline) {
  if (seconds >= end && !timing.loop) return { time: end, done: true }
  const elapsed = localTime(seconds-start,{...timing,duration:end-start})
  return {time:start+elapsed,done:false}
}

export type FramePlayback = Readonly<{start:number,speed:number,reverse:boolean}>
export const normalPlayback:FramePlayback = {start:0,speed:1,reverse:false}
export function readPlayback(value:FramePlayback):FramePlayback {
  if (!value || !Number.isFinite(value.start) || Math.abs(value.start)>86400 ||
      !Number.isFinite(value.speed) || value.speed<.01 || value.speed>100 ||
      typeof value.reverse!=="boolean") throw new Error("Invalid frame playback")
  return {start:value.start,speed:value.speed,reverse:value.reverse}
}

export function clipTime(parent:number,timing:Timeline,playback:FramePlayback=normalPlayback) {
  const elapsed = localTime((parent-playback.start)*playback.speed,timing)
  return playback.reverse ? Math.max(0,timing.duration-elapsed) : elapsed
}

export type Clip = {id:string,timing:Timeline,playback:FramePlayback,remap?:AnimationTrack}

export function initialRemap(timing:Timeline,playback:FramePlayback,parentDuration:number):AnimationTrack {
  const {start,speed,reverse} = playback
  const length = timing.duration/speed
  // Seed the visible part of the first cycle, including a negative head start.
  const cycleStart = timing.loop && start<0 ? start+Math.floor(-start/length)*length : start
  const from = Math.max(0,cycleStart), to = Math.min(parentDuration,cycleStart+length)
  const value = (time:number)=>{
    const progress = Math.max(0,Math.min(timing.duration,(time-cycleStart)*speed))
    return reverse ? timing.duration-progress : progress
  }
  const times = to>from ? [from,to] : [0,parentDuration]
  return {path:["timeRemap"],keys:times.map(time=>({time,value:value(time)}))}
}

type SceneItem = {
  tracks?:AnimationTrack[], remapMuted?:boolean
  id:string, type:string, parentId?:string, name?:string, timeline?:Timeline, playback?:FramePlayback
}
export type TimelineView = { id:string, frozen:ReadonlyMap<string,number> }

// Frames are stored before their children. A frame's own transform belongs to
// its parent clock. Only the contents cross the local time boundary.
export function timelineScopes(items:SceneItem[], root:Timeline, active="") {
  const scopes = new Map([["",{id:"",label:"Document",timing:root,independent:true}]])
  const members = new Set<string>()
  const ownerClock = new Map<string,string>()
  const open = new Set([active])
  const enclosing = new Map<string,string>()
  for (const item of items) {
    const parent = enclosing.get(item.parentId ?? "") ?? item.parentId ?? ""
    if (item.type==="group") enclosing.set(item.id,parent)
    if (open.has(parent)) members.add(item.id)
    const outer = scopes.get(parent)!
    ownerClock.set(item.id,outer.independent ? parent : ownerClock.get(parent)!)
    if (item.type!=="frame") continue
    const label = (parent ? outer.label+" / " : "") + item.name
    scopes.set(item.id,{id:item.id,label,timing:item.timeline ?? outer.timing,independent:!!item.timeline})
    if (open.has(parent) && !item.timeline) open.add(item.id)
  }
  return {scopes,members,ownerClock}
}

export function localTime(seconds:number, timing:Timeline) {
  const {duration,fps,loop} = timing
  if (seconds<=0) return 0
  if (!loop && seconds>=duration) return duration
  // Decimal durations such as 0.1 must wrap exactly at the loop seam.
  const elapsed = loop ? seconds - Math.floor(seconds/duration+1e-10)*duration : seconds
  return Math.max(0,Math.floor(elapsed*fps+1e-8)/fps)
}

// During isolated playback keep the surrounding scene at its entry pose.
// Editing the last frame of a looping scope must not wrap its own playhead.
export function frameTimes(items:SceneItem[],time:number,view?:TimelineView,draft?:Clip,curveDraft?:SceneItem) {
  const times = new Map([["",view?.frozen.get("") ?? time]])
  const live = new Set([view?.id ?? ""])
  for (const item of items) {
    if (item.type!=="frame" && item.type!=="group") continue
    const parent = item.parentId ?? ""
    if (item.id===view?.id) {
      times.set(item.id,time)
    } else if (view && !live.has(parent)) {
      times.set(item.id,view.frozen.get(item.id) ?? 0)
    } else {
      const t = times.get(parent)!
      const clip = draft?.id===item.id ? {timeline:draft.timing,playback:draft.playback} : item
      const tracks = curveDraft?.id===item.id ? curveDraft.tracks : item.tracks
      const remap = !item.remapMuted && tracks?.find(track=>track.path[0]==="timeRemap")
      const local = !clip.timeline ? t : remap ?
        localTime(remapSampler(item.id,remap)(t),{...clip.timeline,loop:false}) :
        clipTime(t,clip.timeline,clip.playback)
      times.set(item.id,local)
      live.add(item.id)
    }
  }
  return times
}
