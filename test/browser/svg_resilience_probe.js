import {encodeAppearance} from "../../app/javascript/appearance"
import {paintCopies,paintRectangles,plainRect} from "../../app/javascript/render_cache"
import {straightPath,readGeometry} from "../../app/javascript/files/svg_geometry"
import {svgRuntimes} from "../../app/javascript/files/svg_session"
import {difference} from "./svg_pixels"
import CanvasKitInit from "canvaskit-wasm"
import {exportEngine} from "../../app/javascript/files/export_engine"
import {parseDocument,serializeDocument} from "../../app/javascript/document"
import {svgDocument,svgImportAdapter,svgLimits} from "../../app/javascript/files/svg_import"
import {loadFonts} from "../../app/javascript/text"

window.checkSVG=async sources=>{
  const {wasm,fonts:urls}=document.querySelector("canvas").dataset
  const kit=await CanvasKitInit({locateFile:()=>wasm})
  const fonts=await loadFonts(kit,urls.split(" "))
  const editor=document.querySelector("canvas")
  svgRuntimes.set(editor,{script:editor.dataset.svgWorker,wasm})
  const adapter=svgImportAdapter(kit,fonts,editor)
  // Compare the worker's lightweight decoder with the native path reader
  // before IDs or placement can hide a coordinate or closure mismatch.
  const transform=new DOMMatrix().translate(2.5,-5).rotate(29).scale(0.75,2)
  for(const matrix of [new DOMMatrix(),transform]){
    for(const d of ["M0 0H20v10h-20Z","m -2,5 l7,-10 H0 V1 z","M0,0 L20,4 L0 0Z",
      "M0 0L0 0","M-16777216 0 H16777216","M10,10L0,5h1V2l10,20"]){
      const simple=straightPath({d,matrix})
      const native=readGeometry(kit,{d,matrix},100).paths
      if(!simple || native.length!==1 || simple[0].closed!==native[0].closed || JSON.stringify(simple[0].nodes)!==JSON.stringify(native[0].nodes))
        throw Error("Line decoder mismatch for "+d+" "+JSON.stringify([simple,native]))
    }
  }
  for(const d of ["M0 0L.5 9","M1 2H16777217","M0 0L1 1M2 3","M0 0C0 1 1 2 3 4",
    "M0 0 2 2","L1 2","M0 0H2,,","M0 0h5zz","M0 0H1e3"]){
    if(straightPath({d})) throw Error("Expected CanvasKit fallback for "+d)
  }
  const rectangles=Array.from({length:300},(_,i)=>({
    type:"vector",fill:true,paths:readGeometry(kit,{d:`M${(i%20)*4} ${Math.floor(i/20)*4}h3v3h-3Z`},10).paths
  }))
  const visible=new Set(rectangles.filter((_,i)=>i%3))
  const surface=kit.MakeSurface(128,128)
  const paint=new kit.Paint()
  try{
    paint.setAntiAlias(true)
    const ctx=surface.getCanvas()
    ctx.scale(1.375,1.375)
    const pixels=()=>ctx.readPixels(0,0,{width:128,height:128,colorType:kit.ColorType.RGBA_8888,
      alphaType:kit.AlphaType.Premul,colorSpace:kit.ColorSpace.SRGB})
    ctx.clear(kit.TRANSPARENT)
    for(const item of visible) ctx.drawRect(plainRect(item),paint)
    const reference=pixels()
    ctx.clear(kit.TRANSPARENT)
    if(paintRectangles(ctx,[...rectangles,{type:"text"}],visible,paint)!==false || pixels().some(Boolean))
      throw Error("Mixed group was partially drawn")
    if(paintRectangles(ctx,rectangles,visible,paint)!==visible.size ||
        !reference.some(Boolean) || pixels().some((v,i)=>v!==reference[i])) throw Error("Rectangle pixels changed")
  }finally{paint.delete();surface.dispose()}
  // Compare the repeated texture with independent draws on the same GPU
  // surface, including incomplete runs and gaps from viewport culling.
  const gpuCanvas=document.createElement("canvas")
  gpuCanvas.width=512
  gpuCanvas.height=192
  const gpu=kit.MakeWebGLCanvasSurface(gpuCanvas)
  if(!gpu) throw Error("Missing WebGL canvas")
  const fill=new kit.Paint()
  try{
    fill.setAntiAlias(true)
    fill.setColor(kit.Color(42,38,51))
    const ctx=gpu.getCanvas()
    const pixels=()=>ctx.readPixels(0,0,{width:512,height:192,colorType:kit.ColorType.RGBA_8888,
      alphaType:kit.AlphaType.Premul,colorSpace:kit.ColorSpace.SRGB})
    for(const edge of ["h8","c2 2 6 2 8 0"]){
      const copies=[]
      ctx.clear(kit.TRANSPARENT)
      const shown=new Set()
      for(let i=0;i<1200;i++){
        const d=`M${(i%48)*10+2} ${Math.floor(i/48)*6+2}${edge}v4h-8Z`
        const shape={type:"vector",fill:true,paths:readGeometry(kit,{d},10).paths}
        copies.push(shape)
        if(i%79===0) continue
        shown.add(shape)
        const rect=plainRect(shape)
        if(rect) ctx.drawRect(rect,fill)
        else{
          const path=kit.Path.MakeFromSVGString(d)
          ctx.drawPath(path,fill)
          path.delete()
        }
      }
      const reference=pixels()
      ctx.clear(kit.TRANSPARENT)
      if(paintCopies(kit,ctx,copies,shown,fill).count!==shown.size) throw Error("Missing repeat batch")
      const actual=pixels()
      const differences=actual.reduce((n,v,i)=>n+Number(v!==reference[i]),0)
      if(differences || !actual.some(Boolean)) throw Error(edge+" GPU byte differences "+differences)
      ctx.save()
      ctx.scale(1.25,1.25)
      if(paintCopies(kit,ctx,copies,shown,fill)!==false) throw Error("Scaled repeat batch")
      ctx.restore()
      copies.at(-1).paths[0].nodes[2].radius=1
      if(paintCopies(kit,ctx,copies,shown,fill)!==false) throw Error("Edited repeat batch")
    }
  }finally{fill.delete();gpu.dispose()}
  const svg=body=>`<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`
  const rect='<rect width="8" height="8"/>'
  const tile=document.createElement("canvas")
  tile.width=tile.height=8
  const image=`<image href="${tile.toDataURL()}"/>`
  async function check(text,expected,limits={},cancel){
    const controller=new AbortController()
    if(cancel==="before") controller.abort()
    const result=await adapter.prepare({kind:"file",file:{name:"test.svg",blob:new Blob([text])}},
      {signal:controller.signal,limits:{...svgLimits,...limits},progress(stage){if(stage===cancel) controller.abort()}})
    if((result.code??result.status)!==expected)
      throw Error(`Expected ${expected}, got ${result.code??result.status} for ${text.slice(0,100)} ${JSON.stringify(limits)}`)
    return result.plan
  }
  const painted=svg(`<defs>
    <linearGradient id="l" gradientTransform="rotate(18 .5 .5)">
      <stop stop-color="#f00"/><stop offset="1" stop-color="#03f" stop-opacity=".6"/>
    </linearGradient>
    <radialGradient id="r" href="#l" fx="35%" fy="42%" gradientTransform="skewX(20)"/>
    </defs><g transform="translate(30 12) scale(2 3)" fill-opacity="72%" stroke-opacity=".45"
      stroke-width="2" stroke-linecap="round" stroke-dasharray="3 4" stroke-dashoffset="-2">
      <path d="M1 1 C4 23 10 -11 17 2 L9 12 Z" fill="url(#r)" stroke="url(#l)"/>
      <path d="M2 5 Q6 21 12 3 Z" fill="url(#l)" stroke="url(#r)" vector-effect="non-scaling-stroke"/>
    </g>`)
  const threaded=await check(painted,"ready")
  const local=await svgImportAdapter(kit,fonts).prepare({kind:"file",file:{name:"test.svg",blob:new Blob([painted])}},
    {signal:new AbortController().signal,limits:svgLimits,progress(){}})
  function paints(plan){
    const stacks=plan.objects.filter(o=>o.type==="vector").map(o=>encodeAppearance(o.appearance))
    if(stacks.length!==2 || stacks.some(stack=>stack.length!==2)) throw Error("Missing gradient layers")
    return JSON.stringify(stacks)
  }
  if(local.status!=="ready" || paints(threaded)!==paints(local.plan)) throw Error("Worker gradient or stroke mismatch")
  // No main-thread XML parser is allowed on the editor import path.
  const nativeParse=DOMParser.prototype.parseFromString
  DOMParser.prototype.parseFromString=()=>{throw Error("Unexpected DOMParser fallback")}
  try {
    const linked=await check(svg(`<defs><path id="source" d="M1 2L3 4"/></defs>
      <use xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="#source"/>
      <text x="10" y="12">A&amp;B<![CDATA[<C>]]></text>`),"ready")
    if(!linked.objects.some(item=>item.type==="vector") ||
       !linked.objects.some(item=>item.type==="text" && item.text==="A&B<C>")) throw Error("XML namespaces or character data lost")
    await check("<svg>"+rect.repeat(1000)+"</bad>","malformed")
    await check(svg('<path d="M0 0" d="M1 1"/>'),"malformed")
    await check(svg('<g id="dup"/>'+rect.repeat(1000)+'<g id="dup"/>'),"malformed")
    await check(svg('<use xlink:href="#unbound"/>'),"malformed")
    const controller=new AbortController()
    const result=await adapter.prepare({kind:"file",file:{name:"cancel.svg",blob:new Blob([svg(rect.repeat(4000))])}},
      {signal:controller.signal,limits:svgLimits,progress(stage,count){if(stage==="xml" && count>0) controller.abort()}})
    if(result.status!=="cancelled") throw Error("XML cancellation failed")
    await check(svg(rect),"ready")
  }finally{DOMParser.prototype.parseFromString=nativeParse}
  await check("<svg>","malformed")
  await check('<svg xmlns="urn:other"/>',"malformed")
  await check('<!DOCTYPE svg [<!ENTITY title "Test">]>'+svg(rect),"malformed")
  await check(svg(""),"empty")
  await check(svg('<use id="a" href="#a"/>'),"cycle")
  await check(svg(rect+'<image href="data:image/png;base64,AAAA"/>'),"asset")
  await check(svg(rect),"limit",{inputBytes:8})
  await check(svg("<g><g>"+rect+"</g></g>"),"limit",{depth:2})
  await check(svg('<defs><g id="a">'+rect.repeat(3)+'</g></defs>'+'<use href="#a"/>'.repeat(4)),"limit",{expandedElements:11})
  await check(svg('<path d="M1 1 2 2 3 3 4 4"/>'),"limit",{pathCommands:2})
  // Limits must survive worker batch boundaries.
  await check(svg(rect.repeat(600)),"limit",{pathCommands:2999})
  const exact=await check(svg(rect.repeat(600)),"ready",{pathCommands:3000})
  if(exact.objects.length!==600) throw Error("Missing geometry batch")
  // Cross a batch boundary inside a referenced group, then force a
  // bounds-dependent clip, a nested clip and an empty structural batch.
  const boundary=svg(`<defs>
    <clipPath id="crop" clipPathUnits="objectBoundingBox"><rect width=".5" height="1"/></clipPath>
    <clipPath id="cut"><path d="M1 1L4 2L5 6Z"/></clipPath>
    <g id="unit">${rect.repeat(260)}<rect x="12" width="8" height="8"/></g>
    </defs><g clip-path="url(#cut)"><use href="#unit" clip-path="url(#crop)"/></g>
    ${"<g/>".repeat(300)}<path d="M1 1 L2 2"/>`)
  const assembled=await check(boundary,"ready")
  const masks=assembled.objects.filter(o=>o.maskId).map(o=>assembled.objects.find(m=>m.id===o.maskId))
  if(masks.length!==2 || masks.some(o=>o?.type!=="vector" || !o.fill) ||
     Math.max(...masks[1].paths[0].nodes.map(n=>n.p.x))!==10 ||
     assembled.objects.at(-1).parentId || assembled.objects.filter(o=>o.type==="vector").length!==264)
    throw Error("Object bounds or mask order changed across worker batches")
  await check(svg(rect.repeat(300)+'<use id="loop" href="#loop"/>'),"cycle")
  await check(svg(image),"limit",{originalBytes:1})
  await check(svg(image),"limit",{decodedPixels:63})
  for(const stage of ["before","read","resolve","convert","validate"]) await check(svg(rect.repeat(600)),"cancelled",{},stage)
  const mixed=await check(svg(`<style>@import "https://invalid.example/a.css";</style>
    <script>window.svgRan=true</script><foreignObject/><use href="https://invalid.example/a.svg#shape"/>
    <image href="https://invalid.example/a.png"/><g fill="url(https://invalid.example/p.svg)">${rect}</g>`),"ready")
  if(window.svgRan || mixed.assets.length || mixed.objects.filter(o=>o.type==="vector").length!==1 ||
      !mixed.warnings.length) throw Error("Unexpected active or remote SVG content")
  const rows=[]
  for(const text of sources){
    const plan=await check(text,"ready")
    const doc=parseDocument(serializeDocument(svgDocument(plan)))
    const ids=new Set(doc.objects.map(o=>o.id))
    if(ids.size!==doc.objects.length || doc.objects.some(o=>o.parentId && !ids.has(o.parentId) || o.maskId && !ids.has(o.maskId)))
      throw Error("Broken hierarchy")
    const engine=exportEngine(kit,fonts,doc)
    try{
      const page=engine.prepare({kind:"page"})
      const scale=rows.length===0 ? 1 : 512/Math.max(page.box.width,page.box.height)
      const png=await page.render({format:"PNG",scale,quality:100})
      const bitmap=await createImageBitmap(png)
      tile.width=bitmap.width
      tile.height=bitmap.height
      const ctx=tile.getContext("2d",{willReadFrequently:true})
      ctx.drawImage(bitmap,0,0)
      bitmap.close()
      const data=ctx.getImageData(0,0,tile.width,tile.height).data
      let pixels=0
      for(let i=3;i<data.length;i+=4) if(data[i]) pixels++
      // Only rasterize trusted repository fixtures, never the malformed cases.
      const source=new Image()
      const sized=text.replace("<svg ",`<svg width="${tile.width}" height="${tile.height}" `)
      source.src=URL.createObjectURL(new Blob([sized],{type:"image/svg+xml"}))
      try{
        await source.decode()
        ctx.clearRect(0,0,tile.width,tile.height)
        ctx.drawImage(source,0,0)
      }finally{URL.revokeObjectURL(source.src)}
      const original=ctx.getImageData(0,0,tile.width,tile.height).data
      rows.push({...difference(original,data),bytes:new Blob([text]).size,vectors:doc.objects.filter(o=>o.type==="vector").length,
        objects:doc.objects.length,pixels,warnings:plan.warnings.map(w=>w.feature+" x"+w.count).join(", ")})
    }finally{engine.dispose()}
  }
  return rows
}
