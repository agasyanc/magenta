import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { snapshot } from "./team.mjs"

const svg=body=>'<svg xmlns="http://www.w3.org/2000/svg">'+body+'</svg>'
const box='<rect width="40" height="20"/>'
const curve="M0 0C0 20 30 20 30 0"
const mixed=svg(box+'<text>Label</text><image href="https://invalid.example/photo.png"/>')

test("SVG Open, Place, clipboard and drop preserve editable paths and history",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1100,height:740}})
  const errors=[]
  page.on("pageerror",error=>errors.push(error.message))
  await page.route("https://invalid.example/**",route=>{errors.push(route.request().url());return route.abort()})
  page.setDefaultTimeout(7500)
  await page.goto("http://127.0.0.1:"+process.env.CHECK_PORT+"/?canvas&renderStats")
  await page.waitForSelector("#file-state.palka-button")
  const canvas=page.locator("canvas").first()
  async function pick(label,text,name="Sample.svg"){
    const chooser=page.waitForEvent("filechooser")
    await page.click("#files")
    await page.getByText(label,{exact:true}).click()
    await (await chooser).setFiles({name,mimeType:name.endsWith(".svg")?"image/svg+xml":"application/json",buffer:Buffer.from(text)})
  }
  async function transfer(kind,text){
    await canvas.focus()
    return canvas.evaluate((el,{kind,text})=>{
      const data=new DataTransfer()
      if(kind==="drop" || kind==="file") data.items.add(new File([text],"Art.svg",{type:"image/svg+xml"}))
      else data.setData(kind,text)
      const opts={bubbles:true,cancelable:true}
      const event=kind==="drop" ? new DragEvent("drop",{...opts,dataTransfer:data,clientX:440,clientY:240}) :
        new ClipboardEvent("paste",{...opts,clipboardData:data})
      el.dispatchEvent(event)
      return event.defaultPrevented
    },{kind,text})
  }
  async function key(combo){
    await canvas.focus()
    await page.keyboard.press(combo)
  }
  const read=()=>snapshot(page)
  const original=await read()
  await pick("Open local file…",svg(box))
  await page.getByText("Opened locally · Sample.svg",{exact:true}).waitFor()
  const opened=await read()
  assert.notEqual(opened.id,original.id)
  assert.equal(opened.name,"Sample")
  assert.equal(opened.objects.length,1)
  // The first curve initializes WASM lazily. Wait for the placement frame
  // before opening the download menu, which can overlap the progress dialog.
  await canvas.evaluate(el=>{
    el.addEventListener("magenta:frame",function placed({detail}){
      if(!detail.svg) return
      el.removeEventListener("magenta:frame",placed)
      el.dataset.placed="yes"
    })
  })
  await pick("Place SVG…",svg('<g transform="scale(2)"><path d="'+curve+'"/>'+box+'</g>'))
  await page.waitForSelector('canvas[data-placed="yes"]')
  const placed=await read()
  assert.equal(placed.id,opened.id)
  assert.equal(placed.objects.length,4)
  assert.equal(placed.objects[1].type,"group")
  for(const item of placed.objects.slice(2)) assert.equal(item.parentId,placed.objects[1].id)
  const points=o=>o.paths[0].nodes
  assert.equal(points(placed.objects[2])[0].right.y,40)
  await key("ArrowRight")
  const moved=await read()
  for(const [i,o] of placed.objects.entries()) if(o.type==="vector") points(o).forEach(({p},j)=>{
    assert.equal(points(moved.objects[i])[j].p.x,p.x+(i?1:0))
  })
  await key("Control+z")
  await key("Control+z")
  assert.deepEqual(await read(),opened)
  await key("Control+Shift+z")
  assert.deepEqual(await read(),placed)
  await key("Control+z")
  assert.equal(await transfer("text/plain","ordinary text"),false)
  let center
  for(const kind of ["text/plain","image/svg+xml","file","drop"]){
    assert.equal(await transfer(kind,svg(box)),true)
    const inserted=await read()
    assert.equal(inserted.id,opened.id)
    assert.equal(inserted.objects.length,2)
    const p=points(inserted.objects[1])[0].p
    if(kind==="drop"){
      assert.equal(p.x,center.x-110)
      assert.equal(p.y,center.y-130)
    }else center=p
    await key("Control+z")
  }
  await transfer("text/plain",'<path d="M1 2L5 6"/>')
  assert.equal((await read()).objects.length,2)
  await key("Control+z")
  await transfer("text/plain",curve)
  const path=points((await read()).objects[1])
  assert.equal(path[0].right.y,20)
  assert.equal(path[1].left.y,20)
  await key("Control+z")
  const texture=await page.evaluate(()=>{
    const tile=document.createElement("canvas")
    tile.width=tile.height=8
    return tile.toDataURL()
  })
  const paint=encodeURIComponent(JSON.stringify({fill:true,layers:[{id:"tile",kind:"fill",visible:true,
    blendMode:"normal",texture:{asset:"test",kind:"image",fit:"cover",transform:{a:1,b:0,c:0,d:1,tx:0,ty:0}}}]}))
  const textured=svg(`<defs><image data-magenta-asset="test" href="${texture}"/></defs>
    <path d="M0 0h20v20Z" data-magenta-appearance="${paint}"/><path data-magenta-layer="true" d="M0 0h1"/>`)
  await transfer("text/plain",textured)
  await transfer("text/plain",textured)
  const copy=await read()
  assert.equal(copy.assets.length,1)
  assert.equal(copy.objects.length,3)
  for(const o of copy.objects.slice(1)) assert.equal(o.appearance[0].texture.asset,copy.assets[0].id)
  await key("Control+z")
  await key("Control+z")
  await canvas.evaluate(el=>{
    const data=new DataTransfer()
    data.setData("image/svg+xml","<svg>"+'<rect width="8" height="4"/>'.repeat(10000)+"</svg>")
    el.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}))
    window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))
  })
  assert.deepEqual(await read(),opened)
  await pick("Open local file…",mixed)
  await page.getByRole("button",{name:"Cancel",exact:true}).click()
  assert.deepEqual(await read(),opened)
  await transfer("image/svg+xml",mixed)
  await page.getByRole("button",{name:"Import supported layers"}).click()
  assert.deepEqual((await read()).objects.map(o=>o.type),["vector","vector","text"])
  await key("Control+z")
  await pick("Place SVG…",svg('<defs><filter id="fx"><feGaussianBlur stdDeviation="3"/></filter></defs>'+
    '<g style="filter:url(#fx)">'+box+'</g>'))
  await page.getByText("filter × 1",{exact:true}).waitFor()
  await page.getByRole("button",{name:"Cancel",exact:true}).click()
  await pick("Open local file…","<svg><path></svg>")
  await page.getByText("Invalid SVG document.",{exact:true}).waitFor()
  await transfer("text/plain",svg("<g>".repeat(100)+box+"</g>".repeat(100)))
  await page.getByText("SVG exceeds the import limits.",{exact:true}).waitFor()
  assert.deepEqual(await read(),opened)
  await transfer("text/plain",svg('<defs><g id="a"><use href="#b"/></g><use id="b" href="#a"/></defs>'+box+'<use href="#a"/>'))
  await page.getByText("Circular SVG reference.",{exact:true}).waitFor()
  assert.deepEqual(await read(),opened)
  await key("Control+Shift+z")
  assert.deepEqual((await read()).objects.map(o=>o.type),["vector","vector","text"])
  await key("Control+z")
  assert.deepEqual(await read(),opened)
  await pick("Open local file…",`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
    width="200" height="120" viewBox="10 20 100 60">
    <defs><symbol id="tile" viewBox="0 0 10 10" preserveAspectRatio="xMaxYMid meet">
      <g id="inner" transform="translate(1 2)"><path id="line" d="M0 0C0 1 1 2 3 4"/></g>
    </symbol></defs>
    <g id="outer" transform="translate(10 20)">
      <use id="first" x="5" y="3" width="30" height="20" href="#tile"/>
      <use id="second" x="45" y="3" width="30" height="20" xlink:href="#tile"/>
    </g></svg>`,"Tree.svg")
  await page.getByText("Opened locally · Tree.svg",{exact:true}).waitFor()
  const tree=await read()
  const [frame,outer,first,tile,inner,line,second,tile2,inner2,line2]=tree.objects
  assert.deepEqual(tree.objects.map(o=>o.type),["frame","group","group","frame","group","vector","group","frame","group","vector"])
  assert.equal(new Set(tree.objects.map(o=>o.id)).size,10)
  assert.equal(frame.width,200)
  assert.equal(frame.height,120)
  assert.equal(frame.color,"#00000000")
  assert.equal(outer.name,"outer")
  assert.equal(line.layerName,"line")
  assert.equal(outer.parentId,frame.id)
  for(const chain of [[outer,first,tile,inner,line],[outer,second,tile2,inner2,line2]])
    for(let i=1;i<chain.length;i++) assert.equal(chain[i].parentId,chain[i-1].id)
  assert.deepEqual(points(line)[0].p,{x:-66,y:-46})
  assert.deepEqual(points(line)[0].right,{x:0,y:4})
  assert.equal(points(line2)[0].p.x,14)
  assert.notEqual(points(line)[0].id,points(line2)[0].id)
  await pick("Open local file…",JSON.stringify(tree),"Roundtrip.magenta")
  await page.getByText("Opened locally · Roundtrip.magenta",{exact:true}).waitFor()
  assert.deepEqual((await read()).objects,tree.objects)
  await pick("Open local file…",`<svg width="200" height="60" viewBox="10 20 100 60" preserveAspectRatio="none">
    <g transform="translate(10,20) rotate(90)"><path d="M1 2L5 6"/></g></svg>`,"Rotate.svg")
  await page.getByText("Opened locally · Rotate.svg",{exact:true}).waitFor()
  const rotated=points((await read()).objects.at(-1))
  assert.ok(Math.abs(rotated[0].p.x+104)<1e-5 && Math.abs(rotated[0].p.y+29)<1e-5)
  await pick("Open local file…",`<svg width="200" height="60" viewBox="0 0 100 60" preserveAspectRatio="xMinYMax slice">
    <path d="M0 0L100 60"/></svg>`,"Slice.svg")
  await page.getByText("Opened locally · Slice.svg",{exact:true}).waitFor()
  const sliced=await read()
  assert.equal(sliced.objects[0].clip,true)
  assert.deepEqual(points(sliced.objects[1])[0].p,{x:-100,y:-90})
  await pick("Open local file…",`<svg width="200" height="100">
    <defs><rect id="square" width="40" height="40"/></defs>
    <use x="30" y="30" href="#square"/><use x="130" y="30" href="#square"/></svg>`,"Copies.svg")
  await page.getByText("Opened locally · Copies.svg",{exact:true}).waitFor()
  const copies=await read()
  const {x,y}=await canvas.evaluate(el=>({x:el.clientWidth/2,y:el.clientHeight/2}))
  await page.locator("#notifications button").evaluateAll(buttons=>buttons.forEach(b=>b.click()))
  await canvas.dblclick({position:{x:x-50,y}})
  await page.waitForSelector("#isolation")
  await page.mouse.click(x-70,y-20)
  await key("ArrowRight")
  const edited=await read()
  assert.equal(points(edited.objects[2])[0].p.x,-69)
  assert.deepEqual(points(edited.objects[2]).slice(1),points(copies.objects[2]).slice(1))
  assert.deepEqual(edited.objects[4],copies.objects[4])
  await key("Control+z")
  assert.deepEqual((await read()).objects,copies.objects)
  await key("Escape")
  await transfer("image/svg+xml",svg(box+'<use href="https://invalid.example/file.svg#shape"/><use href="#unknown"/>'))
  await page.getByRole("button",{name:"Cancel",exact:true}).click()
  assert.deepEqual((await read()).objects,copies.objects)
  await pick("Open local file…",`<svg width="200" height="100">
    <svg x="25%" y="10%" width="50%" height="80%" viewBox="0 0 50 40">
      <g transform="skewX(45)"><rect width="50%" height="50%"/></g>
    </svg></svg>`,"Nested.svg")
  await page.getByText("Opened locally · Nested.svg",{exact:true}).waitFor()
  const nested=(await read()).objects
  assert.deepEqual(nested.map(o=>o.type),["frame","frame","group","vector"])
  assert.equal(nested[1].width,100)
  assert.equal(nested[1].height,80)
  assert.ok(Math.abs(points(nested[3])[2].p.x-40)<1e-4)
  assert.equal(points(nested[3])[2].p.y,0)
  await pick("Open local file…",svg(`
    <style>.edge {stroke: currentColor; stroke-width: 3px; stroke-linejoin: bevel}</style>
    <defs><rect id="unit" class="edge" width="70" height="50" style="fill:gold;stroke-linecap:square"/></defs>
    <g fill="red" opacity=".6" stroke-dasharray="4,2,1" stroke-dashoffset="-2" transform="scale(2)">
      <use href="#unit" color="teal" stroke-opacity="40%" fill-opacity=".7"/>
      <path d="M1 1L4 5" fill="none" stroke="tomato" stroke-miterlimit="9" vector-effect="non-scaling-stroke"/>
    </g>`),"Paint.svg")
  await page.getByText("Opened locally · Paint.svg",{exact:true}).waitFor()
  const styled=await read()
  assert.equal(styled.objects[0].compositeOpacity,.6)
  const [fill,stroke]=styled.objects[2].appearance
  assert.equal(fill.color,"rgba(255, 215, 0, 1)")
  assert.equal(fill.opacity,.7)
  assert.equal(stroke.color,"rgba(0, 128, 128, 1)")
  assert.equal(stroke.opacity,.4)
  assert.equal(stroke.join,"bevel")
  assert.equal(stroke.cap,"square")
  assert.equal(stroke.width,6)
  assert.deepEqual(stroke.dash,[8,4,2])
  assert.equal(stroke.dashOffset,-4)
  assert.equal(styled.objects[3].appearance[0].miterLimit,9)
  assert.equal(styled.objects[3].appearance[0].width,1)
  await transfer("text/plain",svg('<defs><linearGradient id="a" href="#b"/><linearGradient id="b" href="#a"/></defs><rect width="8" height="8" fill="url(#a)"/>'))
  await page.getByText("Circular SVG gradient reference.",{exact:true}).waitFor()
  assert.deepEqual(await read(),styled)
  for(const kind of ["linear","radial"]){
    const gradient=svg(`<defs>
      <linearGradient id="base"><stop stop-color="#ff0000"/><stop offset="60%" style="stop-color:blue;stop-opacity:.5"/><stop offset="100%" stop-color="lime"/></linearGradient>
      <${kind}Gradient id="ramp" href="#base" fx="35%" fy="50%"/>
      </defs><rect width="240" height="120" fill="url(#ramp)"/>`)
    await transfer("image/svg+xml",gradient)
    const inserted=await read()
    const ramp=inserted.objects.at(-1).appearance[0].gradient
    assert.equal(ramp.kind,kind)
    assert.equal(ramp.stops[1].offset,.6)
    assert.equal(ramp.stops[1].color,"rgba(0, 0, 255, 0.5)")
    if(kind==="radial"){
      assert.equal(ramp.transform.d,.5)
      assert.ok(Math.abs(ramp.focal.x-.35)<1e-8)
    }
    const input=page.locator("#appearance").getByLabel("Fill stop position",{exact:true})
    await input.fill("20")
    await input.press("Enter")
    const updated=await read()
    assert.equal(updated.objects.at(-1).appearance[0].gradient.stops[0].offset,.2)
    await key("Control+z")
    assert.deepEqual((await read()).objects,inserted.objects)
    await page.locator("#notifications button").evaluateAll(buttons=>buttons.forEach(b=>b.click()))
    await page.locator("#appearance").getByText("Edit on canvas",{exact:true}).click()
    const hx=kind==="radial" ? x-36 : x+120
    const hy=kind==="radial" ? y : y-60
    await page.mouse.move(hx,hy)
    await page.mouse.down()
    await page.mouse.move(hx-24,hy,{steps:4})
    await page.mouse.up()
    const changed=(await read()).objects.at(-1).appearance[0].gradient
    assert.ok(Math.abs((kind==="radial" ? changed.focal.x : changed.end.x)-(kind==="radial" ? .25 : .9))<1e-6)
    await pick("Open local file…",JSON.stringify(updated),kind+".magenta")
    await page.getByText("Opened locally · "+kind+".magenta",{exact:true}).waitFor()
    assert.deepEqual((await read()).objects,updated.objects)
  }
  await pick("Open local file…",svg(`<defs><clipPath id="crop" clipPathUnits="objectBoundingBox">
    <rect x=".25" y="0" width=".5" height="1" fill="none"/></clipPath></defs>
    <image href="${texture}" x="10" y="15" width="100" height="50" preserveAspectRatio="none" clip-path="url(#crop)"/>
    <image x="120" y="15" width="100" height="50" xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="${texture}"/>`),"Images.svg")
  await page.getByText("Opened locally · Images.svg",{exact:true}).waitFor()
  const images=await read()
  const [crop,image,mask,secondImage]=images.objects
  assert.deepEqual(images.objects.map(o=>o.type),["group","image","vector","image"])
  assert.equal(images.assets.length,1)
  assert.equal(image.assetId,secondImage.assetId)
  assert.equal(crop.maskId,mask.id)
  assert.equal(mask.parentId,crop.id)
  assert.equal(image.parentId,crop.id)
  assert.equal(image.width,100)
  assert.equal(secondImage.width,50)
  assert.equal(points(mask)[0].p.x,image.center.x-25)
  assert.equal(mask.fill,true)
  await pick("Open local file…",JSON.stringify(images),"Images.magenta")
  await page.getByText("Opened locally · Images.magenta",{exact:true}).waitFor()
  assert.deepEqual((await read()).objects,images.objects)
  await transfer("image/svg+xml",svg(`<image href="${texture}" width="80" height="40" preserveAspectRatio="xMaxYMid slice"/>`))
  const placedPhoto=await read()
  assert.equal(placedPhoto.assets.length,1)
  assert.equal(placedPhoto.objects.at(-2).type,"frame")
  assert.equal(placedPhoto.objects.at(-1).parentId,placedPhoto.objects.at(-2).id)
  await key("Control+z")
  assert.deepEqual((await read()).objects,images.objects)
  await transfer("image/svg+xml",svg(box+'<image href="data:image/png;base64,AAAA"/>'))
  await page.getByText("Invalid SVG image.",{exact:true}).waitFor()
  assert.deepEqual((await read()).objects,images.objects)
  await transfer("image/svg+xml",svg('<defs><clipPath id="c" clip-path="url(#c)">'+box+'</clipPath></defs><rect width="20" height="20" clip-path="url(#c)"/>'))
  await page.getByText("Circular SVG clip reference.",{exact:true}).waitFor()
  assert.deepEqual((await read()).objects,images.objects)
  await transfer("text/plain",svg('<text font-family="Inter" font-size="24" fill="teal" text-anchor="middle" x="30" y="50">Hello <tspan style="font-weight:bold;fill:red">world</tspan></text>'))
  const label=(await read()).objects.at(-1)
  assert.equal(label.type,"text")
  assert.equal(label.text,"Hello world")
  assert.equal(label.size,24)
  assert.equal(label.align,"Center")
  assert.equal(label.runs[1].bold,true)
  assert.equal(label.runs[1].color,"rgba(255, 0, 0, 1)")
  await key("Enter")
  await page.waitForFunction(()=>document.activeElement?.id==="text-input")
  await page.locator("#text-input").selectText()
  await page.keyboard.insertText("Edited")
  await page.keyboard.press("Escape")
  assert.equal((await read()).objects.at(-1).text,"Edited")
  await key("Control+z")
  assert.equal((await read()).objects.at(-1).text,"Hello world")
  await pick("Open local file…",svg('<text font-family="Noto Serif" font-size="20"><tspan x="10" y="25">One</tspan><tspan x="10" dy="1.5em">Two</tspan></text>'),"Lines.svg")
  await page.getByText("Opened locally · Lines.svg",{exact:true}).waitFor()
  const lines=await read()
  assert.equal(lines.objects[0].type,"group")
  assert.deepEqual(lines.objects.slice(1).map(o=>o.text),["One","Two"])
  assert.ok(Math.abs(lines.objects[2].center.y-lines.objects[1].center.y-30)<1e-4)
  await transfer("text/plain",svg('<text font-family="Missing Face" y="12">Review font</text>'))
  await page.getByText(/font replaced by Inter/).waitFor()
  await page.getByRole("button",{name:"Cancel",exact:true}).click()
  assert.deepEqual((await read()).objects,lines.objects)
  await transfer("image/svg+xml",svg(`<defs><clipPath id="local"><rect x="10" width="30" height="50"/></clipPath></defs>
    <image width="50" height="50" href="${texture}" clip-path="url(#local)"/>`))
  const clipped=await read()
  const clipGroup=clipped.objects.at(-3)
  assert.equal(clipGroup.maskId,clipped.objects.at(-1).id)
  await page.click("#inspector-toggle")
  await page.locator("#mask-actions").getByRole("button",{name:"Edit mask",exact:true}).click()
  await key("ArrowRight")
  const adjusted=await read()
  assert.equal(points(adjusted.objects.at(-1))[0].p.x,points(clipped.objects.at(-1))[0].p.x+1)
  assert.deepEqual(adjusted.objects.at(-2),clipped.objects.at(-2))
  await key("Control+z")
  assert.deepEqual((await read()).objects,clipped.objects)
  assert.deepEqual(errors,[])
})

