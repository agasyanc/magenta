import { test } from "node:test"
import assert from "node:assert/strict"
import { crc32 } from "node:zlib"
import { createHash } from "node:crypto"
import { resolve } from "node:path"
import { readFile,writeFile } from "node:fs/promises"
import { chromium } from "playwright-core"
import { unzipSync,strFromU8,strToU8,zipSync } from "fflate"
import { join,snapshot,rectangle,until } from "./team.mjs"

const fixture="test/fixtures/files/package-v1.magentapack"
const origin="http://127.0.0.1:"+process.env.CHECK_PORT
async function menu(page,label){
  await page.click("#files")
  await page.getByText(label,{exact:true}).click()
}
async function download(page,action){
  const next=page.waitForEvent("download")
  await action()
  const file=await next
  assert.match(file.suggestedFilename(),/\.magentapack$/)
  const bytes=await readFile(await file.path())
  const entries=unzipSync(bytes)
  return {bytes,entries,doc:JSON.parse(strFromU8(entries["document.json"]))}
}
async function drop(page,bytes,name,target="canvas"){
  await page.locator(target).first().evaluate((element,{data,name})=>{
    const transfer=new DataTransfer()
    transfer.items.add(new File([Uint8Array.from(data)],name))
    element.dispatchEvent(new DragEvent("drop",{dataTransfer:transfer,bubbles:true,cancelable:true}))
  },{data:[...bytes],name})
}

async function cancelOnProgress(page,stage){
  await page.evaluate(stage=>{
    window.cancelledStage=""
    const observer=new MutationObserver(()=>{
      const modal=document.querySelector("#package-operation[open]")
      if(!modal?.querySelector("progress[value]") || !modal.textContent.includes(stage)) return
      observer.disconnect()
      window.cancelledStage=stage
      modal.querySelector(".palka-dialog-footer button").click()
    })
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["value"]})
  },stage)
}

test("package menu, offline drops, worker reuse, cancellation and server destination",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  const page=await browser.newPage()
  page.setDefaultTimeout(15000)
  page.on("pageerror",error=>errors.push(error.message))
  page.on("console",msg=>{if(msg.type()==="error") console.error(msg.text().slice(0,200))})
  const workers=[],downloads=[]
  page.on("worker",worker=>workers.push(worker))
  page.on("download",file=>downloads.push(file))
  await page.goto(origin+"/?canvas")
  await page.waitForSelector("#file-state.palka-button")
  async function picker(){
    const next=page.waitForEvent("filechooser")
    await menu(page,"Open local file…")
    const chooser=await next
    assert.match(await chooser.element().getAttribute("accept"),/\.magentapack/)
    await chooser.setFiles(fixture)
    await page.getByText("Opened locally · package-v1.magentapack",{exact:true}).first().waitFor()
  }
  await rectangle(page,300,300)
  const initial=await snapshot(page)
  assert.equal((await download(page,()=>menu(page,"Export .magentapack copy"))).doc.objects.length,initial.objects.length)
  assert.equal(await page.getAttribute("#file-state","data-state"),"dirty")
  const json=page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  assert.match((await json).suggestedFilename(),/\.magenta$/)
  await menu(page,"Save as .magentapack")
  await until(()=>downloads.length===4,"save as package")
  await download(page,()=>page.keyboard.press("Meta+s"))
  await picker()
  const opened=await snapshot(page)
  assert.equal(opened.pages.length,2)
  assert.equal(opened.assets.length,2)
  const copy=await download(page,()=>menu(page,"Save .magentapack"))
  assert.equal(copy.doc.name,opened.name)
  assert.deepEqual(Object.keys(copy.entries).sort(),["assets/0","document.json","manifest.json","thumbnail.png"])
  await checkPreview(page,copy)
  assert.equal(workers.length,1)
  await page.context().setOffline(true)
  await rectangle(page,400,320)
  const edited=await download(page,()=>page.keyboard.press("Control+s"))
  assert.equal(edited.doc.objects.length,opened.objects.length+1)
  assert.notDeepEqual(edited.entries["thumbnail.png"],copy.entries["thumbnail.png"])
  await drop(page,copy.bytes,"dropped.MAGENTAPACK")
  await page.getByText("Opened locally · dropped.MAGENTAPACK",{exact:true}).waitFor()
  assert.deepEqual(await snapshot(page),opened)
  await drop(page,Uint8Array.of(1,2),"broken.magentapack")
  await page.getByText("Invalid Magenta ZIP container.",{exact:true}).waitFor()
  assert.deepEqual(await snapshot(page),opened)
  // Corrupt the image after its header, preserving valid ZIP checksums.
  const damaged=unzipSync(copy.bytes)
  damaged["assets/0"]=damaged["assets/0"].slice(0,33)
  await drop(page,zipSync(damaged,{level:0}),"bad-image.magentapack")
  await page.locator("#package-operation").waitFor({state:"detached"})
  assert.deepEqual(await snapshot(page),opened)
  await cancelOnProgress(page,"Reading")
  await drop(page,edited.bytes,"cancel.magentapack")
  await page.waitForFunction(()=>window.cancelledStage==="Reading")
  assert.deepEqual(await snapshot(page),opened)
  await page.keyboard.press("Control+z")
  assert.equal((await snapshot(page)).objects.length,edited.doc.objects.length)
  await page.keyboard.press("Control+Shift+z")
  assert.deepEqual(await snapshot(page),opened)
  await rectangle(page,300,330)
  await page.locator("#file-state").filter({hasText:"Draft saved"}).waitFor()
  const before=downloads.length
  await cancelOnProgress(page,"Rendering preview")
  await menu(page,"Save .magentapack")
  await page.waitForFunction(()=>window.cancelledStage==="Rendering preview")
  assert.equal(downloads.length,before)
  assert.equal(await page.getAttribute("#file-state","data-state"),"dirty")
  await cancelOnProgress(page,"Packing")
  await menu(page,"Save .magentapack")
  await page.waitForFunction(()=>window.cancelledStage==="Packing")
  assert.equal(downloads.length,before)
  assert.equal(await page.getAttribute("#file-state","data-state"),"dirty")
  await download(page,()=>page.keyboard.press("Control+s"))
  assert.equal(downloads.length,before+1)
  await page.context().setOffline(false)
  await rectangle(page,320,450)
  await page.locator("#file-state").filter({hasText:"Draft saved"}).waitFor()
  const draft=await snapshot(page)
  await page.reload()
  await page.locator("#recovery[open]").getByText("Restore",{exact:true}).first().click()
  await page.locator("#file-state").filter({hasText:"Draft saved"}).waitFor()
  const restored=await download(page,()=>page.keyboard.press("Control+s"))
  assert.deepEqual(restored.doc.objects,draft.objects)
  const team=await join(browser,"alex",errors)
  const exported=await download(team.page,()=>menu(team.page,"Export .magentapack copy"))
  assert.equal(exported.doc.name,"Review")
  await checkPreview(team.page,exported,false)
  await rectangle(team.page,300,300)
  await until(async()=>(await team.server()).objects.length===1,"server destination kept after package export")
  await menu(team.page,"Server files…")
  await drop(team.page,copy.bytes,"library.magentapack","#server-files")
  await team.page.getByText("Opened locally · library.magentapack",{exact:true}).waitFor()
  assert.deepEqual(await snapshot(team.page),opened)
  await team.page.keyboard.press("Control+z")
  await team.page.click("#files")
  await team.page.getByText("Save to server",{exact:true}).waitFor()
})

