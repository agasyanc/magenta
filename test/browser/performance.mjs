import { snapshot } from "./team.mjs"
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
    if (kind==="width") return {id,type:"vector",pageId:"page",fill:false,width:2,
      appearance:[{id:"s",kind:"stroke",visible:true,blendMode:"normal",color:"#123456",width:2,
        cap:"round",dash:i%2 ? [6,4] : []}],
      paths:[{id:"path",closed:false,nodes:[
        {id:"a",p:{x:x-r,y},right:{x:r*.7,y:-r}},
        {id:"b",p:{x:x+r,y},left:{x:-r*.7,y:r}}],
        widths:[{id:"w1",at:.3,left:3,right:1},{id:"w2",at:.7,left:1,right:2}]}]}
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
  if (kind==="width") return {format:"magenta",version:35,id:"doc-"+name,name,objects,assets,
    pages:[{id:"page",name:"Page",timeline}]}
  return {format:"magenta",version:12,id:"doc-"+name,name,timeline,objects,assets}
}

async function uniqueScene(page,count) {
  const doc=scene("unique"+count,count)
  doc.assets=await page.evaluate(n=>{
    const canvas=document.createElement("canvas")
    canvas.width=canvas.height=128
    const ctx=canvas.getContext("2d")
    return Array.from({length:n},(_,i)=>{
      ctx.fillStyle="#"+((i*7919)%16777216).toString(16).padStart(6,"0")
      ctx.fillRect(0,0,128,128)
      ctx.fillStyle="white"
      ctx.beginPath()
      ctx.arc(32+i%64,32+i%61,12+i%20,0,Math.PI*2)
      ctx.fill()
      return {id:"asset"+i,data:canvas.toDataURL().split(",")[1]}
    })
  },count/5)
  doc.objects=doc.objects.map((v,i)=>{
    const [a,b,c]=v.paths[0].nodes.map(n=>n.p)
    const center={x:(a.x+c.x)/2,y:(a.y+c.y)/2}
    const block={id:v.id,center,width:c.x-a.x,height:c.y-a.y,rotation:0}
    const j=Math.floor(i/5)
    if (i%5===4) return {...block,type:"image",assetId:doc.assets[j].id}
    if (i%5===3) return {...block,type:"text",text:j.toString(36),size:5+j%3,
      family:"Inter",leading:120,tracking:0,bold:j%2===0,align:"Left"}
    b.x-=block.width*.45*i/count
    const color="#"+((i*2654435761)%16777216).toString(16).padStart(6,"0")
    return {...v,appearance:[
      {kind:"fill",id:"fill",visible:true,blendMode:"normal",color},
      {kind:"stroke",id:"line",visible:true,blendMode:"normal",color:"#263358",width:.5+i%9/8},
      {kind:"effect",id:"fx",visible:true,type:["shadow","inner","blur"][i%5],
        color:"#141733",x:i%5-1,y:1+j%3,blur:1+j%13/4}]}
  })
  return doc
}

// Keep paths, strokes, labels and bitmaps fixed. Enable one third of
// the filters at a time, in their original positions.
async function filterWorkload(page,environment,errors) {
  const result={environment,scenes:[]}
  const doc=await uniqueScene(page,3000)
  for (const mode of ["none","shadow","inner","blur","all"]) {
    const objects=doc.objects.map(item=>item.appearance ? {...item,
      appearance:item.appearance.filter(layer=>layer.kind!=="effect" || mode==="all" || layer.type===mode)
    } : item)
    await open(page,{...doc,name:"filters-"+mode,objects})
    const row={mode,pan:await sample(page,"pan")}
    console.log(row)
    result.scenes.push(row)
    await page.click("#reset")
  }
  assert.deepEqual(errors,[])
  await writeFile("tmp/performance-unique-filters.json",JSON.stringify(result,null,2)+"\n")
}

