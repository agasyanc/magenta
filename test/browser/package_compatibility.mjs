import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile,writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { chromium } from "playwright-core"
import { unzipSync,strFromU8 } from "fflate"
import { snapshot } from "./team.mjs"

const point=(x,y)=>({x,y})
const tween=(path,start,end)=>({path,keys:[{time:0,value:start,easing:[.42,0,.58,1]},{time:2,value:end}]})
const layer={kind:"fill",visible:true,blendMode:"normal"}
const style={family:"Inter",size:30,bold:true,leading:120,tracking:0,color:"#392048"}
const label=(id,x,y,text)=>({type:"text",id,center:point(x,y),width:180,height:36,rotation:0,align:"Left",text,...style})
const master=id=>({type:"group",id,name:id,rotation:0,component:true})
const instance=(id,instanceOf,x,y,width,height)=>({type:"group",id,name:id,rotation:0,instanceOf,center:point(x,y),width,height})
function box(id,x,y,width,height,color){
  return {id,type:"vector",fill:true,paths:[{id:id+"path",closed:true,
    nodes:[point(x,y),point(x+width,y),point(x+width,y+height),point(x,y+height)].map((p,i)=>({id:id+i,p}))}],
    appearance:[{...layer,id:"ink",color}]}
}

async function scene(page){
  const nested=JSON.parse(await readFile("docs/nested-timelines.magenta","utf8"))
  const [stage,card]=nested.objects
  stage.tracks.push({path:["timeRemap"],keys:[{time:0,value:0},{time:2,value:2.5,easing:"hold"},
    {time:3,value:2.5},{time:6,value:0}]})
  card.playback={start:.25,speed:1.5,reverse:true}
  const assets=await page.evaluate(()=>["#ee2266","#27b4aa","#354ad0"].map((color,i)=>{
    const canvas=document.createElement("canvas")
    canvas.width=canvas.height=32
    const ctx=canvas.getContext("2d")
    ctx.fillStyle=color
    ctx.fillRect(0,0,32,32)
    ctx.fillStyle="#ffdf60"
    ctx.fillRect(0,0,16,16)
    ctx.fillRect(16,16,16,16)
    return {id:"asset"+i,data:canvas.toDataURL().split(",")[1]}
  }))
  const transform={a:1,b:0,c:0,d:1,tx:0,ty:0}
  const art=box("paint",205,-184,204,120,"#ffffff")
  art.appearance=[
    {...layer,id:"bitmap",texture:{kind:"image",fit:"stretch",asset:"asset0",transform}},
    {...layer,id:"tiles",opacity:.45,texture:{kind:"pattern",repeat:"repeat",asset:"asset1",width:24,height:24,transform}},
    {...layer,id:"sky",opacity:.58,gradient:{kind:"linear",start:point(0,0),end:point(1,1),
      stops:[{id:"sun",color:"#fd7070",offset:0},{id:"sea",color:"#2233aa",offset:1}]}},
    {...layer,id:"edge",kind:"stroke",color:"#262240",width:4,dash:[12,6],cap:"round",join:"round"},
    {kind:"effect",id:"shade",visible:true,type:"shadow",color:"#644484",x:7,y:8,blur:6},
    {kind:"effect",id:"inset",visible:true,type:"inner",color:"#542084",x:3,y:4,blur:4}]
  art.tracks=[tween(["layer","sky","gradient","stop","sun","color"],"#fd7070","#11ff88"),
    tween(["layer","edge","dashOffset"],0,12),tween(["layer","shade","blur"],6,16)]
  const line={id:"wave",type:"vector",fill:false,paths:[{id:"curve",closed:false,
    nodes:[{id:"start",p:point(210,5),right:point(68,-70)},{id:"end",p:point(405,5),left:point(-60,70)}],
    widths:[{id:"w",at:.4,left:8,right:18}]}],appearance:[{...layer,kind:"stroke",id:"outline",
      width:5,color:"#8e28c0",cap:"round",dash:[18,9]}],
    tracks:[tween(["node","start","right","y"],-70,65),tween(["widthPoint","w","left"],8,29),tween(["widthPoint","w","right"],18,4),
      tween(["widthPoint","w","at"],.4,.74)]}
  const originals=[
    master("icon"),{...box("glyph",-260,-140,60,60,"#f07025"),parentId:"icon"},
    master("photo"),{id:"picture",type:"image",assetId:"asset1",center:point(-110,-110),width:60,height:60,rotation:0,parentId:"photo"},
    master("badge"),{...box("plate",20,-148,280,76,"#ffbfed"),parentId:"badge"},
    {...instance("slot","icon",60,-110,56,56),parentId:"badge"},
    {...label("title",190,-110,"Default"),parentId:"badge"}]
  const artwork=[...nested.objects,art,line,
    {...instance("copy","badge",-130,110,280,76),overrides:[
      {target:"slot",path:["instanceOf"],value:"photo"},{target:"title",path:["text"],value:"Привет"},
      {target:"plate",path:["layer","ink","color"],value:"#92dbff"}]},
    {...instance("portrait","photo",390,110,56,56),overrides:[{target:"picture",path:["assetId"],value:"asset2"}]},
    {...label("rich",207,110,"Type • Текст"),width:260,
      tracks:[tween(["run","cyrillic","color"],"#cd006a","#1155bb"),tween(["run","latin","tracking"],0,3)],
      runs:[{...style,id:"latin",end:7},
      {...style,id:"cyrillic",family:"NotoSerif",color:"#cd006a",bold:false,end:12}]}]
  return {format:"magenta",version:35,id:"compat",name:"Compatibility",assets,
    pages:[{id:"main",name:"Motion",timeline:nested.timeline},{id:"library",name:"Originals"}],
    objects:[...artwork.map(o=>({...o,pageId:"main"})),...originals.map(o=>({...o,pageId:"library"}))]}
}