async function checkPreview(page,{entries},visible=true){
  const png=entries["thumbnail.png"]
  assert.ok(png?.length && png.length<=1048576)
  const info=await page.evaluate(async data=>{
    const bitmap=await createImageBitmap(await (await fetch("data:image/png;base64,"+data)).blob())
    const {width,height}=bitmap
    const ctx=new OffscreenCanvas(width,height).getContext("2d")
    ctx.drawImage(bitmap,0,0)
    bitmap.close()
    const pixels=ctx.getImageData(0,0,width,height).data
    return [width,height,pixels[3],pixels.some((v,i)=>i%4===3 && v>0)]
  },Buffer.from(png).toString("base64"))
  assert.deepEqual(info,[480,300,0,visible])
}

const digest=data=>createHash("sha256").update(data).digest("hex")
const json=data=>strToU8(JSON.stringify(data))
async function largePackage(count,png){
  const resources=Array.from({length:count},(_,i)=>({id:"image"+i,path:"assets/0"}))
  const objects=Array.from({length:1024},(_,i)=>({type:"image",id:"photo"+i,assetId:resources[i%count].id,
    center:{x:100*(i%32),y:90*Math.floor(i/32)},width:96,height:80,rotation:0}))
  const doc={format:"magenta",version:12,id:"large"+count,name:"Large "+count,objects,assets:[]}
  const manifest={format:"magenta-package",version:1,resources}
  const bytes=zipSync({"manifest.json":json(manifest),"document.json":json(doc),"assets/0":[png,{level:0}]},{level:1})
  function verify(result){
    assert.equal(result.doc.id,doc.id)
    assert.deepEqual(result.doc.objects.filter(o=>o.type==="image"),objects)
    assert.deepEqual(JSON.parse(strFromU8(result.entries["manifest.json"])),manifest)
    assert.equal(digest(result.entries["assets/0"]),digest(png))
    assert.deepEqual(result.doc.assets,[])
  }
  return {bytes,verify}
}

