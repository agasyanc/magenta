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

async function renderWorkload(page,environment,errors) {
  const result={environment,scenes:[]}
  await page.evaluate(()=>{
    window.samples=[]
    document.querySelector("canvas").addEventListener("magenta:frame",e=>window.samples.push(e.detail))
  })
  for (const name of ["mixed","unique3000","unique6000"]) {
    const doc=name==="mixed" ? await mixedScene(page) : await uniqueScene(page,Number(name.slice(6)))
    await page.evaluate(()=>window.samples.length=0)
    await open(page,doc)
    const cold=await page.evaluate(count=>window.samples.find(s=>s.filtered.count===count),
      doc.objects.filter(i=>i.appearance?.some(layer=>layer.kind==="effect")).length)
    assert.ok(cold?.viewportBytes>0 && cold.cache.builds===0,name+" missing or double-cached first paint")
    const row={name,cold}
    for (const mode of ["pan","zoom"]) {
      const gesture=await page.evaluate(async mode=>{
        const canvas=document.querySelector("canvas")
        const frames=[]
        for (let i=0;i<8;i++) {
          const frame=new Promise((resolve,reject)=>{
            const timeout=setTimeout(()=>reject(Error("No wheel frame")),15000)
            function collect({detail}) {
              if (detail.input!=="wheel") return
              clearTimeout(timeout)
              canvas.removeEventListener("magenta:frame",collect)
              resolve(detail)
            }
            canvas.addEventListener("magenta:frame",collect)
          })
          canvas.dispatchEvent(new WheelEvent("wheel",{ctrlKey:mode==="zoom",deltaY:(i<4?1:-1)*(mode==="zoom"?2:6),
            clientX:640,clientY:400,cancelable:true}))
          frames.push(await frame)
        }
        const last=performance.now()
        const detail=await new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(Error("No settled frame")),20000)
          function collect({detail}) {
            if (detail.kind!=="detail") return
            clearTimeout(timeout)
            canvas.removeEventListener("magenta:frame",collect)
            resolve(detail)
          }
          canvas.addEventListener("magenta:frame",collect)
        })
        return {frames,detail,settledMs:performance.now()-last}
      },mode)
      row[mode]=gesture.frames
      row[mode+"Detail"]=gesture.detail
      row[mode+"SettledMs"]=gesture.settledMs
      assert.equal(gesture.detail.zoom,gesture.frames.at(-1).zoom)
      assert.equal(gesture.detail.kind,"detail")
      assert.ok(gesture.frames.some(f=>f.kind==="navigation"),name+" "+mode)
      for (const f of row[mode]) {
        assert.ok(f.inputMs>=f.frameMs && f.frameMs>=f.flushMs)
        if (f.kind==="navigation" && !f.tiles.built) assert.equal(f.filtered.count+f.text.count+f.image.count,0)
        assert.ok(f.cache.entries<=512 && f.cache.bytes<=32*1024*1024)
      }
    }
    row.continuous={}
    for (const mode of ["pan","zoom"]) {
      await page.evaluate(()=>window.samples.length=0)
      row.continuous[mode]=await sample(page,mode)
      await page.waitForFunction(()=>window.samples.some(f=>f.kind==="navigation") &&
        window.samples.at(-1)?.kind==="detail")
      row.continuous[mode].diagnostics=await page.evaluate(()=>{
        const frames=window.samples.slice(0,-1)
        return {previews:frames.filter(f=>f.kind==="navigation").length,
          redraws:frames.filter(f=>f.kind==="detail").length,
          stalls:frames.slice(1).filter(f=>f.intervalMs>50).map(f=>
            ({kind:f.kind,input:f.input,intervalMs:f.intervalMs,frameMs:f.frameMs,zoom:f.zoom}))}
      })
    }
    row.travel=await page.evaluate(async()=>{
      const canvas=document.querySelector("canvas")
      async function wheel(deltaX,deltaY,ctrlKey=false) {
        const ready=new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(Error("No navigation frame")),15000)
          function collect({detail}) {
            if (detail.input!=="wheel") return
            clearTimeout(timeout)
            canvas.removeEventListener("magenta:frame",collect)
            resolve(detail)
          }
          canvas.addEventListener("magenta:frame",collect)
        })
        canvas.dispatchEvent(new WheelEvent("wheel",{ctrlKey,deltaX,deltaY,clientX:640,clientY:400,cancelable:true}))
        return ready
      }
      window.samples=[]
      for (let i=0;i<32;i++) await wheel(i<16 ? 40 : -40,0)
      const pan=window.samples.slice()
      window.samples=[]
      await wheel(0,-27,true)
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error("Tile refinement stalled")),30000)
        function collect({detail}) {
          if (detail.kind!=="detail") return
          clearTimeout(timeout)
          canvas.removeEventListener("magenta:frame",collect)
          resolve()
        }
        canvas.addEventListener("magenta:frame",collect)
      })
      const summarize=frames=>frames.map(f=>({kind:f.kind,ms:f.frameMs,interval:f.intervalMs,...f.tiles}))
      return {pan:summarize(pan),zoom:summarize(window.samples)}
    })
    assert.ok(row.travel.pan.every(f=>f.kind==="navigation"))
    assert.ok(row.travel.pan.some(f=>f.built>0))
    assert.ok(row.travel.zoom.some(f=>f.kind==="refining"))
    assert.equal(row.travel.zoom.at(-1).kind,"detail")
    console.log(name,row.travel.zoom.length,"zoom frames",row.travel.pan.reduce((n,f)=>n+f.built,0),"pan tiles")
    result.scenes.push(row)
  }
  assert.deepEqual(errors,[])
  await writeFile("tmp/performance-render.json",JSON.stringify(result,(_,v)=>
    typeof v==="number" ? Math.round(v*1000)/1000 : v,2)+"\n")
}

