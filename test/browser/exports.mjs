import assert from "node:assert/strict"
import {readFile,writeFile} from "node:fs/promises"
import {execFileSync} from "node:child_process"

function probes(scene) {
  const box=scene("transparent",1)
  const shape=box.objects[0]
  shape.parentId="frame"
  shape.paths[0].nodes.forEach(({p},i)=>{
    p.x=[-20,20,20,-20][i]
    p.y=[-10,-10,10,10][i]
  })
  box.objects.unshift({type:"frame",id:"frame",name:"Transparent",width:200,height:100,
    rotation:0,center:{x:0,y:0},color:"#00000000",clip:true})
  const curve=scene("lens",1)
  curve.objects[0].paths[0].nodes=[
    {id:"a",p:{x:-100,y:0},left:{x:0,y:100},right:{x:0,y:-100}},
    {id:"b",p:{x:100,y:0},left:{x:0,y:-100},right:{x:0,y:100}}]
  const wide=scene("wide",1)
  wide.objects[0].paths[0].nodes.forEach(({p},i)=>{
    p.x=[-5000,5000,5000,-5000][i]
    p.y=[-50,-50,50,50][i]
  })
  return [box,curve,wide]
}

// Intercept only the final handoff, before browser download or OS clipboard I/O.
function capture() {
  const create=URL.createObjectURL.bind(URL)
  URL.createObjectURL=blob=>{
    if(blob.type==="image/svg+xml") window.output={blob,end:performance.now()}
    return create(blob)
  }
  document.addEventListener("click",event=>{
    if(event.target instanceof HTMLAnchorElement && event.target.download) event.preventDefault()
  },true)
  Object.defineProperty(navigator.clipboard,"write",{value:async items=>{
    const end=performance.now()
    window.output={blob:await items[0].getType("image/png"),end}
  }})
}

async function inspect(checkPixels){
  const {blob,start,end}=window.output
  let size,ink,source=blob
  if(blob.type==="image/png"){
    const image=await createImageBitmap(blob)
    size=[image.width,image.height]
    image.close()
  } else {
    const root=new DOMParser().parseFromString(await blob.text(),"image/svg+xml").documentElement
    if(root.localName!=="svg") throw Error("Invalid SVG")
    size=[root.viewBox.baseVal.width,root.viewBox.baseVal.height]
    if(checkPixels){
      root.setAttribute("width",size[0])
      root.setAttribute("height",size[1])
      source=new Blob([new XMLSerializer().serializeToString(root)],{type:blob.type})
    }
  }
  if(checkPixels){
    const image=new Image()
    const url=URL.createObjectURL(source)
    try{
      image.src=url
      await image.decode()
      const [w,h]=size
      const ctx=new OffscreenCanvas(w,h).getContext("2d")
      ctx.drawImage(image,0,0)
      const pixels=ctx.getImageData(0,0,w,h).data
      let left=w,top=h,right=0,bottom=0,alpha=0
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const a=pixels[(y*w+x)*4+3]
        if(!a)continue
        alpha+=a
        left=Math.min(x,left)
        top=Math.min(y,top)
        right=Math.max(x+1,right)
        bottom=Math.max(y+1,bottom)
      }
      ink={left,top,width:right-left,height:bottom-top,opaqueEquivalent:Math.round(alpha/255)}
    }finally{URL.revokeObjectURL(url)}
  }
  delete window.output
  return {ms:Math.round((end-start)*10)/10,bytes:blob.size,size,ink}
}

