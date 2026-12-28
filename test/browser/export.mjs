import {exportWorker,holdJPEG} from "./export_worker.mjs"
import "./export_pixels.mjs"
import { unzipSync } from "fflate"
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { chromium } from "playwright-core"
import { rectangle, snapshot, until } from "./team.mjs"

test("offline artwork export previews, quality, backgrounds and exact downloads",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1180,height:800},deviceScaleFactor:2})
  const errors=[]
  page.on("pageerror",error=>errors.push(error.message))
  page.setDefaultTimeout(10000)
  await page.goto("http://127.0.0.1:"+process.env.CHECK_PORT+"/?canvas")
  await page.waitForSelector("#file-state.palka-button")
  async function menu(label) {
    await page.click("#files")
    await page.getByText(label,{exact:true}).click()
  }
  const dialog=page.locator("#artwork-export")
  const button=name=>dialog.getByRole("button",{name,exact:true})
  const field=name=>dialog.getByLabel(name,{exact:true})
  const ready=()=>dialog.locator(".primary:enabled").waitFor()
  const open=()=>menu("Export…")
  const edit=async(label,text)=>{
    const input=field(label)
    await input.fill(text)
    await input.press("Enter")
  }
  await open()
  await dialog.getByText(/nothing to export/i).waitFor()
  await button("Cancel").click()
  const doc={format:"magenta",version:12,id:"export",name:"Proof",assets:[],objects:[
    {type:"frame",id:"frame",name:"Card",width:200,height:100,rotation:0,clip:false,color:"#00000000",center:{x:0,y:0}},
    {type:"vector",id:"art",parentId:"frame",fill:true,paths:[{closed:true,nodes:[[-20,-10],[20,-10],[20,10],[-20,10]].map(([x,y])=>({p:{x,y}}))}]}
  ]}
  const chooser=page.waitForEvent("filechooser")
  await menu("Open local file…")
  await (await chooser).setFiles({name:"Proof.magenta",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(doc))})
  await page.getByText("Opened locally · Proof.magenta",{exact:true}).waitFor()
  await page.context().setOffline(true)
  const before=await snapshot(page)
  await page.keyboard.press("Control+a")
  await open()
  await ready()
  const area=dialog.getByRole("combobox",{name:"Export area"})
  assert.equal(await area.locator("option:checked").textContent(),"Frame · Card")
  await area.selectOption({label:"Selection"})
  await ready()
  await area.selectOption({label:"Current page"})
  await ready()
  await area.selectOption({label:"Frame · Card"})
  await button("2×").click()
  await ready()
  async function sample(){
    return dialog.locator("img").evaluate(img=>{
      const w=img.naturalWidth,h=img.naturalHeight
      const ctx=new OffscreenCanvas(w,h).getContext("2d")
      ctx.drawImage(img,0,0)
      return [w,h,...ctx.getImageData(0,0,1,1).data,ctx.getImageData(w/2,h/2,1,1).data[3]]
    })
  }
  assert.deepEqual(await sample(),[400,200,0,0,0,0,255])
  await dialog.screenshot({path:"tmp/export-transparent.png"})
  await edit("Width","9000")
  await dialog.getByText(/Choose a smaller size/).waitFor()
  assert.equal(await button("Download PNG").isDisabled(),true)
  await edit("Height","150")
  await ready()
  assert.equal(await field("Width").inputValue(),"300")
  await edit("Scale","2.5")
  await ready()
  assert.equal(await field("Height").inputValue(),"250")
  await dialog.getByRole("combobox",{name:"Background"}).selectOption("color")
  await edit("Background color hex value","#54a9fc")
  await ready()
  assert.deepEqual(await sample(),[500,250,84,169,252,255,255])
  await edit("Background color opacity, %","50")
  await ready()
  assert.ok(Math.abs((await sample())[5]-128)<=1)
  await edit("File name","My/Card.png")
  await dialog.screenshot({path:"tmp/export-panel.png"})
  await page.setViewportSize({width:375,height:720})
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth))
  await dialog.screenshot({path:"tmp/export-mobile.png"})
  async function previewBytes(){
    return Buffer.from(await dialog.locator("img").evaluate(async img=>Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer()))))
  }
  async function save(format,name){
    const bytes=await previewBytes()
    const download=page.waitForEvent("download")
    await button("Download "+format).click()
    const file=await download
    assert.equal(file.suggestedFilename(),name)
    assert.deepEqual(await readFile(await file.path()),bytes)
    await dialog.waitFor({state:"detached"})
    return bytes
  }
  await save("PNG","My_Card.png")
  const format=dialog.getByRole("combobox",{name:"Format"})
  const quality=dialog.getByRole("slider",{name:"Quality"})
  for(const kind of ["JPEG","WebP","SVG"]){
    await open()
    await ready()
    assert.equal(await dialog.locator(".palka-range").isVisible(),false)
    assert.equal(await dialog.locator(".palka-color:visible").count(),0)
    await format.selectOption(kind)
    await button("2×").click()
    await ready()
    assert.deepEqual((await sample()).slice(0,2),[400,200])
    assert.equal((await sample())[5],kind==="JPEG"?255:0)
    if(kind==="JPEG")assert.deepEqual((await sample()).slice(2,5),[255,255,255])
    if(kind==="SVG"){
      assert.equal(await dialog.locator(".palka-range").isVisible(),false)
      await edit("Width","10000")
      await ready()
      assert.equal(await field("Height").inputValue(),"5000")
      assert.equal((await previewBytes()).readUInt32BE(0),0x89504e47)
      assert.ok(await dialog.getByAltText("Scene preview").isVisible())
      await button("View SVG").click()
      await dialog.getByAltText("SVG preview").waitFor()
      assert.match((await previewBytes()).toString(),/width="10000" height="5000"/)
      await button("2×").click()
      await ready()
    }else{
      const original=await previewBytes()
      await quality.press("Home")
      await ready()
      assert.equal(await quality.inputValue(),"1")
      assert.ok(!original.equals(await previewBytes()))
      await quality.press("End")
      await ready()
      assert.equal(await quality.inputValue(),"100")
    }
    await dialog.getByRole("combobox",{name:"Background"}).selectOption("color")
    await edit(kind==="JPEG"?"JPEG background color hex value":"Background color hex value","#54a9fc")
    if(kind!=="JPEG")await edit("Background color opacity, %","50")
    await ready()
    assert.equal(await dialog.locator(".palka-color:visible").count(),1)
    assert.equal(await field("Background color opacity, %").isVisible(),kind!=="JPEG")
    const pixel=await sample()
    assert.ok(Math.abs(pixel[5]-(kind==="JPEG"?255:128))<=1)
    assert.ok([84,169,252].every((v,i)=>Math.abs(pixel[2+i]-v)<=4))
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth))
    if(kind==="WebP"){
      assert.ok(await dialog.evaluate(el=>el.scrollHeight<=el.clientHeight))
      await dialog.screenshot({path:"tmp/export-webp-mobile.png"})
      await page.setViewportSize({width:1180,height:800})
      await dialog.screenshot({path:"tmp/export-webp.png"})
    }
    const ext=kind==="JPEG"?"jpg":kind.toLowerCase()
    const bytes=await save(kind,"Card."+ext)
    if(kind==="JPEG")assert.equal(bytes.readUInt16BE(0),0xffd8)
    if(kind==="WebP")assert.equal(bytes.toString("ascii",8,12),"WEBP")
    if(kind==="SVG"){
      assert.match(bytes.toString(),/width="400" height="200".*viewBox="0 0 200 100"/)
      assert.match(bytes.toString(),/<path /)
      assert.doesNotMatch(bytes.toString(),/<image /)
    }
  }
  await open()
  await ready()
  const worker=await holdJPEG(page)
  const terminated=worker.waitForEvent("close")
  await format.selectOption("JPEG")
  await until(()=>worker.evaluate(()=>!!self.finishJPEG),"encoding JPEG")
  await button("Stop preview").click()
  await terminated
  await dialog.getByText("Preview cancelled.").waitFor()
  assert.ok(await button("Download JPEG").isDisabled())
  await button("Retry").click()
  await ready()
  const restarted=await exportWorker(page)
  assert.notEqual(worker,restarted)
  await format.selectOption("SVG")
  await ready()
  assert.match((await previewBytes()).toString(),/^<svg /)
  await restarted.evaluate(()=>{
    const encode=OffscreenCanvas.prototype.convertToBlob
    OffscreenCanvas.prototype.convertToBlob=function(options){
      return encode.call(this,options.type==="image/webp"?{type:"image/png"}:options)
    }
  })
  await format.selectOption("WebP")
  await dialog.getByText(/Could not encode WebP/).waitFor()
  assert.equal(await button("Download WebP").isDisabled(),true)
  await format.selectOption("PNG")
  await ready()
  await page.keyboard.press("Escape")
  await dialog.waitFor({state:"detached"})
  assert.deepEqual(await snapshot(page),before)
  await rectangle(page,250,300)
  const edited=await snapshot(page)
  assert.equal(edited.objects.length,before.objects.length+1)
  await page.keyboard.press("Control+z")
  assert.deepEqual(await snapshot(page),before)
  await open()
  await ready()
  await edit("File name","Presentation")
  await save("PNG","Presentation.png")
  await page.keyboard.press("Control+Shift+z")
  assert.deepEqual(await snapshot(page),edited)
  const source=page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  const local=await source
  assert.equal(local.suggestedFilename(),"Proof.magenta")
  assert.deepEqual(JSON.parse(await readFile(await local.path(),"utf8")),edited)
  assert.deepEqual(errors,[])
})