async function switchWorkload({page,memory},environment,errors) {
  const result={environment,baseline:await memory(),rounds:[]}
  const large=await uniqueScene(page,6000)
  async function evict(i) {
    // Replace both the undo stack and any redo entries with small edits.
    const small=scene("small"+i,1)
    await open(page,small)
    await page.keyboard.press("Control+a")
    for (let j=0;j<110;j++) await page.keyboard.press("ArrowRight")
    const saved=await snapshot(page)
    assert.equal(saved.objects.length,1)
    assert.equal(saved.objects[0].paths[0].nodes[0].p.x,small.objects[0].paths[0].nodes[0].p.x+110)
    await page.waitForTimeout(1500)
    return memory()
  }
  result.reference=await evict(0)
  for (let i=1;i<=3;i++) {
    const switches=[]
    for (let j=0;j<4;j++) {
      const name="doc"+i+"-"+j
      await open(page,{...large,id:name,name})
      await open(page,scene("blank"+name,0))
      switches.push(await memory())
    }
    const row={switches,evicted:await evict(i)}
    console.log(row)
    result.rounds.push(row)
  }
  assert.deepEqual(errors,[])
  await writeFile("tmp/performance-switch.json",JSON.stringify(result,null,2)+"\n")
}

async function uniqueWorkload({page,memory},environment,errors) {
  const result={environment,scenes:[],history:[],reopen:[]}
  const save=()=>writeFile("tmp/performance-unique.json",JSON.stringify(result,null,2)+"\n")
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const key=async code=>{
    const start=performance.now()
    await page.keyboard.press(code)
    await settle()
    return round(performance.now()-start)
  }
  const blank=async name=>{
    await open(page,scene(name,0))
    await page.waitForTimeout(1000)
    return memory()
  }
  result.baseline=await memory()
  for (const count of [3000,6000]) {
    const doc=await uniqueScene(page,count)
    const row={count,sizeMiB:mib(Buffer.byteLength(JSON.stringify(doc))),open:await open(page,doc),active:await memory()}
    result.scenes.push(row)
    console.log("loaded",row)
    for (const mode of ["pan","zoom"]) {
      row[mode]=await sample(page,mode)
      await page.click("#reset")
      await settle()
    }
    row.select=await key("Control+a")
    const p=doc.objects[0].paths[0].nodes[0].p
    for (const [mode,x,y] of [["scale",640+p.x,400+p.y],["move",510,410]]) {
      await page.evaluate(()=>window.releases.length=0)
      for (let i=0;i<3;i++) {
        await page.mouse.move(x,y)
        await page.mouse.down()
        if (!i) row[mode]=await sample(page,"drag",{x,y})
        await page.mouse.move(x+16,y+12)
        await page.mouse.move(x+30,y+20)
        await settle()
        await page.mouse.up()
        await page.waitForFunction(i=>window.releases[i]?.flush!==undefined,i)
        if (i===2) {
          const saved=await snapshot(page)
          assert.equal(saved.objects.length,count)
          assert.equal(saved.assets.length,count/5)
          const q=saved.objects[0].paths[0].nodes[0].p
          assert.ok(Math.abs(q.x-p.x-30)<1 && Math.abs(q.y-p.y-20)<1,JSON.stringify({mode,p,q}))
          const last=saved.objects.at(-1)
          if (mode==="scale") assert.ok(last.width<doc.objects.at(-1).width)
          else assert.ok(Math.abs(last.center.x-doc.objects.at(-1).center.x-30)<1)
          await page.locator("canvas").first().focus()
        }
        await key("Control+z")
      }
      row[mode].release=await page.evaluate(()=>window.releases.slice(0,3).map(({handler,flush})=>
        ({handler:+handler.toFixed(1),flush:+flush.toFixed(1)})))
    }
    row.after=await memory()
    console.log("scene",row)
    await save()
    if (count===3000) {
      row.blank=await blank("empty")
      continue
    }
    const start=performance.now()
    for (let i=0;i<15 || performance.now()-start<180000;i++) {
      const times={edit:[],undo:[],redo:[]}
      for (let j=0;j<10;j++) times.edit.push(await key(i%2 ? "ArrowLeft" : "ArrowRight"))
      for (let j=0;j<3;j++) times.undo.push(await key("Control+z"))
      for (let j=0;j<3;j++) times.redo.push(await key("Control+Shift+z"))
      const point={seconds:round((performance.now()-start)/1000),edits:(i+1)*10,...await memory()}
      console.log("history",point)
      result.history.push({...point,...times})
      await save()
    }
    const saved=await snapshot(page)
    const delta=saved.objects[0].paths[0].nodes[0].p.x-p.x
    assert.ok(Math.abs(delta-(result.history.length%2)*10)<1,"Unexpected edit delta "+delta)
    row.blank=await blank("closed")
    for (let i=0;i<3;i++) {
      await open(page,{...doc,name:"again"+i})
      result.reopen.push({active:await memory(),blank:await blank("blank"+i)})
      await save()
    }
  }
  assert.deepEqual(errors,[])
  result.complete=true
  await save()
}