test("cancel pending geometry with the button or Escape, then restart offline",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1100,height:740}})
  const errors=[]
  page.on("pageerror",error=>errors.push(error.message))
  page.setDefaultTimeout(10000)
  await page.goto("http://127.0.0.1:"+process.env.CHECK_PORT+"/?canvas")
  await page.waitForSelector("#file-state.palka-button")
  await page.context().setOffline(true)
  const canvas=page.locator("canvas").first()
  async function pick(label,name,text){
    const chooser=page.waitForEvent("filechooser")
    await page.click("#files")
    await page.getByText(label,{exact:true}).click()
    await (await chooser).setFiles({name,mimeType:"image/svg+xml",buffer:Buffer.from(text)})
  }
  const open="Open local file…"
  const progress=page.locator("#svg-import-progress[open]")
  for(const [index,action] of ["Cancel","Escape"].entries()){
    const name="Retained-"+index+".svg"
    const created=page.waitForEvent("worker")
    await pick(open,name,svg(box))
    await page.getByText("Opened locally · "+name,{exact:true}).waitFor()
    const worker=await created
    assert.equal(await worker.evaluate(()=>self.name),"svg-geometry")
    const original=await snapshot(page)
    await canvas.focus()
    await page.keyboard.press("Control+a")
    await page.keyboard.press("ArrowRight")
    await page.waitForSelector('#file-state:has-text("Draft saved")')
    const edited=await snapshot(page)
    // Return a real first batch, hold the second reply until termination.
    await worker.evaluate(()=>{
      const send=self.postMessage.bind(self)
      let count=0
      self.postMessage=(...args)=>{
        if(!args[0].data) return send(...args)
        if(++count===1) setTimeout(()=>send(...args),40)
        else self.held=true
      }
    })
    await pick(index?open:"Place SVG…","Large.svg",svg(box.repeat(10000)))
    await progress.getByText(/Preparing geometry · [1-9]/).waitFor()
    assert.ok(await progress.locator("progress").evaluate(el=>el.value>0 && el.value<1))
    assert.ok(await worker.evaluate(()=>self.held))
    const terminated=worker.waitForEvent("close")
    if(index) await page.keyboard.press(action)
    else await progress.getByRole("button",{name:action}).click()
    await terminated
    await progress.waitFor({state:"detached"})
    assert.deepEqual(await snapshot(page),edited)
    await canvas.focus()
    await page.keyboard.press("Control+z")
    assert.deepEqual(await snapshot(page),original)
    await canvas.focus()
    await page.keyboard.press("Control+Shift+z")
    assert.deepEqual(await snapshot(page),edited)
  }
  // A browser refusing structured clone must still restart offline.
  await page.evaluate(()=>{
    const send=Worker.prototype.postMessage
    Worker.prototype.postMessage=function(data,...args){
      if(data.module instanceof WebAssembly.Module){
        document.body.dataset.cloneFailed="yes"
        throw new DOMException("Unsupported module clone","DataCloneError")
      }
      return send.call(this,data,...args)
    }
  })
  // Interrupt a real preparation slice while native paths are staged.
  const before=await snapshot(page)
  await page.evaluate(()=>{
    const observer=new MutationObserver(()=>{
      const status=document.querySelector("#svg-import-progress [role=status]")
      if(!status?.textContent.startsWith("Preparing first frame")) return
      observer.disconnect()
      document.body.dataset.sliced=status.textContent
      window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))
    })
    observer.observe(document.body,{childList:true,subtree:true})
  })
  await pick("Place SVG…","Pending.svg",svg(('<path d="'+curve+'"/>').repeat(5000)).replace("<svg ",'<svg width="200" height="200" '))
  await page.waitForSelector("body[data-sliced]")
  await progress.waitFor({state:"detached"})
  assert.deepEqual(await snapshot(page),before)

  await pick(open,"Restart.svg",svg('<g transform="scale(2)"><path d="'+curve+'"/></g>'))
  await page.getByText("Opened locally · Restart.svg",{exact:true}).waitFor()
  assert.equal(await page.locator("body").getAttribute("data-clone-failed"),"yes")
  assert.equal((await snapshot(page)).objects[1].paths[0].nodes[0].right.y,40)
  assert.deepEqual(errors,[])
})