test("large package → team → second editor → offline package and expanded server limit",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  const {page}=await join(browser,"alex",errors)
  page.setDefaultTimeout(60000)
  const png=await readFile(process.env.CHECK_IMAGE)
  assert.equal(png.length,10*1024*1024)
  async function open(target,bytes,name){
    const path=resolve(process.env.CHECK_PROFILE,"..",name)
    await writeFile(path,bytes)
    const next=target.waitForEvent("filechooser")
    await menu(target,"Open local file…")
    await (await next).setFiles(path)
    await target.getByText("Opened locally · "+name,{exact:true}).first().waitFor()
  }
  async function create(name){
    await menu(page,"Server files…")
    await page.fill("#server-files form input",name)
    await page.click("#server-files form button")
  }
  const posts=[]
  page.on("request",r=>{if(r.method()==="POST" && r.url().endsWith("/server_files")) posts.push(r.url())})
  const large=await largePackage(2,png)
  await open(page,large.bytes,"large.magentapack")
  await create("Large team")
  await page.locator("#file-state").filter({hasText:"Server saved"}).waitFor()
  assert.equal(posts.length,1)
  const {page:second}=await join(browser,"mira",errors)
  second.setDefaultTimeout(60000)
  await menu(second,"Server files…")
  await second.getByRole("button",{name:"Open Large team",exact:true}).click()
  await second.getByText("Live editing · Large team",{exact:true}).waitFor()
  const patch=second.waitForResponse(r=>r.request().method()==="PATCH" && r.url().startsWith(posts[0]+"/"))
  await rectangle(second,300,300)
  assert.ok((await patch).ok())
  const exported=await download(second,()=>menu(second,"Export .magentapack copy"))
  large.verify(exported)
  assert.equal(exported.doc.name,"Large team")
  assert.equal(exported.doc.objects.length,1025)
  await checkPreview(second,exported)
  await second.context().setOffline(true)
  await open(second,exported.bytes,"back.magentapack")
  const local=await download(second,()=>second.keyboard.press("Control+s"))
  large.verify(local)
  assert.deepEqual(local.doc,exported.doc)
  await second.close()
  const oversized=await largePackage(3,png)
  await open(page,oversized.bytes,"oversized.magentapack")
  await rectangle(page,300,300)
  await create("Over limit")
  await page.getByText(/32 MiB server limit/).waitFor()
  assert.equal(posts.length,1)
  assert.equal(await page.getAttribute("#file-state","data-state"),"dirty")
  await page.keyboard.press("Escape")
  const saved=await download(page,()=>page.keyboard.press("Control+s"))
  oversized.verify(saved)
  assert.equal(saved.doc.objects.length,1025)
  t.diagnostic("Package bytes in / out / over limit: "+[large.bytes.length,local.bytes.length,saved.bytes.length].join(" / "))
})

async function drafts(page){
  return page.evaluate(async()=>{
    const result=request=>new Promise((resolve,reject)=>{
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error)
    })
    const db=await result(indexedDB.open("magenta-recovery"))
    try {
      const tx=db.transaction(["drafts","documents"])
      return await Promise.all(["drafts","documents"].map(key=>result(tx.objectStore(key).getAll())))
    } finally { db.close() }
  })
}

