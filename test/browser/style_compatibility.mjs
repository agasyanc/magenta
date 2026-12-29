import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile, writeFile } from "node:fs/promises"
import initCanvasKit from "canvaskit-wasm"
import { chromium } from "playwright-core"
import { endpoint, join, snapshot } from "./team.mjs"

const font=size=>({family:"Inter",size,bold:false,weight:620,leading:120,tracking:0})
const shadow=blur=>[{type:"shadow",visible:true,x:2,y:4,color:"#18002480",blur}]
function styles(v){
  return [
    {id:"brand",kind:"color",name:"Accent",light:v===1?"#ff0066":"#324ee0",dark:"#f3951c"},
    {id:"space",kind:"number",name:"Space",light:v===1?8:16,dark:24},
    {id:"body",kind:"typography",name:"Body",light:font(v===1?16:24),dark:font(30)},
    {id:"shade",kind:"effects",name:"Elevation",light:shadow(v===1?2:6),dark:shadow(10)}
  ]
}
function scene(publication){
  const entries=publication.entries.map(({id,style_id,...values})=>({...values,id:style_id,
    source:{libraryId:publication.id,entryId:id,version:publication.number,libraryName:publication.name}}))
  const link=(styleId,...path)=>({styleId,path})
  const block=(type,id,x,y,width,height,parentId)=>({type,id,name:id,center:{x,y},width,height,parentId,rotation:0})
  const instance=(id,x,y,parent="Row")=>({...block("group",id,x,y,64,64,parent),instanceOf:"Master"})
  const timing={duration:2,fps:12,loop:false}
  const stage=[
    {...block("frame","Stage",220,100,440,200),clip:true,color:"#ffffff",timeline:timing},
    {...block("frame","Row",144,60,248,80,"Stage"),clip:false,color:"#eeeeee",sizing:{x:"hug",y:"hug"},
      layout:{direction:"horizontal",gap:8,left:8,right:8,top:8,bottom:8,alignX:0,alignY:.5},
      links:[link("space","layout","gap"),link("space","layout","left")]},
    instance("Default",60,60),
    {...instance("Custom",132,60),overrides:[{target:"Tile",path:["layer","ink","color"],value:"#00aa55"}]},
    {...block("text","Title",214,60,76,20,"Row"),...font(16),align:"Left",text:"Magenta",color:"#222222",
      links:[link("body","typography")]},
    {...instance("Moving",60,150,"Stage"),tracks:[{path:["transform","x"],keys:[
      {time:0,value:0,easing:"linear"},{time:2,value:300}]}]}
  ]
  const source=[
    {...block("group","Master",32,32,64,64),component:true},
    {type:"vector",id:"Tile",parentId:"Master",fill:true,paths:[{id:"box",closed:true,
      nodes:[[0,0],[64,0],[64,64],[0,64]].map(([x,y],i)=>({id:"n"+i,p:{x,y}}))}],
      appearance:[{kind:"fill",visible:true,blendMode:"normal",id:"ink",color:"#ff0066"},
        {kind:"effect",id:"fx",...shadow(2)[0]}],
      links:[link("brand","layer","ink","color"),link("shade","effects")]}
  ]
  const animated=structuredClone(source[1])
  animated.id="Glow"
  animated.parentId="Stage"
  animated.paths=[{id:"edge",closed:true,nodes:[[374,32],[412,32],[412,70],[374,70]].map(([x,y],i)=>({id:"point"+i,p:{x,y}}))}]
  animated.tracks=[{path:["layer","fx","blur"],keys:[{time:0,value:0,easing:"linear"},{time:2,value:20}]}]
  stage.push(animated)
  return {format:"magenta",version:20,id:"proof",name:"Proof",assets:[],library:{theme:"light",entries},
    pages:[{id:"main",name:"Motion",timeline:timing},{id:"originals",name:"Originals"}],
    objects:[...stage.map(o=>({...o,pageId:"main"})),...source.map(o=>({...o,pageId:"originals"}))]}
}