test("progressive SVG frames converge to the ordinary WebGL snapshot and can be interrupted",{timeout:45000},async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1100,height:740}})
  const errors=[]
  page.on("pageerror",error=>errors.push(error.message))
  await page.goto("http://127.0.0.1:"+process.env.CHECK_PORT+"/?canvas&renderStats")
  await page.waitForSelector("#file-state.palka-button")
  const canvas=page.locator("canvas").first()
  const defs='<linearGradient id="l"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient>'+
    '<radialGradient id="r" href="#l" fx=".4"/><clipPath id="cut"><circle cx="150" cy="50" r="44"/></clipPath>'
  const artwork=svg('<defs>'+defs+'</defs><g stroke="#005533" stroke-width=".6" stroke-opacity=".5">'+
    Array.from({length:10},(_,i)=>`<g transform="translate(${i%2*330} ${Math.floor(i/2)*110})" `+
      (i%2?'clip-path="url(#cut)"':'opacity=".92"')+'>'+
      Array.from({length:300},(_,j)=>`<path fill="url(#${j%2?"l":"r"})" d="M${j%30*10} ${Math.floor(j/30)*10}c${1+j/300} -1 6 -1 8 0v7h-8Z"/>`).join("")+'</g>').join("")+'</g>')
  const sized=artwork.replace("<svg ",'<svg width="640.25" height="550.75" ')
  async function paste(interrupt){
    await canvas.focus()
    return canvas.evaluate((el,{artwork,interrupt})=>new Promise(resolve=>{
      const gl=el.getContext("webgl2") || el.getContext("webgl")
      function read(){
        const data=new Uint8Array(el.width*el.height*4)
        gl.readPixels(0,0,el.width,el.height,gl.RGBA,gl.UNSIGNED_BYTE,data)
        return data
      }
      let partial,complete,frames=0,preloaded=0,warmups=0
      function draw({detail}){
        if(!detail.svg && !frames) return
        if(detail.svg){
          preloaded=detail.svg.preloaded
          warmups=detail.svg.warmups
        }
        frames++
        if(detail.kind==="refining"){
          partial??=read()
          if(interrupt){
            el.removeEventListener("magenta:frame",draw)
            resolve({frames})
          }
          return
        }
        el.removeEventListener("magenta:frame",draw)
        complete=read()
        const redraw=()=>window.dispatchEvent(new Event("resize"))
        el.setAttribute("data-direct","")
        el.addEventListener("magenta:frame",()=>{
          el.removeAttribute("data-direct")
          el.addEventListener("magenta:frame",()=>{
            const reference=read()
            const delta=reference.reduce((n,v,i)=>n+Number(v!==complete[i]),0)
            resolve({frames,preloaded,warmups,delta,changed:!!partial?.some((v,i)=>v!==complete[i])})
          },{once:true})
          redraw()
        },{once:true})
        redraw()
      }
      el.addEventListener("magenta:frame",draw)
      const clipboardData=new DataTransfer()
      clipboardData.setData("image/svg+xml",artwork)
      el.dispatchEvent(new ClipboardEvent("paste",{clipboardData,bubbles:true,cancelable:true}))
    }),{artwork:sized,interrupt})
  }
  const result=await paste(false)
  assert.ok(result.frames>1 && result.changed,JSON.stringify(result))
  assert.ok(result.preloaded>=3000)
  assert.ok(result.warmups>0,JSON.stringify(result))
  assert.equal(result.delta,0)
  await canvas.focus()
  await page.keyboard.press("Control+z")
  assert.equal((await snapshot(page)).objects.length,0)
  await paste(true)
  await page.keyboard.press("Control+z")
  assert.equal((await snapshot(page)).objects.length,0)
  assert.deepEqual(errors,[])
})