async function menu(page,title){
  await page.click("#files")
  await page.getByText(title,{exact:true}).click()
}
async function open(browser,name,bytes,errors){
  const page=await browser.newPage({viewport:{width:1440,height:1100},deviceScaleFactor:1})
  page.setDefaultTimeout(10000)
  page.on("pageerror",error=>errors.push(error.message))
  await page.goto("http://127.0.0.1:"+process.env.CHECK_PORT+"/?canvas")
  await page.waitForSelector("#file-state.palka-button")
  const path=resolve(process.env.CHECK_PROFILE,"..",name)
  await writeFile(path,bytes)
  const next=page.waitForEvent("filechooser")
  await menu(page,"Open local file…")
  await (await next).setFiles(path)
  await page.getByText("Opened locally · "+name,{exact:true}).waitFor().catch(async error=>{
    throw Error(await page.locator("#notifications").innerText() || error.message)
  })
  return page
}

async function frames(page){
  // Stacked file notifications cover the artwork when the timeline opens.
  await page.locator("#notifications").waitFor({state:"hidden"})
  const samples=new Map()
  async function capture(label){
    await page.mouse.move(5,5)
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    const {width,height}=await page.locator("canvas").first().boundingBox()
    const clip={x:Math.floor(width/2)-460,y:Math.floor(height/2)-225,width:920,height:410}
    samples.set(label,await page.screenshot({clip}))
  }
  await page.click("#reset")
  await capture("static")
  await page.click("#animate")
  for(const [scope,fps,steps] of [["",30,[0,15,45,75,120,180]],["stage",24,[0,12,30,60]],["card",12,[0,3,6,9]]]){
    if(scope) await page.selectOption("#tl-scope",scope)
    await page.click("#reset")
    for(const step of steps){
      await page.evaluate(n=>{
        document.querySelector("#tl-home").click()
        for(let i=0;i<n;i++) document.querySelector("#tl-next").click()
      },step)
      const clock=[0,Math.floor(step/fps),step%fps].map(v=>String(v).padStart(2,"0")).join(":")
      assert.equal(await page.textContent("#timeline time"),clock)
      await capture((scope || "root")+"-"+step)
    }
  }
  await page.click("#tl-close")
  await page.click("#pages")
  await page.locator("#page-list").getByRole("button",{name:"Originals",exact:true}).click()
  await page.click("#reset")
  await capture("originals")
  await page.click("#pages")
  await page.locator("#page-list").getByRole("button",{name:"Motion",exact:true}).click()
  return samples
}

