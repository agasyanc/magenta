import {svgRuntimes} from "../../app/javascript/files/svg_session"
import {difference} from "./svg_pixels"
import CanvasKitInit from "canvaskit-wasm"
import {svgMarkup} from "../../app/javascript/files/formats"
import {exportEngine} from "../../app/javascript/files/export_engine"
import {newDocument,parseDocument,serializeDocument} from "../../app/javascript/document"
import {svgDocument,svgImportAdapter,svgLimits} from "../../app/javascript/files/svg_import"
import {loadFonts} from "../../app/javascript/text"

const W=160,H=96
const svg=(body,view="0 0 160 96")=>
  `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="96" viewBox="${view}">${body}</svg>`
const ink="#2a2633"
const rect='<rect x="16" y="12" width="128" height="72"'
const path="M16 12H144V84H16Z"
const solid=`${rect} fill="${ink}"/>`
const inputs={
  control:svg(`<path fill="${ink}" d="${path}"/>`),
  compound:svg(`<path fill="${ink}" fill-rule="evenodd" d="${path} M40 24H120V72H40Z"/>`),
  nested:svg(`<g id="card" transform="translate(16 12)"><g transform="scale(2)"><rect width="64" height="36" fill="${ink}"/></g></g>`),
  viewport:svg(`<rect x="8" y="6" width="64" height="36" fill="${ink}"/>`,"0 0 80 48"),
  padding:svg(`<rect x="8" y="8" width="32" height="24" fill="${ink}"/>`),
  rounded:svg(`${rect} rx="28" fill="${ink}"/>`),
  inherited:svg(`<g fill="#e83978" opacity="0.6">${rect}/></g>`),
  stroke:svg(`<path d="M16 12L144 84" fill="none" stroke="#2158ea" stroke-width="8" stroke-linecap="round" stroke-dasharray="12 8"/>`),
  gradient:svg(`<defs><linearGradient id="g"><stop stop-color="#f22"/><stop offset="1" stop-color="#24f"/></linearGradient></defs>${rect} fill="url(#g)"/>`),
  ellipseGradient:svg(`<defs><radialGradient id="r" cx="45%" cy="35%" fx="32%" fy="48%" r="65%" gradientTransform="rotate(15 .5 .5)"><stop stop-color="red"/><stop offset="100%" stop-color="blue"/></radialGradient></defs>${rect} fill="url(#r)"/>`),
  diagonal:svg(`<defs><linearGradient id="d" x2="90%" y2="100%" gradientTransform="skewX(20)"><stop stop-color="orange"/><stop offset="100%" stop-color="purple"/></linearGradient></defs>${rect} fill="url(#d)"/>`),
  userSpace:svg(`<defs><linearGradient id="u" gradientUnits="userSpaceOnUse" x1="10" x2="70"><stop stop-color="#f00" stop-opacity=".25"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><g transform="translate(16 12) scale(2)"><rect width="64" height="36" fill="url(#u)"/></g>`),
  overlap:svg(`<g opacity=".5" fill="#8444dd"><rect x="10" y="10" width="70" height="50"/><rect x="50" y="20" width="100" height="60"/></g>`),
  css:svg(`<style>.card { fill: currentColor; stroke: orange; stroke-width: 4px }</style><g color="teal">${rect} class="card" fill="pink" style="fill-opacity:50%"/></g>`),
  clip:svg(`<defs><clipPath id="c"><circle cx="80" cy="48" r="32"/></clipPath></defs>${rect} fill="${ink}" clip-path="url(#c)"/>`),
  unitClip:svg(`<defs><clipPath id="crop" clipPathUnits="objectBoundingBox"><rect x=".25" y=".25" width=".5" height=".5"/></clipPath></defs><g transform="translate(16 12) scale(2)" clip-path="url(#crop)"><rect width="64" height="36" fill="teal"/></g>`),
  unionClip:svg(`<defs><path id="stripe" d="M0 0h24v72H0Z"/><clipPath id="bars" transform="translate(16 12)"><use href="#stripe"/><use href="#stripe" x="48"/></clipPath></defs>${rect} fill="navy" clip-path="url(#bars)"/>`),
  nestedClip:svg(`<defs><clipPath id="x"><rect x="25" width="100" height="96"/></clipPath><clipPath id="y"><rect y="30" width="160" height="40"/></clipPath></defs><g clip-path="url(#x)">${rect} fill="red" clip-path="url(#y)"/></g>`),
  reuse:svg(`<defs><g id="a">${solid}</g></defs><use href="#a"/>`),
  text:svg('<text x="20" y="60" font-size="32">Label</text>'),
  hidden:svg(`${solid}<rect display="none" width="160" height="96"/>`)
}

function examples(kit,fonts) {
  const tile=document.createElement("canvas")
  tile.width=tile.height=32
  const ctx=tile.getContext("2d")
  ctx.fillStyle="#ffcc33"
  ctx.fillRect(0,0,32,32)
  const png=tile.toDataURL()
  const image=`<image x="64" y="32" width="32" height="32" href="${png}"/>`
  const base={...newDocument(),assets:[{id:"tile",data:png.split(",")[1]}]}
  const vector={type:"vector",id:"card",fill:true,paths:[{closed:true,
    nodes:[[0,0],[160,0],[160,96],[0,96]].map(([x,y])=>({p:{x,y}}))}],
    appearance:[{kind:"fill",visible:true,blendMode:"normal",id:"paint",color:"#1489bd"}]}
  const content=[vector,{id:"photo",type:"image",assetId:"tile",center:{x:80,y:48},width:32,height:32,rotation:0},
    {id:"label",type:"text",center:{x:80,y:16},width:120,height:28,rotation:0,
      text:"Label",family:"Inter",size:18,bold:false,leading:120,tracking:0,align:"Center"}]
  const exported=objects=>svgMarkup(parseDocument(JSON.stringify({...base,objects})),kit,fonts)
  const photo=svg(`<defs><clipPath id="photo"><rect x="40" y="12" width="80" height="72"/></clipPath></defs><image x="16" y="12" width="128" height="72" preserveAspectRatio="xMidYMid slice" clip-path="url(#photo)" href="${png}"/>`)
  return {...inputs,image:svg(image),photo,mixed:svg(solid+image+'<text x="30" y="56" fill="white">Label</text>'),
    magentaPaint:exported([vector]),magentaMixed:exported(content)}
}