test("library compatibility across layout, components, overrides, animated PNG and reopen",async t=>{
  const kit=await initCanvasKit()
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  const {page,workspace}=await join(browser,"alex",errors)
  page.setDefaultTimeout(9000)
  const headers={"X-Magenta-Workspace":workspace,"X-CSRF-Token":await page.locator('meta[name="csrf-token"]').getAttribute("content")}
  const files=endpoint.slice(0,endpoint.lastIndexOf("/"))
  async function publish(previous){
    const entries=styles(previous?2:1)
    const doc={format:"magenta",version:20,id:"tokens",name:"Tokens",assets:[],objects:[],
      pages:[{id:"page",name:"Tokens"}],library:{theme:"light",entries}}
    const saved=await page.request.fetch(previous?files+"/"+previous.server_file_id:files,{headers,method:previous?"PATCH":"POST",
      data:{name:doc.name,content:JSON.stringify(doc),lock_version:previous?.source_version}})
    assert.ok(saved.ok(),String(saved.status()))
    const file=await saved.json()
    const result=await page.request.post(files+"/"+file.id+"/style_library",{headers,data:{
      name:"Motion kit",style_ids:entries.map(s=>s.id),base_version:previous?.number ?? 0,lock_version:file.lock_version}})
    assert.equal(result.status(),201)
    return result.json()
  }
  async function menu(name){
    await page.click("#files")
    await page.getByRole("menuitem",{name,exact:true}).click()
  }
  async function open(name,buffer){
    const chooser=page.waitForEvent("filechooser")
    await menu("Open local file…")
    await (await chooser).setFiles({name,buffer,mimeType:"application/octet-stream"})
    await page.getByText("Opened locally · "+name,{exact:true}).first().waitFor().catch(async e=>{
      throw Error(await page.locator("#notifications").innerText() || e.message)
    })
  }
  async function download(action){
    const event=page.waitForEvent("download")
    await action()
    return readFile(await (await event).path())
  }
  async function png(save){
    await menu("Export…")
    const panel=page.locator("#artwork-export")
    await panel.getByLabel("Export area").selectOption({label:"Frame · Stage"})
    const bytes=await download(()=>panel.getByRole("button",{name:"Download PNG"}).click())
    await panel.waitFor({state:"hidden"})
    if (save) await writeFile("tmp/style-proof-"+save+".png",bytes)
    const image=kit.MakeImageFromEncoded(bytes)
    try {
      assert.deepEqual([image.width(),image.height()],[440,200])
      return Buffer.from(image.readPixels(0,0,{width:440,height:200,colorType:kit.ColorType.RGBA_8888,
        alphaType:kit.AlphaType.Unpremul,colorSpace:kit.ColorSpace.SRGB}))
    } finally {image.delete()}
  }
  const pixel=(bytes,x,y)=>bytes.toString("hex",4*(440*y+x),4*(440*y+x+1))
  async function frames(theme,save=false){
    const images=[await png(save && theme)]
    await page.click("#animate")
    await page.selectOption("#tl-scope","Stage")
    for (const step of [0,12,24]) {
      await page.evaluate(n=>{
        document.querySelector("#tl-home").click()
        for(let i=0;i<n;i++) document.querySelector("#tl-next").click()
      },step)
      assert.equal(await page.textContent("#timeline time"),"00:0"+step/12+":00")
      images.push(await png())
    }
    await page.click("#tl-close")
    const gap=theme==="light"?16:24
    const expected=theme==="light"?"324ee0ff":"f3951cff"
    for (const [i,image] of images.entries()){
      assert.equal(pixel(image,52+gap,60),expected,"inherited fill")
      assert.equal(pixel(image,116+2*gap,60),"00aa55ff","override")
      assert.equal(pixel(image,60+Math.max(0,i-1)*150,150),expected,"animated position "+i)
    }
    // Scan the shadow edge separately from the animated instance.
    assert.equal(new Set(images.slice(1).map(image=>pixel(image,393,77))).size,3)
    assert.ok(!images[1].equals(images[2]) && !images[2].equals(images[3]))
    return images
  }
  const initial=await publish()
  const original=scene(initial)
  await open("Initial.magenta",Buffer.from(JSON.stringify(original)))
  const baseline=await snapshot(page)
  assert.equal(pixel(await png(),60,60),"ff0066ff")
  await publish(initial)
  await menu("Libraries…")
  const dialog=page.locator("#style-libraries")
  await dialog.getByRole("tab",{name:"Updates (1)"}).click()
  await dialog.getByRole("button",{name:/Review changes/}).click()
  await dialog.getByRole("checkbox",{name:"Select all"}).check()
  await dialog.getByRole("button",{name:"Apply selected"}).click()
  await dialog.waitFor({state:"hidden"})
  await page.click("#inspector-toggle")
  await page.locator("#styles summary").click()
  for (const theme of ["light","dark"]) {
    if(theme==="dark") await page.getByLabel("Document theme").selectOption("dark")
    const doc=await snapshot(page)
    const item=id=>doc.objects.find(o=>o.id===id)
    assert.ok(doc.library.entries.every(s=>s.source.version===2))
    const gap=theme==="light"?16:24
    assert.deepEqual([item("Row").layout.gap,item("Row").layout.left],[gap,gap])
    assert.equal(item("Title").size,theme==="light"?24:30)
    assert.ok(item("Title").width>baseline.objects.find(o=>o.id==="Title").width)
    assert.equal(item("Row").width,128+gap*3+8+item("Title").width)
    assert.equal(item("Custom").center.x,116+gap*2)
    assert.equal(item("Tile").appearance[1].blur,theme==="light"?6:10)
    for (const old of baseline.objects) for (const field of ["links","instanceOf","overrides","tracks","timeline"])
      assert.deepEqual(item(old.id)[field],old[field],old.id+" "+field)
    const reference=await frames(theme,true)
    const compare=async format=>{
      const images=await frames(theme)
      for (const [i,image] of images.entries()) assert.ok(image.equals(reference[i]),theme+" "+format+" frame "+i)
      t.diagnostic(theme+" "+format+": static, 0s, 1s, 2s · identical RGBA")
    }
    const raw=await download(()=>menu("Download .magenta copy"))
    assert.deepEqual(JSON.parse(raw),doc)
    const name="Proof "+theme
    const saved=await page.request.post(files,{headers,data:{name,content:JSON.stringify({...doc,name})}})
    assert.equal(saved.status(),201)
    await menu("Server files…")
    await page.getByRole("button",{name:"Open "+name,exact:true}).click()
    await page.locator("#server-files").waitFor({state:"hidden"})
    assert.deepEqual(await snapshot(page),{...doc,name})
    await compare("server")
    const pkg=await download(()=>menu("Export .magentapack copy"))
    await page.context().setOffline(true)
    for (const [extension,bytes] of [["magenta",raw],["magentapack",pkg]]) {
      await open(theme+"."+extension,bytes)
      assert.deepEqual(await snapshot(page),extension==="magenta"?doc:{...doc,name})
      await compare(extension)
    }
    await page.context().setOffline(false)
  }
})