test("failed package operations preserve edits, history, offline draft and save destination",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  const page=await browser.newPage()
  page.setDefaultTimeout(12000)
  page.on("pageerror",error=>errors.push(error.message))
  const downloads=[]
  page.on("download",file=>downloads.push(file))
  await page.goto(origin+"/?canvas")
  await page.waitForSelector("#file-state.palka-button")
  const input=await readFile(fixture)
  await drop(page,input,"original.magentapack")
  await page.getByText("Opened locally · original.magentapack",{exact:true}).waitFor()
  await page.context().setOffline(true)
  await rectangle(page,300,300)
  const previous=await snapshot(page)
  await rectangle(page,435,435)
  const edited=await snapshot(page)
  assert.equal(edited.objects.length,previous.objects.length+1)
  const durable=()=>page.locator("#file-state").filter({hasText:"Draft saved"}).waitFor()
  await durable()
  const [meta,docs]=await drafts(page)
  assert.equal(meta.length,1)
  assert.equal(meta[0].portable,true)
  assert.deepEqual({...JSON.parse(docs[0].content),assets:docs[0].assets},edited)

  function repack(mutate){
    const files=unzipSync(input)
    mutate(files)
    return zipSync(files,{level:0})
  }
  async function unchanged(label,attempt,message){
    const state=await drafts(page)
    const count=downloads.length
    await attempt()
    if(message) await page.getByText(message,{exact:true}).first().waitFor()
    await page.locator("#package-operation").waitFor({state:"detached"})
    assert.equal(downloads.length,count,label)
    assert.equal(await page.getAttribute("#file-state","data-state"),"dirty",label)
    assert.deepEqual(await drafts(page),state,label)
    assert.deepEqual(await snapshot(page),edited,label)
    await page.keyboard.press("Control+z")
    assert.deepEqual(await snapshot(page),previous,label)
    await page.keyboard.press("Control+Shift+z")
    assert.deepEqual(await snapshot(page),edited,label)
    await durable()
  }
  const badCRC=Buffer.from(input)
  badCRC[badCRC.indexOf(Buffer.from([137,80,78,71]))+12]^=1
  const failures=[
    ["truncated",input.subarray(0,-10),"Invalid Magenta ZIP container."],
    ["checksum",badCRC,"Package checksum mismatch."],
    ["missing",repack(f=>delete f["assets/0"]),"Unexpected or missing package entry."],
    ["thumbnail",repack(f=>f["thumbnail.png"]=f["thumbnail.png"].slice(0,33)),"Incomplete PNG thumbnail."],
    ["preview-decode",repack(f=>{
      // Preserve the ZIP and PNG checksums but break the IDAT zlib stream.
      const bytes=Buffer.from(f["thumbnail.png"])
      const type=bytes.indexOf("IDAT")
      const end=type+4+bytes.readUInt32BE(type-4)
      bytes[type+4]=0
      bytes.writeUInt32BE(crc32(bytes.subarray(type,end)),end)
      f["thumbnail.png"]=bytes
    }),"Cannot decode PNG thumbnail."],
    ["dimension",repack(f=>f["assets/0"][16]=1),"Invalid or oversized image dimensions."],
    ["decode",repack(f=>{
      // Fail after the first original has already been staged.
      const manifest=JSON.parse(strFromU8(f["manifest.json"]))
      manifest.resources[1].path="assets/1"
      f["manifest.json"]=json(manifest)
      f["assets/1"]=f["assets/0"].slice(0,33)
    }),"Cannot decode image"],
    ["inactive",repack(f=>{
      const doc=JSON.parse(strFromU8(f["document.json"]))
      doc.objects[1].assetId="missing"
      f["document.json"]=json(doc)
    }),"Invalid or unsupported Magenta document."],
    ["version",repack(f=>{
      const manifest=JSON.parse(strFromU8(f["manifest.json"]))
      f["manifest.json"]=json({...manifest,version:2})
    }),"Unsupported Magenta package version."]
  ]
  for(const [name,bytes,message] of failures)
    await unchanged(name,()=>drop(page,bytes,name+".magentapack"),message)
  await unchanged("archive size",()=>page.evaluate(()=>{
    const chunk=new Blob([new Uint8Array(1024*1024)])
    const file=new File([...Array(128).fill(chunk),"!"],"large.magentapack")
    const transfer=new DataTransfer()
    transfer.items.add(file)
    document.querySelector("canvas").dispatchEvent(new DragEvent("drop",{dataTransfer:transfer,bubbles:true,cancelable:true}))
  }),"Package exceeds 128 MiB.")
  for(const stage of ["Reading","Decoding images","Rendering preview","Packing"]){
    await unchanged(stage,async()=>{
      await cancelOnProgress(page,stage)
      if(stage==="Reading" || stage==="Decoding images") await drop(page,input,"cancel.magentapack")
      else await menu(page,"Save .magentapack")
      await page.waitForFunction(stage=>window.cancelledStage===stage,stage)
    })
  }
  await unchanged("worker failure",async()=>{
    await page.evaluate(()=>{
      const post=Worker.prototype.postMessage
      Worker.prototype.postMessage=function(message,...args){
        if(!message.open) return post.call(this,message,...args)
        Worker.prototype.postMessage=post
        this.terminate()
        this.dispatchEvent(new ErrorEvent("error",{message:"Package worker stopped"}))
      }
    })
    await drop(page,input,"interrupted.magentapack")
  },"Package worker stopped")
  await unchanged("download failure",async()=>{
    await page.evaluate(()=>{
      const click=HTMLAnchorElement.prototype.click
      HTMLAnchorElement.prototype.click=function(){
        HTMLAnchorElement.prototype.click=click
        throw Error("Download unavailable")
      }
    })
    await menu(page,"Save .magentapack")
  },"Download unavailable")
  const retry=await download(page,()=>page.keyboard.press("Control+s"))
  assert.deepEqual(retry.doc,{...edited,assets:[]})
  assert.deepEqual(retry.entries["assets/0"],unzipSync(input)["assets/0"])
  await page.context().setOffline(false)
  const {page:team,server}=await join(browser,"mira",errors)
  const original=await server()
  await drop(team,badCRC,"corrupt.magentapack")
  await team.getByText("Package checksum mismatch.",{exact:true}).waitFor()
  await rectangle(team,320,350)
  await until(async()=>(await server()).objects.length===original.objects.length+1,"original team destination")
})