function checkTextureRelease(result) {
  // Allow a small pool of reusable scratch textures across GPU backends.
  for (const {switches,evicted,idle} of result.rounds) {
    for (const {textures} of [...switches,evicted,...(idle ? [idle] : [])]) {
      assert.equal(textures.lost,0)
      assert.ok(textures.deleted>0 && textures.live<=result.reference.textures.live+32)
    }
  }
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
  const rounds=Number(process.env.SWITCH_ROUNDS ?? 3)
  assert.ok(Number.isInteger(rounds) && rounds>0)
  const idleMs=Number(process.env.SWITCH_IDLE_MS ?? 0)
  assert.ok(Number.isSafeInteger(idleMs) && idleMs>=0)
  if (idleMs) result.idleMs=idleMs
  const start=performance.now()
  for (let i=1;i<=rounds;i++) {
    const switches=[]
    for (let j=0;j<4;j++) {
      const name="doc"+i+"-"+j
      // Each visit has a different large decoded texture as well as the
      // shared collection of small images from the mixed scene.
      const photo=await page.evaluate(seed=>{
        const canvas=document.createElement("canvas")
        canvas.width=2048
        canvas.height=1536
        const ctx=canvas.getContext("2d")
        const gradient=ctx.createLinearGradient(0,0,2048,1536)
        gradient.addColorStop(0,"hsl("+seed*29+",75%,50%)")
        gradient.addColorStop(1,"#eebbee")
        ctx.fillStyle=gradient
        ctx.fillRect(0,0,2048,1536)
        return canvas.toDataURL("image/jpeg",.9).split(",")[1]
      },i*4+j)
      const assets=large.assets.slice()
      assets[0]={...assets[0],data:photo}
      await open(page,{...large,id:name,name,assets})
      await open(page,scene("blank"+name,0))
      switches.push(await memory())
    }
    const row={switches,evicted:await evict(i),elapsedSeconds:Math.round((performance.now()-start)/1000)}
    if (idleMs) {
      await page.waitForTimeout(idleMs)
      row.idle=await memory()
    }
    console.log(row)
    result.rounds.push(row)
  }
  console.log("Texture counts after eviction",result.rounds.map(r=>r.evicted.textures))
  checkTextureRelease(result)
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
  async function fresh(svgBuild) {
    const page=await browser.newPage({viewport,deviceScaleFactor:1})
    const loaded=new Set()
    if(svgBuild){
      // Serve both builds through the same interception path. Each trial
      // starts a new context and runs against the same temporary server.
      await page.route(/\/(application|svg_worker)[^/]*\.js(\?.*)?$/,route=>{
        const file=new URL(route.request().url()).pathname.split("/").at(-1)
        const entry=file.startsWith("application") ? "application.js" : "svg_worker.js"
        loaded.add(entry)
        return route.fulfill({contentType:"text/javascript",path:join(svgBuild,entry)})
      })
    }
    // Install before the editor's capture listeners. A listener installed
    // after startup misses synchronous commit and history work.
    if (process.env.CHECK_TARGETS==="1") await page.addInitScript(()=>{
      for (const type of ["pointerup","keydown"]) window.addEventListener(type,()=>{
        window.editStart=performance.now()
      },true)
    })
    page.setDefaultTimeout(45000)
    if (process.env.CHECK_SWITCH==="1" || process.env.CHECK_GPU==="1") await page.addInitScript(()=>{
      // Count WebGL calls without retaining native objects. Context loss
      // invalidates all outstanding names, including Skia scratch textures.
      const counters=window.textures={created:0,deleted:0,lost:0,live:0,peak:0}
      for (const api of [WebGLRenderingContext,WebGL2RenderingContext]) {
        const proto=api.prototype
        const create=proto.createTexture,dispose=proto.deleteTexture
        let live=new WeakSet()
        proto.createTexture=function() {
          const image=create.call(this)
          if (image && this.canvas.matches?.("canvas[data-wasm]")) {
            live.add(image)
            counters.created++
            counters.peak=Math.max(counters.peak,++counters.live)
          }
          return image
        }
        proto.deleteTexture=function(image) {
          if (live.delete(image)) {
            counters.deleted++
            counters.live--
          }
          dispose.call(this,image)
        }
        document.addEventListener("webglcontextlost",event=>{
          if (!event.target.matches?.("canvas[data-wasm]")) return
          live=new WeakSet()
          counters.lost+=counters.live
          counters.live=0
        },true)
      }
    })
    page.on("pageerror",error=>errors.push(error.message))
    if (process.env.CHECK_GPU==="1") page.on("console",msg=>{
      if (msg.type()==="error") console.error(msg.text().slice(0,250))
    })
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
    await page.goto(url+"?canvas"+(process.env.CHECK_SVG_IMPORT==="1" || process.env.CHECK_TARGETS==="1" || process.env.CHECK_RENDER==="1" || process.env.CHECK_RELEASE==="1" || process.env.CHECK_GPU==="1" ? "&renderStats" : ""))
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
      const textures=await page.evaluate(()=>window.textures)
      return {js:mib(heap.usedSize),buffers:mib(heap.backingStorageSize),rendererRSS:rss && mib(rss),textures}
    }
    return {page,memory,cdp,loaded}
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
  if (process.env.CHECK_SVG_IMPORT==="1") {
    const {measureSVGImport}=await import("./svg_import.mjs")
    await measureSVGImport({browser,first,fresh,environment,url})
    assert.deepEqual(errors,[])
    return
  }
  if (process.env.CHECK_EXPORT_PANEL==="1") {
    const {measurePanel}=await import("./exports.mjs")
    await measurePanel({...first,system,environment,scene,uniqueScene,open})
    assert.deepEqual(errors,[])
    return
  }
  if (process.env.CHECK_EXPORTS==="1") {
    const {measureExports}=await import("./exports.mjs")
    await measureExports({...first,system,environment,scene,uniqueScene,open})
    assert.deepEqual(errors,[])
    return
  }
  if (process.env.CHECK_CONTAINERS==="1") {
    const {compareContainers}=await import("./containers.mjs")
    return compareContainers({browser,system,environment,url,page:first.page,scene,uniqueScene})
  }
  if (process.env.CHECK_TARGETS==="1") return targetWorkload(first,environment,errors)
  if (process.env.CHECK_GPU==="1") return gpuWorkload(first,environment,errors)
  if (process.env.CHECK_RENDER==="1") return renderWorkload(first.page,environment,errors)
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
        await page.evaluate(()=>{
          window.releaseFrames=[]
          const canvas=document.querySelector("canvas")
          window.addEventListener("pointerup",()=>{
            const start=performance.now()
            const collect=({detail})=>{
              const {kind,tiles}=detail
              window.releaseFrames.push({kind,built:tiles.built,elapsed:Math.round(performance.now()-start)})
              if (kind==="detail") canvas.removeEventListener("magenta:frame",collect)
            }
            canvas.addEventListener("magenta:frame",collect)
          },{once:true,capture:true})
        })
        await page.mouse.up()
        await page.waitForFunction(i=>window.releases[i]?.flush!==undefined,i)
        await page.waitForFunction(()=>window.releaseFrames.at(-1)?.kind==="detail")
        const frames=await page.evaluate(i=>window.releases[i].frames=window.releaseFrames,i)
        assert.equal(frames[0].kind,"refining")
        assert.equal(frames[0].built,0)
        assert.ok(frames.slice(1).every(f=>f.built<=4))
        assert.ok(frames.some(f=>f.built>0))
        if (i<7) {
          await page.keyboard.press("Control+z")
          await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
        }
      }
      result[kind]=await page.evaluate(()=>window.releases.map(({handler,flush,frames})=>
        ({handler:+handler.toFixed(1),flush:+flush.toFixed(1),detail:frames.at(-1).elapsed,frames})))
      console.log(kind,result[kind].map(({handler,flush,detail})=>({handler,flush,detail})))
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
  if (process.env.CHECK_DENSE==="1") {
    const {page}=first
    const doc=scene("dense",80,"curve"),zoom=.2
    const node=doc.objects[0].paths[0].nodes[0]
    // Put the first node exactly on a CSS pixel for deterministic picking.
    node.p={x:-475,y:-270}
    await open(page,doc)
    async function zoomOut() {
      await page.evaluate(z=>document.querySelector("canvas").dispatchEvent(new WheelEvent("wheel",
        {ctrlKey:true,deltaY:-Math.log(z)*100,clientX:640,clientY:400,cancelable:true})),zoom)
      await page.locator("#reset").filter({hasText:"20%"}).waitFor()
    }
    await zoomOut()
    const origin={x:640+node.p.x*zoom,y:400+node.p.y*zoom}
    const hover=await page.evaluate(({x,y})=>{
      const canvas=document.querySelector("canvas"),times=[]
      for(let j=0;j<100;j++) {
        const event=new PointerEvent("pointermove",{pointerType:"mouse",clientX:x+j%6,clientY:y+j%5,bubbles:true})
        const start=performance.now()
        canvas.dispatchEvent(event)
        times.push(performance.now()-start)
      }
      return times.reduce((a,b)=>a+b)/times.length
    },origin)
    await page.mouse.move(origin.x,origin.y)
    await page.mouse.down()
    const drag=await sample(page,"drag",origin)
    await page.keyboard.down("Control")
    await page.mouse.move(origin.x+30,origin.y+20)
    await page.mouse.up()
    await page.keyboard.up("Control")
    const edited=await snapshot(page)
    const p=edited.objects[0].paths[0].nodes[0].p
    assert.ok(Math.abs(p.x-node.p.x-150)<.001 && Math.abs(p.y-node.p.y-100)<.001,JSON.stringify(p))
    await page.locator("canvas").first().focus()
    await page.keyboard.press("Control+z")
    await page.keyboard.press("Escape")
    const pan=await sample(page,"pan")
    await page.keyboard.press("Control+a")
    const selected=await sample(page,"pan")
    // Give one tangent a distinct screen position and exercise the real
    // mouse path with snapping enabled until the final movement.
    await page.click("#reset")
    node.right={x:0,y:-50}
    await open(page,{...doc,id:"handle",name:"handles"})
    await zoomOut()
    const grip={x:origin.x,y:origin.y-10}
    await page.mouse.move(grip.x,grip.y)
    await page.mouse.down()
    const handle=await sample(page,"drag",grip)
    await page.keyboard.down("Control")
    await page.mouse.move(grip.x+20,grip.y-10)
    await page.mouse.up()
    await page.keyboard.up("Control")
    const changed=(await snapshot(page)).objects[0].paths[0].nodes[0]
    assert.deepEqual(changed.p,node.p)
    assert.ok(Math.abs(changed.right.x-100)<.001 && Math.abs(changed.right.y+100)<.001,JSON.stringify(changed))
    const result={environment,hoverMs:hover,drag,pan,selected,handle}
    console.log(JSON.stringify(result))
    assert.deepEqual(errors,[])
    await writeFile("tmp/performance-dense.json",JSON.stringify(result,null,2))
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
    // No frame waits between inputs. Compare exact repeated additions.
    await page.locator("canvas").first().focus()
    for (let i=0;i<8;i++) await page.keyboard.down("ArrowDown")
    await page.keyboard.up("ArrowDown")
    const burst=await snapshot(page)
    for (const [i,item] of burst.objects.entries()) {
      for (const [j,node] of item.paths[0].nodes.entries()) {
        const before=shifted.objects[i].paths[0].nodes[j].p
        assert.equal(node.p.x,before.x)
        let y=before.y
        for (let k=0;k<8;k++) y+=1
        assert.equal(node.p.y,y)
      }
    }
    await page.locator("canvas").first().focus()
    for (let i=0;i<8;i++) await page.keyboard.press("Control+z")
    assert.deepEqual((await snapshot(page)).objects,shifted.objects)
    await page.locator("canvas").first().focus()
    for (let i=0;i<8;i++) await page.keyboard.press("Control+Shift+z")
    assert.deepEqual((await snapshot(page)).objects,burst.objects)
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

async function gpuWorkload({page,cdp,memory},environment,errors) {
  const result={environment,samples:[],losses:[],baseline:await memory()}
  await open(page,await uniqueScene(page,250))
  await page.evaluate(()=>{
    const canvas=document.querySelector("canvas")
    const gl=canvas.getContext("webgl2") || canvas.getContext("webgl")
    function read() {
      const data=new Uint8Array(canvas.width*canvas.height*4)
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data)
      if (!data.some(v=>v>0 && v<200)) throw Error("Empty framebuffer")
      return data
    }
    function compare(a,b,grid) {
      if (a.length!==b.length) throw Error("Frame dimensions changed")
      let sum=0,max=0,over=0,seam=0,seamSum=0,seamMax=0
      const x0=grid && Math.round(grid.panX*grid.ratio)
      const y0=grid && Math.round(grid.panY*grid.ratio)
      const near=x=>((x+2)&255)<4
      for (let i=0;i<a.length;i+=4) {
        const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
        max=Math.max(max,d)
        sum+=d
        if (grid && (near(i/4%canvas.width-x0) || near(canvas.height-1-Math.floor(i/4/canvas.width)-y0))) {
          seam++
          seamSum+=d
          seamMax=Math.max(seamMax,d)
        }
        if (d>8) over++
      }
      return {mean:sum*4/a.length,max,over8:over*4/a.length,...(seam && {seamMean:seamSum/seam,seamMax})}
    }
    function frame(action,accept=()=>true) {
      return new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error("No submitted frame: "+document.querySelector("p").textContent)),10000)
        function collect({detail}) {
          if (!accept(detail)) return
          canvas.removeEventListener("magenta:frame",collect)
          clearTimeout(timeout)
          try {resolve({detail,pixels:read()})} catch(e) {reject(e)}
        }
        canvas.addEventListener("magenta:frame",collect)
        action()
      })
    }
    const redraw=()=>window.dispatchEvent(new Event("resize"))
    const wheel=(deltaX,deltaY,ctrlKey)=>canvas.dispatchEvent(new WheelEvent("wheel",
      {deltaX,deltaY,ctrlKey,clientX:412.25,clientY:299.75,cancelable:true}))
    window.inspectGpu=async zoom=>{
      const initial=await frame(redraw)
      await frame(()=>wheel(7.25,-3.125,false))
      const cached=await frame(()=>wheel(0,-100*Math.log(zoom/initial.detail.zoom),true),
        f=>f.kind==="detail" && Math.abs(f.zoom-zoom)<1e-6)
      canvas.setAttribute("data-direct","")
      const direct=await frame(redraw)
      canvas.removeAttribute("data-direct")
      const {generation,ratio,tiles,viewportBytes,gpu}=cached.detail
      if (direct.detail.cache.bytes || direct.detail.viewportBytes) throw Error("Reference frame used the cache")
      const cold=await frame(redraw)
      return {zoom,ratio,generation,gpu,tiles:tiles.retained,viewportBytes,
        ...compare(cached.pixels,direct.pixels,tiles.retained ? cached.detail : null),
        cold:compare(cold.pixels,direct.pixels)}
    }
    window.loseGpu=async()=>{
      const ext=gl.getExtension("WEBGL_lose_context")
      if (!ext) throw Error("WEBGL_lose_context unavailable")
      const before=await frame(redraw)
      await new Promise(resolve=>{
        canvas.addEventListener("webglcontextlost",resolve,{once:true})
        ext.loseContext()
      })
      const restored=await frame(()=>setTimeout(()=>ext.restoreContext(),50))
      const {generation,gpu,viewportBytes}=restored.detail
      return {generation,gpu,viewportBytes,...compare(before.pixels,restored.pixels)}
    }
    window.gpuState=async()=> (await frame(redraw)).detail
  })
  for (const deviceScaleFactor of [1,1.5,2]) {
    const width=840
    await cdp.send("Emulation.setDeviceMetricsOverride",{width,height:600,deviceScaleFactor,mobile:false})
    await page.evaluate(()=>window.dispatchEvent(new Event("resize")))
    await page.waitForFunction(w=>document.querySelector("canvas").width===w,Math.round(width*deviceScaleFactor),{timeout:5000})
    for (const zoom of [.25,1.125,1.8]) {
      const row=await page.evaluate(z=>window.inspectGpu(z),zoom)
      console.log(row)
      assert.ok(row.gpu && row.generation===result.losses.length+1 && row.ratio===deviceScaleFactor && row.viewportBytes>0)
      assert.ok(row.mean<.25 && row.over8<.001 && row.max<64)
      assert.ok(row.cold.mean<.25 && row.cold.over8<.001)
      if (row.tiles) assert.ok(row.seamMean<.25 && row.seamMax<32)
      result.samples.push(row)
    }
    const loss=await page.evaluate(()=>window.loseGpu())
    console.log("restored",loss)
    assert.ok(loss.gpu && loss.generation===result.losses.length+2 && loss.max<=2)
    result.losses.push(loss)
  }
  await page.click("#reset")
  const doc=scene("drag-loss",500)
  await open(page,doc)
  await page.keyboard.press("Control+a")
  await page.mouse.move(420,300)
  await page.mouse.down()
  await page.mouse.move(444,314)
  result.drag=await page.evaluate(()=>window.loseGpu())
  console.log("drag recovery",result.drag)
  assert.ok(result.drag.gpu && result.drag.generation===5 && result.drag.max<=2)
  await page.mouse.up()
  const moved=await snapshot(page)
  const start=doc.objects[0].paths[0].nodes[0].p
  const finish=moved.objects[0].paths[0].nodes[0].p
  assert.ok(Math.abs(finish.x-start.x-24)<.001 && Math.abs(finish.y-start.y-14)<.001)
  await page.locator("canvas").first().focus()
  await page.keyboard.press("Control+z")
  const restored=await snapshot(page)
  assert.equal(restored.objects.length,doc.objects.length)
  for(const [i,item] of restored.objects.entries()) assert.deepEqual(item.paths,doc.objects[i].paths)
  await open(page,scene("empty",0))
  const end=await page.evaluate(()=>window.gpuState())
  result.empty={viewportBytes:end.viewportBytes,rasterBytes:end.cache.bytes,tiles:end.tiles.retained}
  result.final=await memory()
  console.log(result.empty,result.final)
  assert.deepEqual(result.empty,{viewportBytes:0,rasterBytes:0,tiles:0})
  assert.ok(result.final.textures.lost>0 && result.final.textures.deleted>0)
  assert.equal(result.samples.filter(row=>row.tiles).length,3)
  assert.deepEqual(errors,[])
  await writeFile("tmp/performance-gpu.json",JSON.stringify(result,null,2)+"\n")
}

