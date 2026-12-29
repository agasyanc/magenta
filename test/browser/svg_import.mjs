import assert from "node:assert/strict"
import {writeFile} from "node:fs/promises"
import {build} from "esbuild"
import {snapshot} from "./team.mjs"

const counts=[1000,10000]
function grid(count,curves=false){
  const paths=Array.from({length:count},(_,i)=>
    `<path d="M${10*(i%100)} ${6*Math.floor(i/100)}${curves?"c2 2 6 2 8 0":"h8"}v4h-8Z"/>`)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="600"><g fill="#2a2633">${paths.join("")}</g></svg>`
}

async function probe(browser,url){
  const bundle=await build({entryPoints:["test/browser/svg_import_probe.js"],
    external:["fs","path"],bundle:true,format:"esm",write:false})
  const page=await browser.newPage()
  try {
    await page.route(/\/application[^/]*\.js(\?.*)?$/,route=>
      route.fulfill({contentType:"text/javascript",body:bundle.outputFiles[0].text}))
    await page.goto(url+"?canvas")
    const {rows,timings,sheet}=await page.evaluate(grids=>window.auditSVG(grids),counts.map(count=>grid(count)))
    await writeFile("tmp/svg-import.png",Buffer.from(sheet.split(",")[1],"base64"))
    for(const name of ["control","nested","viewport","padding","reuse","hidden","compound","magentaPaint","inherited","overlap","css","stroke","gradient","ellipseGradient","diagonal","userSpace","unitClip","unionClip","nestedClip","image","photo","magentaMixed"])
      assert.equal(rows.find(r=>r.name===name).changedPct,0,name)
    assert.ok(rows.find(r=>r.name==="clip").changedPct<2)
    assert.ok(rows.find(r=>r.name==="rounded").changedPct<2)
    assert.ok(rows.find(r=>r.name==="text").types.includes("text"))
    assert.ok(rows.find(r=>r.name==="mixed").types.includes("image"))
    for(const name of ["stroke","gradient","ellipseGradient","diagonal","userSpace","css","overlap"])
      assert.equal(rows.find(r=>r.name===name).svgChangedPct,0,name+" SVG export")
    for (const [i,{runs}] of timings.entries()) for(const run of runs){
      assert.equal(run.objects,counts[i])
      assert.equal(run.shapes,counts[i])
    }
    return {rows,timings}
  }finally{await page.context().close()}
}

// Listen before input and only count the frame submitted for this import.
function observe(element,{markup,trace}){
  function begin(){
    const label=document.querySelector("#reset")
    delete label.dataset.importResult
    if(trace){delete label.dataset.fence;performance.mark("svg-input")}
    const start=performance.now()
    let last=start,gap=0
    function tick(){
      const now=performance.now()
      gap=Math.max(gap,now-last)
      last=now
    }
    const timer=setInterval(tick,16)
    const canvas=document.querySelector("canvas")
    let phases,previewMs,frames=0
    function submitted({detail}){
      if(detail.svg){
        phases={...detail.svg}
        for(const key in phases) phases[key]=Math.round(phases[key]*10)/10
        phases.previewFrameMs=Math.round(detail.frameMs*10)/10
        phases.previewFlushMs=Math.round(detail.flushMs*10)/10
        phases.maxBatches=0
        phases.copies=detail.copies
        phases.runs=detail.runs
        phases.frameMs=phases.flushMs=phases.longestFrameMs=0
      }
      if(!phases) return
      const elapsed=Math.round(performance.now()-start)
      previewMs??=elapsed
      frames++
      phases.maxBatches=Math.max(phases.maxBatches,detail.importBatches)
      phases.frameMs+=detail.frameMs
      phases.flushMs+=detail.flushMs
      phases.longestFrameMs=Math.max(phases.longestFrameMs,detail.frameMs)
      if(detail.kind==="refining") return
      if(trace){
        performance.mark("svg-submitted")
        const gl=canvas.getContext("webgl2")
        if(gl){
          const sent=performance.now()
          const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
          gl.flush()
          function poll(){
            const status=gl.clientWaitSync(fence,0,0)
            if(status===gl.TIMEOUT_EXPIRED && performance.now()-sent<5000) return setTimeout(poll,0)
            gl.deleteSync(fence)
            label.dataset.fence=String(status===gl.WAIT_FAILED || status===gl.TIMEOUT_EXPIRED ? -1 : performance.now()-sent)
          }
          setTimeout(poll,0)
        }else label.dataset.fence="-1"
      }
      canvas.removeEventListener("magenta:frame",submitted)
      for(const key of ["frameMs","flushMs","longestFrameMs"]) phases[key]=Math.round(phases[key]*10)/10
      setTimeout(()=>{
        tick()
        clearInterval(timer)
        label.dataset.importResult=JSON.stringify({firstMs:elapsed,previewMs,frames,gapMs:Math.round(gap),phases})
      },32)
    }
    canvas.addEventListener("magenta:frame",submitted)
  }
  if(!markup) return element.addEventListener("change",begin,{capture:true,once:true})
  const data=new DataTransfer()
  data.setData("image/svg+xml",markup)
  begin()
  element.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}))
}

async function run({page,memory,cdp},mode,count,name="Grid.svg",curves=false,fixture){
  const markup=fixture?.markup ?? grid(count,curves)
  const editor=page.locator("canvas").first()
  await editor.focus()
  const before=await memory()
  const previous=page.workers()[0]
  const trace=process.env.SVG_TRACE==="1"
  const stop=trace && await (await import("./svg_trace.mjs")).svgTrace(cdp)
  if(mode==="open"){
    const chooser=page.waitForEvent("filechooser")
    await page.click("#files")
    await page.getByText("Open local file…",{exact:true}).click()
    const file=await chooser
    await file.element().evaluate(observe,{trace})
    await file.setFiles({name,mimeType:"image/svg+xml",buffer:Buffer.from(markup)})
  }else{
    await editor.evaluate(observe,{markup,trace})
  }
  const times=JSON.parse(await page.locator("#reset[data-import-result]").getAttribute("data-import-result"))
  if(stop){
    times.trace=await stop()
    times.trace.fenceMs=Number(await page.locator("#reset[data-fence]").getAttribute("data-fence"))
  }
  if(times.phases.replayed){
    assert.equal(mode,"paste")
    assert.equal(times.phases.replayed,count+(fixture?.kind==="clips"?100:0))
    assert.equal(times.phases.xmlChunks,0)
    assert.equal(times.phases.batches,0)
  }else assert.ok(times.phases.xmlChunks>0 && times.phases.xmlMs>=0)
  assert.ok(times.phases.encodeMs>=0)
  assert.equal(times.phases.copies,fixture ? 0 : count)
  if(fixture) assert.equal(times.phases.runs,0)
  else assert.ok(times.phases.runs>0 && times.phases.runs<count/4)
  assert.ok(times.phases.slices>=Math.ceil(count/1024))
  const worker=page.workers()[0]
  assert.ok(worker,"SVG geometry worker required for this measurement")
  const {startupMs,wasm,moduleReused,gradientPlans}=await worker.evaluate(()=>({
    startupMs:Math.round(performance.getEntriesByName("svg-ready")[0].startTime),
    gradientPlans:performance.getEntriesByName("svg-gradient").length,
    moduleReused:performance.getEntriesByName("svg-module-reused").length,
    wasm:performance.getEntriesByName("svg-wasm").length
  }))
  assert.equal(wasm,Number(curves))
  assert.equal(moduleReused,Number(curves))
  if(fixture){
    assert.equal(gradientPlans,Number(fixture.kind!=="geometry"))
    if(!times.phases.replayed) assert.ok(times.phases.prefetched>0 && times.phases.overlapped>0)
    assert.equal(times.phases.preloaded,count+(fixture.kind==="clips"?100:0))
    assert.ok(times.frames>1 && times.previewMs<times.firstMs,"Expected partial and complete frames")
  }
  const active=await memory()
  const saved=await snapshot(page)
  const structure=fixture?.verify(saved,mode)
  if(!fixture){
    const vectors=saved.objects.filter(o=>o.type==="vector")
    const group=saved.objects.find(o=>o.type==="group")
    assert.equal(vectors.length,count)
    if(curves) assert.equal(vectors[0].paths[0].nodes[0].right.x,2)
    assert.equal(saved.objects.length,count+(mode==="open"?2:1))
    assert.ok(vectors.every(o=>o.parentId===group.id && o.paths[0].nodes.length===4))
  }
  if(mode==="paste"){
    await editor.focus()
    await page.keyboard.press("Control+z")
    assert.equal((await snapshot(page)).objects.length,0)
  }
  return {mode,count,structure,...times,worker:{reused:worker===previous,startupMs,wasm,moduleReused,gradientPlans},before,active,afterUndo:mode==="paste"?await memory():undefined}
}

export async function measureSVGImport({browser,first,fresh,environment,url}){
  if(process.env.CHECK_SVG_COMPLEX==="1"){
    await first.page.context().close()
    const {measureComplex,compareBuilds}=await import("./svg_complex.mjs")
    if(process.env.SVG_BASELINE_BUILD) return compareBuilds({fresh,environment,run,baseline:process.env.SVG_BASELINE_BUILD})
    return measureComplex({fresh,environment,run})
  }
  const {page}=first
  const drop=await page.locator("canvas").first().evaluate(canvas=>{
    const data=new DataTransfer()
    data.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg"><rect width="32" height="16"/></svg>'],
      "Drop.svg",{type:"image/svg+xml"}))
    const event=new DragEvent("drop",{dataTransfer:data,clientX:440,clientY:240,bubbles:true,cancelable:true})
    canvas.dispatchEvent(event)
    return {prevented:event.defaultPrevented}
  })
  await page.waitForTimeout(500)
  drop.objects=(await snapshot(page)).objects.length
  const clipboard={}
  for(const kind of ["path","xml","file","oversize"]){
    const canvas=page.locator("canvas").first()
    await canvas.focus()
    const prevented=await canvas.evaluate((el,kind)=>{
      const data=new DataTransfer()
      const d="M0 0H32V16H0Z"
      const svg='<svg xmlns="http://www.w3.org/2000/svg"><path d="'+d+'"/></svg>'
      if(kind==="file") data.items.add(new File([svg],"Clipboard.svg",{type:"image/svg+xml"}))
      else if(kind==="oversize") data.setData("image/svg+xml",svg.replace("</svg>"," ".repeat(2000000)+"</svg>"))
      else data.setData("text/plain",kind==="xml"?svg:d)
      const event=new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true})
      el.dispatchEvent(event)
      return event.defaultPrevented
    },kind)
    const objects=(await snapshot(page)).objects.length
    clipboard[kind]={prevented,added:objects-drop.objects}
    if(objects>drop.objects) {
      await canvas.focus()
      await page.keyboard.press("Control+z")
      assert.equal((await snapshot(page)).objects.length,drop.objects)
    }
  }
  assert.equal(drop.objects,1)
  assert.equal(clipboard.file.added,1)
  assert.equal(clipboard.oversize.added,0)
  assert.equal(clipboard.path.added,1)
  assert.equal(clipboard.xml.added,1)
  await page.context().close()
  const report={environment,drop,clipboard,trials:[],repeated:[]}
  const save=()=>writeFile("tmp/performance-svg-import.json",JSON.stringify(report,null,2)+"\n")
  await save()
  for(let pass=0;pass<3;pass++) for(const count of counts) for(const mode of ["open","paste"]){
    const context=await fresh()
    try{
      const trial=await run(context,mode,count)
      console.log(mode,count,trial.firstMs,trial.gapMs)
      report.trials.push(trial)
      await save()
    }finally{await context.page.context().close()}
  }
  if(process.env.CHECK_SVG_PROFILE==="1") return
  // Opening a document is undoable. Force eviction by crossing the 100-entry
  // cap with small edits, keeping the renderer and all caches alive.
  const opens=await fresh()
  report.opens=[]
  try{
    for(let i=1;i<=20;i++){
      const trial=await run(opens,"open",10000,"Grid-"+i+".svg")
      report.opens.push(trial)
      console.log("Repeated open",i,trial.firstMs,trial.active.js,trial.active.rendererRSS)
      await save()
    }
    const {page,memory}=opens
    const chooser=page.waitForEvent("filechooser")
    await page.click("#files")
    await page.getByText("Open local file…",{exact:true}).click()
    await (await chooser).setFiles({name:"Small.svg",mimeType:"image/svg+xml",
      buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="20" height="10"/></svg>')})
    await page.getByText("Opened locally · Small.svg",{exact:true}).waitFor()
    report.small=await memory()
    const canvas=page.locator("canvas").first()
    await canvas.focus()
    await page.keyboard.press("Control+a")
    for(let i=0;i<105;i++) await page.keyboard.press("ArrowRight")
    await page.waitForSelector('#file-state:has-text("Draft saved")')
    const small=await snapshot(page)
    assert.equal(small.objects.length,1)
    assert.equal(small.objects[0].paths[0].nodes[0].p.x,95)
    report.evicted=await memory()
    // Sample the same document again without input. Keep the extra pause
    // separate from the import timings and the immediate eviction sample.
    if(process.env.SVG_IDLE_MS){
      report.idleMs=Number(process.env.SVG_IDLE_MS)
      assert.ok(Number.isSafeInteger(report.idleMs) && report.idleMs>0)
      await page.waitForTimeout(report.idleMs)
      report.idle=await memory()
    }
    await save()
  }finally{await opens.page.context().close()}
  const sameTab=await fresh()
  try{
    for(let i=0;i<10;i++){
      const trial=await run(sameTab,"paste",10000)
      report.repeated.push(trial)
      console.log("Repeated paste",i+1,trial.afterUndo.js)
      await save()
    }
  }finally{await sameTab.page.context().close()}
  report.curves=[]
  report.largeCurves=[]
  for(const count of counts) for(let pass=0;pass<3;pass++){
    const context=await fresh()
    try{
      const cold=await run(context,"open",count,"Curves.svg",true)
      const warm=await run(context,"open",count,"Repeat.svg",true)
      assert.ok(warm.worker.reused)
      const series=count===1000 ? report.curves : report.largeCurves
      series.push({cold,warm})
      await save()
    }finally{await context.page.context().close()}
  }
  Object.assign(report,await probe(browser,url))
  await save()
}