async function mixedScene(page) {
  const doc=scene("mixed",2000)
  doc.assets=[(await makeImages(page))[0]]
  doc.version=13
  doc.pages=[{id:"page",name:"Page",timeline}]
  delete doc.timeline
  doc.objects=doc.objects.flatMap((v,i)=>{
    const {id}=v,pageId="page"
    const [a,,c]=v.paths[0].nodes.map(n=>n.p)
    const center={x:(a.x+c.x)/2,y:(a.y+c.y)/2}
    const block={id,pageId,center,width:c.x-a.x,height:c.y-a.y,rotation:0}
    const child={...v,id:"child"+i,pageId,parentId:id}
    switch(i%5) {
      case 0:return [{...v,pageId,appearance:[
        {kind:"fill",id:"fill",visible:true,blendMode:"normal",color:"#8148ce"},
        {kind:"stroke",id:"line",visible:true,blendMode:"normal",color:"#193052",width:1},
        {kind:"effect",id:"fx",visible:true,type:"shadow",color:"#272140",x:2,y:2,blur:2}]}]
      case 1:return [{...block,type:"image",assetId:doc.assets[0].id}]
      case 2:return [{...block,type:"text",text:"A",size:12,family:"Inter",leading:120,tracking:0,bold:false,align:"Left"}]
      case 3:return [{id,pageId,type:"group",name:"Group",rotation:0},child]
      default:return [{...block,type:"frame",name:"Card",clip:true,color:"#ffffff"},child]
    }
  })
  return doc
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
async function sample(page,mode,origin) {
  const {intervals,frames,elapsed}=await page.evaluate(async ({mode,origin})=>{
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
      if (mode==="drag") {
        const d=40*Math.sin(i++*.12)
        canvas.dispatchEvent(new PointerEvent("pointermove",{pointerId:1,pointerType:"mouse",buttons:1,
          clientX:origin.x+d,clientY:origin.y+d*.5,bubbles:true}))
      } else if (mode!=="play") {
        const zoom=mode==="zoom"
        canvas.dispatchEvent(new WheelEvent("wheel",{ctrlKey:zoom,deltaY:(i++%16<8?1:-1)*(zoom?2:6),
          clientX:640,clientY:400,cancelable:true}))
      }
    } while (performance.now()-start<2600 || (times.length<8 && performance.now()-start<15000))
    observer.disconnect()
    if (mode==="play" && clock.textContent===initial) throw Error("Playhead did not move")
    const warm=times.filter(n=>n>start+400)
    return {intervals:warm.slice(1).map((n,j)=>n-warm[j]),frames:times.length,elapsed:performance.now()-start}
  },{mode,origin})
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
    if (process.env.CHECK_RELEASE==="1" || process.env.CHECK_UNIQUE==="1") await page.addInitScript(()=>{
      window.releases=[]
      let start
      window.addEventListener("pointerup",()=>{start=performance.now()},true)
      window.addEventListener("pointerup",()=>{
        const record={handler:performance.now()-start}
        const time=start
        const observer=new MutationObserver(()=>{
          record.flush=performance.now()-time
          observer.disconnect()
        })
        observer.observe(document.querySelector("#reset"),{childList:true})
        window.releases.push(record)
      })
    })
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
  if (process.env.CHECK_SWITCH==="1") return switchWorkload(first,environment,errors)
  if (process.env.CHECK_FILTERS==="1") return filterWorkload(first.page,environment,errors)
  if (process.env.CHECK_UNIQUE==="1") return uniqueWorkload(first,environment,errors)
  if (process.env.CHECK_RELEASE==="1") {
    const {page}=first
    const result={environment}
    for (const kind of ["plain","mixed"]) {
      const doc=kind==="plain" ? scene("release",5000) : await mixedScene(page)
      await open(page,doc)
      await page.keyboard.press("Control+a")
      const p=doc.objects[0].paths[0].nodes[0].p
      await page.evaluate(()=>window.releases.length=0)
      for (let i=0;i<8;i++) {
        const resize=i%2===0
        const x=resize ? 640+p.x : 510,y=resize ? 400+p.y : 410
        await page.mouse.move(x,y)
        await page.mouse.down()
        await page.mouse.move(x+16,y+12)
        await page.mouse.move(x+30,y+20)
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
        await page.mouse.up()
        await page.waitForFunction(i=>window.releases[i]?.flush!==undefined,i)
        if (i<7) {
          await page.keyboard.press("Control+z")
          await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
        }
      }
      result[kind]=await page.evaluate(()=>window.releases.map(({handler,flush})=>
        ({handler:+handler.toFixed(1),flush:+flush.toFixed(1)})))
      console.log(kind,result[kind])
      const saved=await snapshot(page)
      assert.equal(saved.objects.length,doc.objects.length)
      const q=saved.objects[0].paths[0].nodes[0].p
      assert.ok(Math.abs(q.x-p.x-30)<1 && Math.abs(q.y-p.y-20)<1,JSON.stringify({p,q}))
    }
    assert.deepEqual(errors,[])
    await writeFile("tmp/performance-release.json",JSON.stringify(result,null,2))
    return
  }
  const mixed=process.env.CHECK_MIXED==="1"
  if (mixed || process.env.CHECK_DRAGS==="1") {
    const {page}=first
    const doc=mixed ? await mixedScene(page) : scene("drag",5000)
    await open(page,doc)
    await page.keyboard.press("Control+a")
    const p=doc.objects[0].paths[0].nodes[0].p
    const result={environment}
    for (const [name,x,y] of [["move",510,410],["scale",640+p.x,400+p.y]]) {
      await page.mouse.move(x,y)
      await page.mouse.down()
      result[name]=await sample(page,"drag",{x,y})
      await page.mouse.move(x+30,y+20)
      await page.mouse.up()
      const saved=await snapshot(page)
      const q=saved.objects[0].paths[0].nodes[0].p
      assert.ok(Math.abs(q.x-p.x-30)<1 && Math.abs(q.y-p.y-20)<1,JSON.stringify({name,p,q}))
      if (mixed) {
        const after=new Map(saved.objects.map(item=>[item.id,item]))
        assert.equal(after.size,doc.objects.length)
        for (const item of doc.objects) {
          if (item.type==="group") continue
          const next=after.get(item.id)
          const a=item.center ?? item.paths[0].nodes[0].p,b=next.center ?? next.paths[0].nodes[0].p
          if (name==="move") assert.ok(Math.abs(b.x-a.x-30)<1 && Math.abs(b.y-a.y-20)<1,item.id)
          else if (item.center) assert.ok(next.width<item.width && next.height<item.height,item.id)
          assert.equal(next.parentId,item.parentId)
        }
      }
      console.log(name,result[name])
      await page.locator("canvas").first().focus()
      await page.keyboard.press("Control+z")
    }
    assert.deepEqual(errors,[])
    await writeFile(mixed ? "tmp/performance-mixed-drags.json" : "tmp/performance-drags.json",JSON.stringify(result,null,2))
    return
  }
  if (process.env.CHECK_EDITS==="1") {
    const {page,memory,cdp}=first
    const doc=scene("editing",5000)
    await open(page,doc)
    // Keep individual corner-radius handles out of the selection grips.
    const zoom=.9
    await page.evaluate(z=>document.querySelector("canvas").dispatchEvent(new WheelEvent("wheel",
      {ctrlKey:true,deltaY:-Math.log(z)*100,clientX:640,clientY:400,cancelable:true})),zoom)
    await page.locator("#reset").filter({hasText:"90%"}).waitFor()
    const result={environment,initial:await memory()}
    const now=()=>page.evaluate(()=>performance.now())
    async function measure(action) {
      const start=await now()
      await action()
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      return round(await now()-start)
    }
    const key=code=>measure(()=>page.keyboard.press(code))
    async function drag(x,y,dx,dy) {
      await page.mouse.move(x,y)
      const down=await measure(()=>page.mouse.down())
      const moves=[]
      for(let i=1;i<=8;i++) moves.push(await measure(()=>page.mouse.move(x+dx*i/8,y+dy*i/8)))
      const up=await measure(()=>page.mouse.up())
      return {down,moves,up}
    }
    const p=doc.objects[0].paths[0].nodes[0].p
    await cdp.send("Profiler.enable")
    await cdp.send("Profiler.start")
    result.select=await key("Control+a")
    console.log("select",result.select)
    result.scale=await drag(640+p.x*zoom,400+p.y*zoom,36,27)
    console.log("scale",result.scale)
    result.move=await drag(510,410,36,18)
    console.log("move",result.move)
    const {profile}=await cdp.send("Profiler.stop")
    await cdp.send("Profiler.disable")
    await writeFile("tmp/performance-cpu-edits.json",JSON.stringify(profile))
    result.moved=await memory()
    result.nudge=[]
    for(let i=0;i<8;i++) result.nudge.push(await key("ArrowRight"))
    result.active=await memory()
    console.log("nudge",result.nudge,result.active)
    result.undo=[]
    for(let i=0;i<8;i++) result.undo.push(await key("Control+z"))
    result.undone=await memory()
    result.redo=[]
    for(let i=0;i<8;i++) result.redo.push(await key("Control+Shift+z"))
    result.redone=await memory()
    const saved=await snapshot(page)
    assert.equal(saved.objects.length,5000)
    const q=saved.objects[0].paths[0].nodes[0].p
    console.log("delta",q.x-p.x,q.y-p.y)
    assert.ok(Math.abs(q.x-p.x-88)<1 && Math.abs(q.y-p.y-50)<1)
    result.marquee=await drag(155,130,1045,580)
    await key("ArrowRight")
    const shifted=await snapshot(page)
    assert.equal(shifted.objects.length,5000)
    for (const [i,item] of shifted.objects.entries()) {
      for (const [j,node] of item.paths[0].nodes.entries()) {
        const before=saved.objects[i].paths[0].nodes[j].p
        assert.equal(node.p.x,before.x+1)
        assert.equal(node.p.y,before.y)
      }
    }
    assert.deepEqual(errors,[])
    await writeFile("tmp/performance-edits.json",JSON.stringify(result,null,2))
    console.log(JSON.stringify(result))
    return
  }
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
    ["animated",500,"motion"],["curves",20,"curve"],["dense",80,"curve"],["widths",1000,"width"]]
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
    if (["medium","large","curves","dense","widths"].includes(name)) {
      if (["medium","large","dense","widths"].includes(name)) {
        await cdp.send("Profiler.enable")
        await cdp.send("Profiler.start")
        await sample(page,"pan")
        const {profile}=await cdp.send("Profiler.stop")
        await cdp.send("Profiler.disable")
        await writeFile(name==="medium" ? "tmp/performance-cpu.json" : "tmp/performance-cpu-"+name+".json",JSON.stringify(profile))
      }
      await page.click("#reset")
      await page.click('[data-tool="hand"]')
      row.hand=await sample(page,"pan")
    }
    if (kind==="image" || name==="large" || kind==="curve" || kind==="width") {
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