async function difference(page,a,b){
  return page.evaluate(async images=>{
    const pixels=await Promise.all(images.map(async data=>{
      const bitmap=await createImageBitmap(await (await fetch("data:image/png;base64,"+data)).blob())
      const ctx=new OffscreenCanvas(bitmap.width,bitmap.height).getContext("2d")
      ctx.drawImage(bitmap,0,0)
      bitmap.close()
      return new Uint32Array(ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data.buffer)
    }))
    return pixels[0].reduce((count,v,i)=>count+Number(v!==pixels[1][i]),0)
  },[a,b].map(image=>image.toString("base64")))
}

test("complex native scene → package → new profile, identical document and rendered frames",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  const generator=await browser.newPage()
  const source=await scene(generator)
  await generator.close()
  const before=await open(browser,"motion.magenta",JSON.stringify(source),errors)
  const baseline=await snapshot(before)
  assert.equal(baseline.version,35)
  assert.deepEqual(baseline.pages,source.pages)
  assert.deepEqual(baseline.assets,source.assets)
  for(const item of source.objects){
    const saved=baseline.objects.find(o=>o.id===item.id)
    assert.ok(saved,item.id)
    for(const key of ["instanceOf","overrides","timeline","playback","runs","parentId","pageId"])
      assert.deepEqual(saved[key],item[key],item.id+" "+key)
    if(item.tracks) assert.equal(saved.tracks.length,item.tracks.length)
  }
  assert.equal(baseline.objects.find(o=>o.id==="paint").appearance.length,6)
  const reference=await frames(before)
  const next=before.waitForEvent("download")
  await menu(before,"Save as .magentapack")
  const bytes=await readFile(await (await next).path())
  const entries=unzipSync(bytes)
  assert.deepEqual(JSON.parse(strFromU8(entries["document.json"])),{...baseline,assets:[]})
  const {resources}=JSON.parse(strFromU8(entries["manifest.json"]))
  assert.deepEqual(resources.map(r=>r.id),source.assets.map(a=>a.id))
  for(const {id,path} of resources)
    assert.equal(Buffer.from(entries[path]).toString("base64"),source.assets.find(a=>a.id===id).data)
  await before.close()
  const after=await open(browser,"motion.magentapack",bytes,errors)
  const reopened=await snapshot(after)
  assert.deepEqual(reopened,baseline)
  const saved=after.waitForEvent("download")
  await after.keyboard.press("Control+s")
  const second=unzipSync(await readFile(await (await saved).path()))
  assert.deepEqual(second,entries)
  const actual=await frames(after)
  for(const [first,last] of [["root-0","root-45"],["stage-0","stage-30"],["card-0","card-3"],["static","originals"]]){
    const changed=await difference(after,reference.get(first),reference.get(last))
    t.diagnostic(first+" → "+last+" changed pixels: "+changed)
    assert.ok(changed>500)
  }
  const differences={}
  for(const [label,png] of reference){
    const changed=await difference(after,png,actual.get(label))
    if(changed){
      differences[label]=changed
      await writeFile("tmp/before-"+label+".png",png)
      await writeFile("tmp/after-"+label+".png",actual.get(label))
    }
  }
  assert.deepEqual(differences,{})
  await after.click("#layers-toggle")
  await after.click('.layer-row[data-id="copy"] .layer-name')
  await after.locator("#layers").getByRole("button",{name:"Overrides",exact:true}).click()
  await after.locator("#overrides").getByRole("button",{name:"Reset all"}).click()
  const reset=await snapshot(after)
  assert.equal(reset.objects.find(o=>o.id==="copy").overrides,undefined)
  assert.equal(reset.objects.find(o=>o.id==="copy").instanceOf,"badge")
  await after.keyboard.press("Control+z")
  assert.deepEqual(await snapshot(after),baseline)
  await writeFile("tmp/package-compatibility.magenta",JSON.stringify(reopened))
  await writeFile("tmp/package-compatibility.magentapack",bytes)
  await writeFile("tmp/package-reference.png",reference.get("root-45"))
  await writeFile("tmp/package-reopened.png",actual.get("root-45"))
  t.diagnostic(reference.size+" matching captures, "+baseline.objects.length+" objects")
})