test("offline frame ZIP, cancellation, limits, retry and unique names",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1180,height:800}})
  page.setDefaultTimeout(15000)
  const errors=[],downloads=[]
  page.on("pageerror",error=>errors.push(error.message))
  page.on("download",file=>downloads.push(file))
  await page.goto("http://127.0.0.1:"+process.env.CHECK_PORT+"/?canvas")
  await page.waitForSelector("#file-state.palka-button")
  async function menu(label) {
    await page.click("#files")
    await page.getByText(label,{exact:true}).click()
  }
  const names=["Card","card","card (2)","Тест/А"]
  const objects=Array.from({length:100},(_,i)=>({type:"frame",id:"frame"+i,name:names[i] || "Frame "+i,
    width:i===0?3000:100+i,height:64,rotation:0,clip:true,color:"#ee3388",center:{x:3500+i*250,y:0}}))
  const doc={format:"magenta",version:12,id:"batch",name:"Proof",assets:[],objects}
  const chooser=page.waitForEvent("filechooser")
  await menu("Open local file…")
  await (await chooser).setFiles({name:"Proof.magenta",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(doc))})
  await page.getByText("Opened locally · Proof.magenta",{exact:true}).waitFor()
  await page.context().setOffline(true)
  await menu("Export…")
  const dialog=page.locator("#artwork-export")
  const area=dialog.getByRole("combobox",{name:"Export area"})
  const box=name=>dialog.getByRole("checkbox",{name,exact:true})
  const button=name=>dialog.getByRole("button",{name,exact:true})
  const start=()=>button("Download ZIP").click()
  await area.selectOption("batch")
  await box("All frames").uncheck()
  assert.ok(await button("Download ZIP").isDisabled())
  await box("All frames").check()
  await box("3×").check()
  await start()
  await dialog.getByText(/Card@3x.png.*too large/i).waitFor()
  await box("3×").uncheck()
  await box("2×").check()
  await dialog.getByText("200 files in ZIP").waitFor()
  await dialog.screenshot({path:"tmp/export-batch.png"})
  await start()
  await page.waitForFunction(()=>document.querySelector("#artwork-export .export-batch progress")?.value>1)
  await button("Stop export").click()
  await dialog.getByText("Export cancelled.").waitFor()
  assert.equal(downloads.length,0)
  await page.evaluate(()=>{
    const start=performance.now(),heap=performance.memory.usedJSHeapSize
    let peak=heap,gap=0,last=start
    const timer=setInterval(()=>{
      const now=performance.now()
      gap=Math.max(gap,now-last)
      last=now
      peak=Math.max(peak,performance.memory.usedJSHeapSize)
    },16)
    window.batchStats=()=>{
      clearInterval(timer)
      return {elapsedMs:Math.round(performance.now()-start),maxTimerIntervalMs:Math.round(gap),
        initialHeapMiB:Math.round(heap/1048576),peakHeapMiB:Math.round(peak/1048576)}
    }
  })
  const download=page.waitForEvent("download")
  await start()
  const file=await download
  t.diagnostic(JSON.stringify(await page.evaluate(()=>window.batchStats())))
  await until(()=>page.workers().length===0,"ZIP worker shutdown")
  assert.equal(file.suggestedFilename(),"Proof.zip")
  const files=unzipSync(await readFile(await file.path()))
  assert.equal(Object.keys(files).length,200)
  const bases=["Card","card (2)","card (2) (2)","Тест_А"]
  for (const [i,frame] of objects.entries()) for (const scale of [1,2]) {
    const name=(bases[i] || frame.name)+"@"+scale+"x.png"
    assert.ok(files[name],name)
    const png=Buffer.from(files[name])
    assert.equal(png.readUInt32BE(0),0x89504e47)
    assert.equal(png.readUInt32BE(16),frame.width*scale)
    assert.equal(png.readUInt32BE(20),frame.height*scale)
  }
  assert.equal(downloads.length,1)
  for (const [format,ext] of [["JPEG","jpg"],["SVG","svg"],["WebP","webp"]]) {
    await menu("Export…")
    await area.selectOption("batch")
    await box("All frames").uncheck()
    await box("Frame 9").check()
    await box("1×").uncheck()
    assert.ok(await button("Download ZIP").isDisabled())
    await box("0.5×").check()
    await dialog.getByRole("combobox",{name:"Format"}).selectOption(format)
    await area.selectOption({label:"Frame · Frame 9"})
    await dialog.locator(".primary:enabled").waitFor()
    assert.ok(await button("Download "+format).isVisible())
    await area.selectOption("batch")
    if (format==="JPEG") {
      // Fail after one entry has reached the stream. Retry with only Frame 9.
      await box("Frame 10").check()
      const encoder=await exportWorker(page)
      await encoder.evaluate(()=>{
        const encode=OffscreenCanvas.prototype.convertToBlob
        let calls=0
        OffscreenCanvas.prototype.convertToBlob=function(options){
          if (++calls!==2) return encode.call(this,options)
          OffscreenCanvas.prototype.convertToBlob=encode
          return Promise.reject(Error("Test encoder failure"))
        }
      })
      await start()
      await dialog.getByText(/@0\.5x\.jpg.*Test encoder failure/).waitFor()
      assert.equal(downloads.length,1)
      await box("Frame 10").uncheck()
    }
    const next=page.waitForEvent("download")
    await start()
    const archive=unzipSync(await readFile(await (await next).path()))
    const name="Frame 9@0.5x."+ext
    assert.deepEqual(Object.keys(archive),[name])
    const data=Buffer.from(archive[name])
    if (format==="SVG") assert.match(data.toString(),/<svg /)
    if (format==="JPEG") assert.equal(data.readUInt16BE(0),0xffd8)
    if (format==="WebP") assert.equal(data.toString("ascii",8,12),"WEBP")
    await until(()=>page.workers().length===0,"ZIP worker shutdown")
  }
  assert.equal(downloads.length,4)
  assert.deepEqual(errors,[])
})