export async function measureExports({page,environment,scene,uniqueScene,open,memory,system}){
  await page.evaluate(capture)
  const report={environment,scenes:[]}
  const bloom=JSON.parse(await readFile("examples/bloom.magenta","utf8"))
  for(const doc of [bloom,...probes(scene),scene("plain6000",6000),await uniqueScene(page,6000)]){
    console.log("Opening",doc.name)
    await open(page,doc)
    await page.keyboard.press("Control+a")
    await page.waitForTimeout(500)
    const result={name:doc.name,objects:doc.objects.length}
    for(const format of ["svg","png"]){
      const before=await memory()
      const {processInfo}=await system.send("SystemInfo.getProcessInfo")
      const ids=processInfo.filter(p=>p.type==="renderer").map(p=>p.id)
      const samples=[]
      const runs=[]
      for(let i=0;i<3;i++){
        await page.click("#files")
        const action=page.getByText(format==="svg"?"Export SVG":"Copy selection as PNG",{exact:true})
        await action.waitFor()
        const timer=process.platform==="darwin" && ids.length ? setInterval(()=>{
          const rss=execFileSync("ps",["-o","rss=","-p",ids.join(",")],{encoding:"utf8"})
          samples.push(Math.round(rss.trim().split(/\s+/).reduce((a,b)=>a+Number(b),0)/102.4)/10)
        },50) : null
        try {
          await action.evaluate(button=>{window.started=performance.now();button.click()})
          await page.waitForFunction(()=>!!window.output)
          await page.evaluate(()=>window.output.start=window.started)
        } finally {clearInterval(timer)}
        runs.push(await page.evaluate(inspect,i===2 && doc.objects.length<6000))
      }
      const after=await memory()
      assert.ok(runs.every(r=>r.bytes>0 && r.size.every(n=>n>0)))
      assert.deepEqual(runs[0].size,runs[1].size)
      assert.deepEqual(runs[0].size,runs[2].size)
      if(runs[2].ink)assert.ok(runs[2].ink.opaqueEquivalent>0)
      result[format]={runs,before,after,peakSampleMiB:samples.length?Math.max(...samples):null,samples:samples.length}
      console.log(format,runs.map(r=>r.ms),runs[0].size)
    }
    report.scenes.push(result)
    await writeFile("tmp/performance-exports.json",JSON.stringify(report,null,2)+"\n")
  }
}