// Compare continuous gestures and isolated edits. Time each edit from the
// native event through both the first submission and the last refinement.
async function targetWorkload({page,memory},environment,errors) {
  const result={environment,scenes:[]}
  await page.evaluate(()=>{
    document.querySelector("canvas").addEventListener("magenta:frame",({detail})=>{
      window.lastFrame=detail.kind
    })
  })
  async function measure(event,action) {
    await page.evaluate(({type,profile})=>{
      window.editTimes=profile ? {frames:[]} : {}
      function begin(e) {
        if (e.key==="Control" || e.key==="Shift") return
        window.removeEventListener(type,begin,true)
        const start=performance.now()
        const input=window.editStart
        const canvas=document.querySelector("canvas")
        function record({detail}) {
          const elapsed=Math.round(performance.now()-start)
          window.editTimes.inputFirst??=Math.round(performance.now()-input)
          if(profile) window.editTimes.frames.push({elapsed,...detail})
          window.editTimes.first??=elapsed
          if(detail.kind==="detail") {
            window.editTimes.detail=elapsed
            window.editTimes.inputDetail=Math.round(performance.now()-input)
            canvas.removeEventListener("magenta:frame",record)
          }
        }
        canvas.addEventListener("magenta:frame",record)
      }
      window.addEventListener(type,begin,true)
    },{type:event,profile:event==="pointerup" && process.env.CHECK_RESIZE_PROFILE==="1"})
    await action()
    await page.waitForFunction(()=>window.editTimes.detail!==undefined)
    return page.evaluate(()=>window.editTimes)
  }
  for(const name of process.env.CHECK_PIXELS==="1" || process.env.CHECK_RESIZE_PROFILE==="1" ? ["unique6000"] : ["plain","mixed","unique3000","unique6000"]) {
    const doc=name==="plain" ? scene(name,5000) : name==="mixed" ? await mixedScene(page) : await uniqueScene(page,Number(name.slice(6)))
    const row={name,open:await open(page,doc),active:await memory()}
    for(const mode of ["pan","zoom"]) {
      row[mode]=await sample(page,mode)
      await page.waitForFunction(()=>window.lastFrame==="detail")
      await page.click("#reset")
    }
    if(name==="unique6000") {
      const p=doc.objects[0].paths[0].nodes[0].p
      await page.keyboard.press("Control+a")
      const key=code=>measure("keydown",()=>page.keyboard.press(code))
      for(const [mode,x,y] of [["move",510,410],["resize",640+p.x,400+p.y]]) {
        await page.mouse.move(x,y)
        await page.mouse.down()
        row[mode]=await sample(page,"drag",{x,y})
        await page.mouse.move(x+30,y+20)
        row[mode].release=await measure("pointerup",()=>page.mouse.up())
        const saved=await snapshot(page)
        assert.equal(saved.objects.length,6000)
        const q=saved.objects[0].paths[0].nodes[0].p
        assert.ok(Math.abs(q.x-p.x-30)<1 && Math.abs(q.y-p.y-20)<1)
        if(mode==="resize") {
          assert.ok(saved.objects.at(-1).width<doc.objects.at(-1).width)
          if (process.env.CHECK_PIXELS==="1") {
            row.pixels=await page.evaluate(async()=>{
              const canvas=document.querySelector("canvas")
              const gl=canvas.getContext("webgl2") || canvas.getContext("webgl")
              function read() {
                return new Promise(resolve=>{
                  canvas.addEventListener("magenta:frame",()=>{
                    const bytes=new Uint8Array(canvas.width*canvas.height*4)
                    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
                    resolve(bytes)
                  },{once:true})
                  window.dispatchEvent(new Event("resize"))
                })
              }
              const cached=await read()
              canvas.setAttribute("data-direct","")
              const direct=await read()
              canvas.removeAttribute("data-direct")
              let peak=0,sum=0,over=0
              for(let i=0;i<direct.length;i+=4) {
                const d=Math.max(...[0,1,2].map(c=>Math.abs(cached[i+c]-direct[i+c])))
                peak=Math.max(peak,d)
                sum+=d
                if(d>8) over++
              }
              return {mean:sum*4/direct.length,peak,over8:over*4/direct.length}
            })
            console.log("resize pixels",row.pixels)
            assert.ok(row.pixels.mean<.25 && row.pixels.peak<64 && row.pixels.over8<.001)
          }
        }
        await page.locator("canvas").first().focus()
        await key("Control+z")
      }
      row.nudge=await key("ArrowRight")
      row.undo=await key("Control+z")
      row.redo=await key("Control+Shift+z")
      const saved=await snapshot(page)
      assert.ok(Math.abs(saved.objects[0].paths[0].nodes[0].p.x-p.x-1)<.01)
    }
    row.after=await memory()
    console.log(row)
    result.scenes.push(row)
    await writeFile("tmp/performance-targets.json",JSON.stringify(result,null,2)+"\n")
  }
  assert.deepEqual(errors,[])
}
