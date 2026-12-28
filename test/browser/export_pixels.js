import { exportRuntime } from "../../app/javascript/files/export_runtime"
import { Point } from "@agasyanc/palka/geometry"
import CanvasKitInit from "canvaskit-wasm"
import { Camera } from "@agasyanc/palka/camera"
import { createEditor } from "../../app/javascript/editor"
import { loadFonts } from "../../app/javascript/text"
import { newDocument, serializeDocument } from "../../app/javascript/document"
import { svgImportAdapter, svgLimits } from "../../app/javascript/files/svg_import"
import { svgRuntimes } from "../../app/javascript/files/svg_session"

async function importedPaint(kit,fonts,canvas) {
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="192">
    <defs><radialGradient id="r" fx="35%" fy="42%" gradientTransform="skewX(14) scale(.9 .8)">
      <stop stop-color="#f3689c"/><stop offset="1" stop-color="#5037c7"/>
    </radialGradient></defs>
    <rect x="40" y="40" width="240" height="112" opacity=".7"
      fill="url(#r)" stroke="#452984" stroke-width="8"/>
  </svg>`
  svgRuntimes.set(canvas,{script:canvas.dataset.svgWorker,wasm:canvas.dataset.wasm})
  const result=await svgImportAdapter(kit,fonts,canvas).prepare(
    {kind:"file",file:{name:"paint.svg",blob:new Blob([svg])}},
    {signal:new AbortController().signal,limits:svgLimits,progress(){}})
  if (result.status!=="ready") throw Error("SVG import failed")
  const doc=newDocument()
  doc.objects=result.plan.objects
  const {objects}=JSON.parse(serializeDocument(doc))
  const gradient=objects[0].appearance.find(layer=>layer.gradient)?.gradient
  if (objects[0].compositeOpacity!==.7 || !gradient?.focal || !gradient.transform)
    throw Error("Missing SVG paint properties")
  return objects.map(item=>({...item,parentId:"frame"}))
}

function scenes(imported) {
  const block=(id,x,y,width,height,parentId="frame")=>({id,name:id,center:{x,y},width,height,parentId,rotation:0})
  const frame={...block("frame",160,96,320,192,null),parentId:undefined,type:"frame",clip:true,color:"#00000000"}
  const fill=color=>({kind:"fill",visible:true,blendMode:"normal",id:"fill",color})
  const effect=type=>({kind:"effect",id:type,visible:true,type,color:"#340961b0",x:6,y:8,blur:10})
  const rect=(id,x,y,w,h,parentId="frame",...appearance)=>({type:"vector",id,parentId,fill:true,appearance,
    paths:[{closed:true,nodes:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([x,y])=>({p:{x,y}}))}]})
  const group=(...args)=>({...block(...args),type:"group"})
  const mask=(id,x,inverted)=>[
    {...group(id,x+60,96,120,128),maskId:id+"clip",maskInverted:inverted || undefined},
    rect(id+"clip",x+24,56,72,80,id,fill("#000000b0"),effect("blur")),
    rect(id+"ink",x,32,120,128,id,fill("#1560e5"))]
  const tile=document.createElement("canvas")
  tile.width=tile.height=64
  const ctx=tile.getContext("2d")
  ctx.fillStyle="#f84480"
  ctx.fillRect(0,0,64,64)
  ctx.fillStyle="#ffcb44"
  ctx.beginPath()
  ctx.arc(32,32,22,0,Math.PI*2)
  ctx.fill()
  const assets=[{id:"tile",data:tile.toDataURL().split(",")[1]}]
  const texture={kind:"image",asset:"tile",fit:"cover",transform:{a:1,b:0,c:0,d:1,tx:0,ty:0}}
  const tween=(path,a,b)=>({path,keys:[{time:0,value:a,easing:"linear"},{time:2,value:b}]})
  const cases={
    curves:[{...rect("curve",32,28,256,136,"frame",
        {...fill(undefined),gradient:{kind:"linear",start:{x:0,y:0},end:{x:1,y:1},
          stops:[{id:"a",offset:0,color:"#ff3585"},{id:"b",offset:1,color:"#613ad8"}]}},
        {...fill("#1e3048"),kind:"stroke",id:"line",width:4},effect("shadow")),
      paths:[{closed:true,nodes:[
        {p:{x:32,y:96},left:{x:0,y:88},right:{x:0,y:-88}},
        {p:{x:288,y:96},left:{x:0,y:-88},right:{x:0,y:88}}]}]}],
    effects:[rect("shadow",16,24,112,56,"frame",fill("#ec5080"),effect("shadow")),
      rect("inner",176,24,112,56,"frame",fill("#f2c349"),effect("inner")),
      rect("soft",16,116,112,56,"frame",fill("#00876b"),effect("blur")),
      rect("stack",176,108,112,56,"frame",fill("#6c60dd"),effect("inner"),effect("shadow"),effect("blur"))],
    masks:[...mask("normal",20,false),...mask("inverse",180,true)],
    detail:[{...group("master",400,60,64,64),parentId:undefined,component:true},
      rect("tile-fill",368,28,64,64,"master",{...fill(undefined),texture}),
      {...group("badge",500,60,64,64),parentId:undefined,component:true},
      {...group("slot",500,60,64,64,"badge"),instanceOf:"master"},
      {...group("copy",88,68,96,96),instanceOf:"badge"},
      {...block("pic",232,68,96,72),type:"image",assetId:"tile",rotation:.2},
      {...block("title",160,150,240,40),type:"text",text:"Magenta",family:"Inter",size:32,bold:true,leading:120,tracking:0,align:"Center"}],
    motion:[{...frame,...block("inner",144,96,224,112),timeline:{duration:2,fps:30,loop:false},
        tracks:[tween(["transform","x"],0,32),tween(["timeRemap"],2,0)]},
      {...rect("moving",16,64,80,64,"inner",fill("#0084b2")),
        tracks:[tween(["transform","x"],0,192),tween(["transform","opacity"],1,.5)]}]
  }
  cases.imported=imported
  return Object.entries(cases).map(([name,items])=>({format:"magenta",version:name==="imported"?35:22,id:name,name,assets,pages:[{id:"page",name:"Page"}],objects:[frame,...items].map(item=>({...item,pageId:"page"}))}))
}

function region(pixels,w,x,y,width,height) {
  let mass=0,cx=0,cy=0
  for (let j=y;j<y+height;j++) for (let i=x;i<x+width;i++) {
    const a=pixels[4*(j*w+i)+3]
    mass+=a
    cx+=a*i
    cy+=a*j
  }
  return {mass,cx:cx/mass,cy:cy/mass}
}

async function compare(blob,ref,w,h,format,scene,sheet,row,kit) {
  const image=new Image()
  image.src=URL.createObjectURL(blob)
  try {
    await image.decode()
    if (image.naturalWidth!==w || image.naturalHeight!==h) throw Error("Incorrect dimensions")
    const ctx=new OffscreenCanvas(w,h).getContext("2d")
    ctx.drawImage(image,0,0)
    // Read lossless samples before the browser canvas rounds translucent
    // pixels through a second premultiply/unpremultiply conversion.
    let actual
    if (format==="PNG") {
      const decoded=kit.MakeImageFromEncoded(new Uint8Array(await blob.arrayBuffer()))
      try {
        actual=decoded.readPixels(0,0,{width:w,height:h,colorType:kit.ColorType.RGBA_8888,
          alphaType:kit.AlphaType.Unpremul,colorSpace:kit.ColorSpace.SRGB})
      } finally { decoded.delete() }
    } else actual=ctx.getImageData(0,0,w,h).data
    if (sheet) {
      if (format==="PNG") {
        sheet.fillText(scene==="motion" ? "t = "+(row-4)+" s" : scene,60,40+row*h+h/2)
        const source=new OffscreenCanvas(w,h)
        source.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(ref),w,h),0,0)
        sheet.drawImage(source,120,40+row*h)
      }
      sheet.drawImage(image,120+["","PNG","SVG","JPEG","WebP"].indexOf(format)*w,40+row*h)
    }
    const regions=[]
    if (scene==="detail" && format!=="JPEG") {
      const split=h*2/3
      for (const rect of [[0,0,w/2,split],[w/2,0,w/2,split],[0,split,w,h-split]]) {
        const a=region(ref,w,...rect),b=region(actual,w,...rect)
        regions.push({offset:+Math.hypot(a.cx-b.cx,a.cy-b.cy).toFixed(3),ratio:+(b.mass/a.mass).toFixed(3)})
      }
    }
    let rgb=0,maxAlpha=0,alpha=0,outliers=0,ink=0
    for (let i=0;i<ref.length;i+=4) {
      const a=ref[i+3],b=actual[i+3]
      ink+=a
      const diff=Math.abs((format==="JPEG"?255:a)-b)
      alpha+=diff
      maxAlpha=Math.max(maxAlpha,diff)
      let max=diff
      for (let j=i;j<i+3;j++) {
        const expected=ref[j]*a/255+(format==="JPEG"?255-a:0)
        const delta=Math.abs(expected-actual[j]*b/255)
        rgb+=delta
        max=Math.max(max,delta)
      }
      if (max>32) outliers++
    }
    const mean=n=>Math.round(n/(w*h)*10000)/10000
    return {regions,maxAlpha,rgb:mean(rgb/3),alpha:mean(alpha),percent:mean(100*outliers),coverage:mean(ink/255)}
  } finally { URL.revokeObjectURL(image.src) }
}

async function run() {
  const canvas=document.querySelector("canvas")
  const runtime=await exportRuntime(canvas)
  const kit=await CanvasKitInit({locateFile:()=>runtime.wasm})
  const fonts=await loadFonts(kit,runtime.fonts)
  const camera=new Camera()
  const editor=createEditor(kit,camera,canvas,()=>{},fonts)
  const rows=[]
  const sheet=document.createElement("canvas")
  sheet.width=120+320*5
  sheet.height=40+192*8
  const grid=sheet.getContext("2d")
  grid.fillStyle="#f1f0f3"
  grid.fillRect(0,0,sheet.width,sheet.height)
  grid.font="bold 16px system-ui"
  grid.fillStyle="#343140"
  grid.textAlign="center"
  for (const [i,label] of ["Editor · 1×","PNG","SVG","JPEG · 90%","WebP · 85%"].entries()) {
    grid.fillText(label,280+320*i,26)
  }
  let row=0
  for (const doc of scenes(await importedPaint(kit,fonts,canvas))) {
    editor.openFile(JSON.stringify(doc))
    camera.set(1,new Point(0,0))
    editor.animation.startPreview()
    for (const time of doc.name==="motion"?[0,1,2]:[0]) for (const scale of [.5,1,2,3]) {
      const w=320*scale,h=192*scale
      const surface=kit.MakeSurface(w,h)
      const ctx=surface.getCanvas()
      ctx.clear(kit.TRANSPARENT)
      editor.draw(ctx,scale,time)
      surface.flush()
      const ref=ctx.readPixels(0,0,{width:w,height:h,colorType:kit.ColorType.RGBA_8888,
        alphaType:kit.AlphaType.Unpremul,colorSpace:kit.ColorSpace.SRGB})
      surface.dispose()
      if (doc.name==="motion") {
        const {cx,cy,mass}=region(ref,w,0,0,w,h)
        const x=[232,168,96][time],width=[48,80,64][time],alpha=[128,191,255][time]
        if (Math.abs(cx+.5-x*scale)>.01 || Math.abs(cy+.5-96*scale)>.01 ||
          Math.abs(mass/(64*width*scale*scale)-alpha)>1) throw Error("Unexpected playhead sample "+time)
      }
      const session=editor.prepareExport(doc.name)
      try {
        const plan=await session.prepare(session.areas.find(a=>a.target.id==="frame"))
        for (const format of ["PNG","JPEG","WebP","SVG"]) {
          const blob=await plan.render({format,scale,quality:format==="JPEG"?90:85})
          rows.push({scene:doc.name,time,scale,format,...await compare(blob,ref,w,h,format,doc.name,scale===1 && grid,row,kit)})
        }
      } finally { session.dispose() }
      if (scale===1) row++
    }
    editor.animation.endPreview()
  }
  return {rows,sheet:sheet.toDataURL().split(",")[1]}
}
window.compareExports=run
