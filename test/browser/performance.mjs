import { test } from "node:test"
import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import { execFileSync } from "node:child_process"
import { cpus,totalmem,platform,arch } from "node:os"
import { chromium } from "playwright-core"

const url="http://127.0.0.1:"+Number(process.env.CHECK_PORT)
const viewport={width:1280,height:800}
const round=n=>Math.round(n*10)/10
const mib=n=>round(n/1048576)
const array=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const timeline={duration:5,fps:30,loop:true}
function scene(name,count,kind="rect",assets=[]) {
  const columns=Math.max(1,Math.ceil(Math.sqrt(count*1.6)))
  const step=Math.min(1100/columns,630/Math.ceil(count/columns))
  const objects=array(count,i=>{
    const id="obj"+i
    const x=(i%columns+.5)*step-550,y=(Math.floor(i/columns)+.5)*step-315
    const r=step*.36
    if (kind==="image") return {id,type:"image",assetId:assets[i%assets.length].id,
      center:{x,y},width:r*2,height:r*2,rotation:0}
    const nodes=kind==="curve" ? array(500,j=>{
      const a=j*Math.PI/250, radius=r*(1+.18*Math.cos(23*a))
      const p={x:x+radius*Math.cos(a),y:y+radius*Math.sin(a)}
      const dx=-.005*r*Math.sin(a),dy=.005*r*Math.cos(a)
      return {id:"n"+j,p,left:{x:-dx,y:-dy},right:{x:dx,y:dy}}
    }) : [[-r,-r],[r,-r],[r,r],[-r,r]].map(([dx,dy],j)=>({id:"n"+j,p:{x:x+dx,y:y+dy}}))
    const tracks=kind==="motion" ? ["x","rotation"].map((key,k)=>({
      path:["transform",key],keys:[{time:0,value:0},{time:2.5,value:k?Math.PI:r},{time:5,value:0}]
    })) : undefined
    return {type:"vector",id,fill:true,paths:[{id:"path",closed:true,nodes}],tracks}
  })
  return {format:"magenta",version:12,id:"doc-"+name,name,timeline,objects,assets}
}

async function makeImages(page) {
  return page.evaluate(()=>Array.from({length:24},(_,i)=>{
    const canvas=document.createElement("canvas")
    canvas.width=canvas.height=1024
    const ctx=canvas.getContext("2d")
    const gradient=ctx.createLinearGradient(0,0,1024,1024)
    gradient.addColorStop(0,"hsl("+i*15+" 90% 50%)")
    gradient.addColorStop(1,"#112244")
    ctx.fillStyle=gradient
    ctx.fillRect(0,0,1024,1024)
    return {id:"bitmap"+i,data:canvas.toDataURL("image/png").split(",")[1]}
  }))
}

async function open(page,doc) {
  const filename=doc.name+".magenta"
  const path=join(process.env.CHECK_PROFILE,"..",filename)
  await writeFile(path,JSON.stringify(doc))
  const chooser=page.waitForEvent("filechooser")
  await page.click("#files")
  await page.getByText("Open local file…",{exact:true}).click()
  const file=await chooser
  await file.element().evaluate((input,name)=>{
    const label=document.querySelector("#reset")
    delete label.dataset.openMs
    input.addEventListener("change",()=>{
      const start=performance.now()
      const observer=new MutationObserver(()=>{
        if (!document.querySelector("#notifications").textContent.includes(name)) return
        observer.disconnect()
        label.dataset.openMs=String(performance.now()-start)
      })
      observer.observe(label,{childList:true})
    },{capture:true,once:true})
  },filename)
  await file.setFiles(path)
  const ms=Number(await page.locator("#reset[data-open-ms]").getAttribute("data-open-ms"))
  assert.ok(ms>0)
  return round(ms)
}

// The zoom label is written once after each CanvasKit surface flush.
// Measure submission cadence, not display scanout or GPU completion.
async function sample(page,mode) {
  const {intervals,frames,elapsed}=await page.evaluate(async mode=>{
    const canvas=document.querySelector("canvas")
    const label=document.querySelector("#reset")
    const times=[]
    const observer=new MutationObserver(()=>times.push(performance.now()))
    observer.observe(label,{childList:true})
    const start=performance.now()
    const clock=document.querySelector("#timeline time")
    const initial=clock.textContent
    let i=0
    do {
      await new Promise(requestAnimationFrame)
      if (mode!=="play") {
        const zoom=mode==="zoom"
        canvas.dispatchEvent(new WheelEvent("wheel",{ctrlKey:zoom,deltaY:(i++%16<8?1:-1)*(zoom?2:6),
          clientX:640,clientY:400,cancelable:true}))
      }
    } while (performance.now()-start<2600 || (times.length<8 && performance.now()-start<15000))
    observer.disconnect()
    if (mode==="play" && clock.textContent===initial) throw Error("Playhead did not move")
    const warm=times.filter(n=>n>start+400)
    return {intervals:warm.slice(1).map((n,j)=>n-warm[j]),frames:times.length,elapsed:performance.now()-start}
  },mode)
  assert.ok(frames>0,mode+" produced no frames")
  // With very slow frames use the entire window, including warmup.
  if (intervals.length<3) return {fps:round(1000*frames/elapsed),p95:null,frames,elapsed:round(elapsed)}
  const mean=intervals.reduce((a,b)=>a+b)/intervals.length
  intervals.sort((a,b)=>a-b)
  return {fps:round(1000/mean),p95:round(intervals[Math.ceil(intervals.length*.95)-1]),frames:intervals.length+1}
}