async function draw(ctx,blob,x=0,y=0) {
  const img=new Image()
  img.src=URL.createObjectURL(blob)
  try {
    await img.decode()
    ctx.clearRect(0,0,W,H)
    ctx.drawImage(img,x,y)
    return ctx.getImageData(0,0,W,H).data
  } finally { URL.revokeObjectURL(img.src) }
}

window.auditSVG=async function(grids){
  const {wasm,fonts:urls}=document.querySelector("canvas").dataset
  const kit=await CanvasKitInit({locateFile:()=>wasm})
  const fonts=await loadFonts(kit,urls.split(" "))
  async function read(blob){
    const result=await adapter.prepare({kind:"file",file:{name:"test.svg",blob}},
      {signal:new AbortController().signal,limits:svgLimits})
    if(result.status!=="ready") throw Error(result.message || result.status)
    return serializeDocument(svgDocument(result.plan))
  }
  const editor=document.querySelector("canvas")
  svgRuntimes.set(editor,{script:editor.dataset.svgWorker,wasm})
  const adapter=svgImportAdapter(kit,fonts,editor)
  async function paste(text){
    const result=await adapter.prepare({kind:"clipboard",mime:"image/svg+xml",text},
      {signal:new AbortController().signal,limits:svgLimits})
    if(result.status==="failed" && result.code==="empty") return []
    if(result.status!=="ready") throw Error(result.message || result.status)
    return result.plan.objects
  }
  const cases=examples(kit,fonts)
  const sheet=document.createElement("canvas")
  sheet.width=480
  sheet.height=(H+8)*Object.keys(cases).length+30
  const grid=sheet.getContext("2d")
  grid.fillStyle="#f1f0f3"
  grid.fillRect(0,0,sheet.width,sheet.height)
  grid.fillStyle="#282331"
  grid.font="bold 14px sans-serif"
  grid.fillText("Source SVG",150,20)
  grid.fillText("Imported",316,20)
  const canvas=document.createElement("canvas")
  canvas.width=W
  canvas.height=H
  const ctx=canvas.getContext("2d",{willReadFrequently:true})
  const rows=[]
  for(const [name,markup] of Object.entries(cases)){
    const blob=new Blob([markup],{type:"image/svg+xml"})
    const y=30+rows.length*(H+8)
    const source=await draw(ctx,blob)
    grid.fillText(name,10,y+52)
    grid.drawImage(canvas,150,y)
    const shapes=await paste(markup)
    const row={name,pasteShapes:shapes.length}
    rows.push(row)
    let content
    try {content=await read(blob)}
    catch(e){
      if(e.message!=="No supported SVG artwork found.") throw e
      row.error=e.message
      grid.fillText("Rejected",345,y+52)
      continue
    }
    const doc=parseDocument(content)
    row.types=doc.objects.map(o=>o.type)
    row.styled=doc.objects.filter(o=>o.appearance).length
    row.assets=doc.assets.length
    if(["ellipseGradient","gradient","diagonal","userSpace","css","overlap","stroke"].includes(name)){
      const exported=svgMarkup(doc,kit,fonts).replace("<svg ",`<svg width="${W}" height="${H}" `)
      const pixels=await draw(ctx,new Blob([exported],{type:"image/svg+xml"}))
      row.svgChangedPct=difference(source,pixels).changedPct
    }
    const engine=exportEngine(kit,fonts,doc)
    try{
      const plan=engine.prepare({kind:"page"})
      row.bounds=plan.box.to_xywh
      const png=await plan.render({format:"PNG",scale:1,quality:100})
      const actual=await draw(ctx,png,W/2+plan.box.x,H/2+plan.box.y)
      Object.assign(row,difference(source,actual))
      grid.drawImage(canvas,316,y)
    }finally{engine.dispose()}
  }
  const timings=[]
  for(const markup of grids){
    const blob=new Blob([markup],{type:"image/svg+xml"})
    const runs=[]
    for(let i=0;i<3;i++){
      const now=()=>performance.now()
      const a=now(),shapes=await paste(markup),b=now()
      serializeDocument({...newDocument(),objects:shapes})
      const n=now()
      const wire=await read(blob),c=now(),doc=parseDocument(wire),d=now()
      const ms=n=>Math.round(n*10)/10
      runs.push({shapes:shapes.filter(o=>o.type==="vector").length,objects:doc.objects.filter(o=>o.type==="vector").length,prepareMs:ms(b-a),
        serializeMs:ms(n-b),readMs:ms(c-n),reparseMs:ms(d-c),jsonBytes:new Blob([wire]).size})
    }
    timings.push({bytes:blob.size,runs})
  }
  return {rows,timings,sheet:sheet.toDataURL()}
}
