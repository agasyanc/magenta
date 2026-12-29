import {once} from "node:events"
import assert from "node:assert/strict"

// Capture only the import window. Heap snapshots, explicit GC, the
// download and Undo are outside both user timing marks.
export async function svgTrace(cdp){
  const events=[]
  const collect=({value})=>events.push(...value)
  cdp.on("Tracing.dataCollected",collect)
  await cdp.send("Tracing.start",{categories:"blink.user_timing,devtools.timeline,v8,gpu,disabled-by-default-gpu.service"})
  return async()=>{
    const done=once(cdp,"Tracing.tracingComplete")
    await cdp.send("Tracing.end")
    await done
    cdp.off("Tracing.dataCollected",collect)
    const begin=events.find(e=>e.name==="svg-input")
    const end=events.find(e=>e.name==="svg-submitted")
    assert.ok(begin && end && end.ts>begin.ts)
    const window=events.filter(e=>e.ph==="X" && e.dur>0 && e.ts<end.ts && e.ts+e.dur>begin.ts)
    // Merge nested trace spans instead of counting child work twice.
    function summary(spans){
      let last=begin.ts,total=0,max=0,start=0,count=0
      for(const e of spans.sort((a,b)=>a.ts-b.ts)){
        const l=Math.max(begin.ts,e.ts),r=Math.min(end.ts,e.ts+e.dur)
        if(r<=last) continue
        if(!count || l>last){count++;start=l}
        total+=r-Math.max(last,l)
        max=Math.max(max,r-start)
        last=r
      }
      return {count,totalMs:total/1000,maxMs:max/1000}
    }
    const main=window.filter(e=>e.pid===begin.pid && e.tid===begin.tid)
    const gc=main.filter(e=>/^(MinorGC|MajorGC|V8\.GC.*Collector)$/.test(e.name))
    // GPU service times are host work. They are distinct from the
    // renderer flush and the asynchronous completion fence.
    const gpu=window.filter(e=>e.name==="GpuChannel::ExecuteDeferredRequest")
    return {gc:summary(gc),major:summary(main.filter(e=>e.name==="MajorGC")),gpu:summary(gpu),
      gpuWait:summary(window.filter(e=>e.name==="SyncToken::Wait"))}
  }
}