test("editor performance",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const system=await browser.newBrowserCDPSession()
  const errors=[]
  const results=[]
  async function fresh() {
    const page=await browser.newPage({viewport,deviceScaleFactor:1})
    page.setDefaultTimeout(45000)
    page.on("pageerror",error=>errors.push(error.message))
    await page.goto(url+"?canvas")
    await page.waitForSelector("#file-state.palka-button")
    await page.waitForFunction(()=>document.querySelector("#reset").textContent.includes("%"))
    const cdp=await page.context().newCDPSession(page)
    async function memory() {
      await cdp.send("HeapProfiler.collectGarbage")
      const heap=await cdp.send("Runtime.getHeapUsage")
      const {processInfo}=await system.send("SystemInfo.getProcessInfo")
      const pids=processInfo.filter(p=>p.type==="renderer").map(p=>p.id)
      const rss=platform()==="darwin" && pids.length ? execFileSync("ps",["-o","rss=","-p",pids.join(",")],{encoding:"utf8"})
        .trim().split(/\s+/).reduce((a,b)=>a+Number(b),0)*1024 : undefined
      return {js:mib(heap.usedSize),buffers:mib(heap.backingStorageSize),rendererRSS:rss && mib(rss)}
    }
    return {page,memory,cdp}
  }
  const first=await fresh()
  const renderer=await first.page.evaluate(()=>{
    const canvas=document.querySelector("canvas")
    const gl=canvas.getContext("webgl2") || canvas.getContext("webgl")
    const info=gl.getExtension("WEBGL_debug_renderer_info")
    return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  })
  const environment={chrome:browser.version(),renderer,viewport,os:platform()+" "+arch(),cpu:cpus()[0].model,ramMiB:mib(totalmem())}
  console.log(environment)
  const assets=await makeImages(first.page)
  await first.page.close()
  if(process.env.CHECK_IMAGE_OPENS==="1"){
    const doc=scene("images",240,"image",assets)
    const opens=[]
    for(let i=0;i<5;i++){
      const {page,memory}=await fresh()
      await memory()
      opens.push(await open(page,doc))
      await page.context().close()
    }
    assert.deepEqual(errors,[])
    const median=[...opens].sort((a,b)=>a-b)[2]
    console.log("Image opens (ms)",opens,"median",median)
    await writeFile("tmp/performance-images.json",JSON.stringify({environment,opens,median},null,2))
    return
  }
  const scenarios=[["empty",0],["small",100],["medium",1000],["large",5000],["images",240,"image"],
    ["animated",500,"motion"],["curves",20,"curve"],["dense",80,"curve"]]
  for (const [name,n,kind] of scenarios) {
    const {page,memory,cdp}=await fresh()
    const doc=scene(name,n,kind,kind==="image"?assets:[])
    const row={name,baseline:await memory(),open:await open(page,doc)}
    console.log(name,"open ms",row.open)
    row.pan=await sample(page,"pan")
    console.log(name,"pan",row.pan)
    row.zoom=await sample(page,"zoom")
    console.log(name,"zoom",row.zoom)
    if (kind==="motion") {
      await page.click("#animate")
      await page.click("#tl-play")
      await page.waitForSelector("#timeline.playing")
      row.play=await sample(page,"play")
      await page.click("#tl-play")
      await page.click("#tl-close")
    }
    row.active=await memory()
    if (["medium","large","curves","dense"].includes(name)) {
      if (name==="medium") {
        await cdp.send("Profiler.enable")
        await cdp.send("Profiler.start")
        await sample(page,"pan")
        const {profile}=await cdp.send("Profiler.stop")
        await cdp.send("Profiler.disable")
        await writeFile("tmp/performance-cpu.json",JSON.stringify(profile))
      }
      await page.click("#reset")
      await page.click('[data-tool="hand"]')
      row.hand=await sample(page,"pan")
    }
    if (kind==="image" || name==="large" || kind==="curve") {
      await open(page,scene("blank",0))
      row.afterBlank=await memory()
      if (kind==="image") {
        row.repeat=[]
        for (let i=1;i<=3;i++) {
          await open(page,{...doc,name:"copy"+i})
          await open(page,scene("blank"+i,0))
          row.repeat.push(await memory())
        }
      }
    }
    console.log(JSON.stringify(row))
    results.push(row)
    await page.close()
    await writeFile("tmp/performance.json",JSON.stringify({environment,results},null,2))
    assert.deepEqual(errors,[])
  }
})