test("cached SVG pastes isolate path IDs, masks and undo checkpoints",async t=>{
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  await page.goto("http://127.0.0.1:"+process.env.CHECK_PORT+"/?canvas&renderStats")
  await page.waitForSelector("#file-state.palka-button")
  const canvas=page.locator("canvas").first()
  const artwork=svg('<defs><linearGradient id="l"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient>'+
    '<clipPath id="m"><rect width="100" height="100"/></clipPath></defs>'+
    '<g clip-path="url(#m)" stroke="black" fill="url(#l)">'+
    Array.from({length:520},(_,i)=>`<path d="M${i%25*4} ${Math.floor(i/25)*4}c1 1 1 3 3 3Z"/>`).join("")+'</g>')
  async function paste(markup){
    await canvas.focus()
    return canvas.evaluate((el,text)=>new Promise(resolve=>{
      function submitted({detail}){
        if(!detail.svg) return
        el.removeEventListener("magenta:frame",submitted)
        resolve(detail.svg.replayed ?? 0)
      }
      el.addEventListener("magenta:frame",submitted)
      const clipboardData=new DataTransfer()
      clipboardData.setData("image/svg+xml",text)
      el.dispatchEvent(new ClipboardEvent("paste",{clipboardData,bubbles:true,cancelable:true}))
    }),markup)
  }
  assert.equal(await paste(artwork),0)
  const first=(await snapshot(page)).objects
  assert.equal(await paste(artwork),521)
  const both=(await snapshot(page)).objects
  assert.equal(both.length,2*first.length)
  const ids=both.flatMap(o=>[o.id,...(o.paths ?? []).flatMap(p=>[p.id,...p.nodes.map(n=>n.id)])])
  assert.equal(new Set(ids).size,ids.length)
  for(const copy of [both.slice(0,first.length),both.slice(first.length)]){
    const mask=copy.find(o=>o.maskId)
    assert.equal(copy.find(o=>o.id===mask.maskId).parentId,mask.id)
    assert.equal(copy.filter(o=>o.appearance?.[0]?.gradient?.kind==="linear").length,520)
    assert.ok(copy.every(o=>!o.parentId || copy.some(p=>p.id===o.parentId)))
  }
  await canvas.focus()
  await page.keyboard.press("Control+z")
  assert.deepEqual((await snapshot(page)).objects,first)
  await canvas.focus()
  await page.keyboard.press("Control+Shift+z")
  assert.deepEqual((await snapshot(page)).objects,both)
  assert.equal(await paste(artwork.replace("red","tan")),0)
})