// Time from dispatch to decoded preview. Reopen for each pass so the
// default PNG also pays for the snapshot, dialog and initial planning.
export async function measurePanel({page,environment,scene,uniqueScene,open,memory,system}) {
  const report={environment,scenes:[]}
  const panel=page.locator("#artwork-export")
  const picker=panel.getByRole("combobox",{name:"Format"})
  for (const doc of [scene("plain6000",6000),await uniqueScene(page,6000)]) {
    const row={name:doc.name,open:await open(page,doc),runs:[]}
    await page.waitForTimeout(500)
    row.before=await memory()
    for (let pass=0;pass<3;pass++) {
      const {processInfo}=await system.send("SystemInfo.getProcessInfo")
      const ids=processInfo.filter(p=>p.type==="renderer").map(p=>p.id)
      const rss=[]
      const timer=process.platform==="darwin" && ids.length ? setInterval(()=>{
        const sample=execFileSync("ps",["-o","rss=","-p",ids.join(",")],{encoding:"utf8"})
        rss.push(Math.round(sample.trim().split(/\s+/).reduce((a,b)=>a+Number(b),0)/102.4)/10)
      },100) : null
      const run={}
      try {
        await page.click("#files")
        for (const format of ["PNG","JPEG","SVG","WebP"]) {
          const control=format==="PNG"?page.getByText("Export…",{exact:true}):picker
          run[format]=await control.evaluate((element,format)=>new Promise((resolve,reject)=>{
            const start=performance.now()
            let last=start,gap=0
            const stages=[]
            const observer=new MutationObserver(()=>{
              const stage=document.querySelector("#artwork-export .export-stage [role=status]")?.textContent
              if (stage && stages.at(-1)?.stage!==stage) stages.push({stage,ms:Math.round(performance.now()-start)})
            })
            const tick=()=>{
              const now=performance.now()
              gap=Math.max(gap,now-last)
              last=now
              const panel=document.querySelector("#artwork-export")
              if(panel?.querySelector(".primary:enabled")){
                const img=panel.querySelector("img")
                observer.disconnect()
                resolve({stages,ms:Math.round(now-start),gap:Math.round(gap),size:[img.naturalWidth,img.naturalHeight],label:panel.querySelector("figcaption").textContent})
              } else if(panel?.querySelector(".error") || now-start>60000) reject(Error(panel?.textContent || "No preview"))
              else setTimeout(tick,16)
            }
            if(format==="PNG") element.click()
            else {
              element.value=format
              element.dispatchEvent(new Event("change",{bubbles:true}))
            }
            observer.observe(document.querySelector("#artwork-export .export-stage"),{childList:true,subtree:true})
            tick()
          }),format)
          assert.equal(run[format].stages.some(s=>s.stage==="Rendering…"),format==="PNG","unexpected redraw for "+format)
          assert.deepEqual(run[format].size,run.PNG.size)
          assert.ok(run[format].size.every(n=>n>0))
        }
        await panel.evaluate(element=>{
          window.closedExports ??= []
          window.closedExports.push(new WeakRef(element))
        })
        await panel.getByRole("button",{name:"Cancel"}).click()
        await panel.waitFor({state:"detached"})
      } finally {clearInterval(timer)}
      run.peakSampleMiB=rss.length?Math.max(...rss):null
      await page.waitForTimeout(200)
      run.after=await memory()
      run.retainedDialogs=await page.evaluate(()=>window.closedExports.filter(ref=>ref.deref()).length)
      assert.equal(run.retainedDialogs,0,"closed export dialogs still reachable after GC")
      row.runs.push(run)
      console.log(doc.name,pass,JSON.stringify(run))
    }
    if (doc.name==="unique6000") {
      await page.click("#files")
      await page.getByText("Export…",{exact:true}).click()
      await page.waitForFunction(()=>document.querySelector("#artwork-export .export-stage progress")?.value>0)
      // Evaluating in the worker would wait behind the synchronous draw.
      const worker=page.workers().find(w=>w.url().startsWith("blob:"))
      assert.ok(worker)
      const stopped=worker.waitForEvent("close")
      const start=performance.now()
      row.cancel=await panel.evaluate(async panel=>{
        const progress=panel.querySelector(".export-stage progress")
        const fraction=progress.value
        const before=performance.now()
        panel.querySelector(".export-stop").click()
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        return {fraction,uiMs:Math.round(performance.now()-before)}
      })
      await stopped
      row.stopMs=Math.round(performance.now()-start)
      assert.ok(row.cancel.fraction>0 && row.cancel.fraction<1)
      await panel.getByText("Preview cancelled.").waitFor()
      assert.ok(await panel.locator(".primary").isDisabled())
      await panel.getByRole("button",{name:"Retry"}).click()
      await panel.locator(".primary:enabled").waitFor()
      row.webpAfterPNG=await picker.evaluate(element=>new Promise((resolve,reject)=>{
        const start=performance.now()
        element.value="WebP"
        element.dispatchEvent(new Event("change",{bubbles:true}))
        const tick=()=>{
          const elapsed=performance.now()-start
          if(document.querySelector("#artwork-export .primary:enabled")) resolve(Math.round(elapsed))
          else if(elapsed>30000) reject(Error("Retry failed"))
          else setTimeout(tick,16)
        }
        tick()
      }))
      // Inspect a real download separately from timed runs. A raster preview
      // must never replace the vector file or its embedded originals.
      await picker.selectOption("SVG")
      await panel.getByAltText("Scene preview").waitFor()
      const download=page.waitForEvent("download")
      await panel.getByRole("button",{name:"Download SVG"}).click()
      const file=await download
      assert.match(file.suggestedFilename(),/\.svg$/)
      const markup=await readFile(await file.path(),"utf8")
      assert.match(markup,/^<svg /)
      assert.equal(markup.match(/<image /g)?.length,1200)
      assert.equal(markup.match(/<filter /g)?.length,3600)
      assert.ok(markup.endsWith("</svg>"))
      row.svgBytes=Buffer.byteLength(markup)
    }
    report.scenes.push(row)
    await writeFile("tmp/performance-export-panel.json",JSON.stringify(report,null,2)+"\n")
  }
}
