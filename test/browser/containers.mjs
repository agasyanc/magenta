import assert from "node:assert/strict"
import { execFileSync,execFile } from "node:child_process"
import { promisify } from "node:util"
import { join } from "node:path"
import { readFile,writeFile } from "node:fs/promises"
import { build } from "esbuild"
import { pack,unpack } from "../../script/prototypes/container.mjs"

import { streamPackage } from "../../script/prototypes/stream.mjs"

const run=promisify(execFile)
const root=join(process.env.CHECK_PROFILE,"..")
const mib=bytes=>Math.round(bytes/1048576*100)/100

// Instrument only the disposable browser's bundle. The final comparison
// times the file controller. Prototype runs inject their own snapshot reader.
export async function bundle(final=false) {
  const built=await build({entryPoints:["app/javascript/application.ts"],write:false,
    bundle:true,format:"esm",external:["fs","path"],plugins:[{
      name:"container-probe",setup(plugin){
        if(final) plugin.onLoad({filter:/\/navigation_preview\.ts$/},async({path})=>{
          const code=await readFile(path,"utf8")
          return {loader:"ts",contents:code.replace("const pixels=target.readPixels",`
            const readStart=performance.now()
            const pixels=target.readPixels`).replace("if (pixels instanceof Uint8Array) return pixels",`
            window.probe.stats.readback=performance.now()-readStart
            if (pixels instanceof Uint8Array) return pixels`)}
        })
        if(final) plugin.onLoad({filter:/\/thumbnail\.ts$/},async({path})=>{
          const code=await readFile(path,"utf8")
          return {loader:"ts",contents:code.replace("const draw=painter(visible)",`
            window.probe.stats.painted=visible.length
            const draw=painter(visible)`).replace("if(source && encode)",`if(source){window.probe.stats.tiles=true;window.probe.stats.painted=0} if(source && encode)`)}
        })
        if(final) plugin.onLoad({filter:/\/(files|packages)\.ts$/},async({path})=>{
          let code=await readFile(path,"utf8")
          if(path.endsWith("/files.ts")){
            code=code.replace("  function openLocal(file:File){",`  Object.assign(window.probe,{openLocal,download,downloadPackage})
              function openLocal(file:File){`)
          } else {
            code=code.replace("const {content,assets}=await session.read(file)",`
              const {content,assets}=await session.read(file)
              window.probe.stats.readAt=performance.now()`)
              .replace("const thumbnail=await editor.packageThumbnail(snapshot,signal,update,session.encode)",`
                const start=performance.now()
                const thumbnail=await editor.packageThumbnail(snapshot,signal,update,async pixels=>{
                  const before=performance.now()
                  const png=await session.encode(pixels)
                  window.probe.stats.encode=performance.now()-before
                  if(window.probe.verify) window.probe.verify(pixels,png)
                  return png
                })
                window.probe.stats.preview=performance.now()-start`)
              .replace("const {file}=await session.save(snapshot,{name,rename:name!==snapshot.name,thumbnail},snapshot)",`
                const dispatch=performance.now()
                const task=session.save(snapshot,{name,rename:name!==snapshot.name,thumbnail},snapshot)
                const posted=performance.now()
                const {file,indexed,sent,objectsSent}=await task
                Object.assign(window.probe.stats,{indexed,sent,objectsSent,dispatch:posted-dispatch,worker:performance.now()-posted})`)
          }
          return {loader:"ts",contents:code}
        })
        plugin.onLoad({filter:/\/editor\.ts$/},async({path})=>{
          let code=await readFile(path,"utf8")
          function patch(before,after) {
            assert.equal(code.split(before).length,2,before)
            code=code.replace(before,after)
          }
          if(!final) patch("function openFile(content: string)","function openFile(content: string,resources?:ImageAsset[])")
          if(!final) patch("const next = parseDocument(content)","const next = parseDocument(content,resources)")
          patch("  function exportFile() {",`  attach({openFile,exportFile,sharedReady,document:()=>doc,
            packageCheckpoint,
            verify(pixels,png){
              const info={width:480,height:300,alphaType:kit.AlphaType.Unpremul,colorType:kit.ColorType.RGBA_8888,colorSpace:kit.ColorSpace.SRGB}
              const surface=kit.MakeSurface(480,300)
              const decode=data=>{
                const image=kit.MakeImageFromEncoded(data)
                try{return image.readPixels(0,0,info)} finally {image.delete()}
              }
              try{
                if(!surface.getCanvas().writePixels(pixels,480,300,0,0,info.alphaType,info.colorType,info.colorSpace)) return
                surface.flush()
                const image=surface.makeImageSnapshot()
                try{
                  const old=decode(image.encodeToBytes(kit.ImageFormat.PNG)),current=decode(png)
                  window.probe.stats.samePixels=old.length===current.length && old.every((v,i)=>v===current[i])
                } finally {image.delete()}
              } finally {surface.dispose()}
            },
            checkpoint:()=>{
              if(!sharedReady() || !checkpoint) throw Error("No committed checkpoint")
              return {session,content:checkpoint}
            },
            edit:(asset)=>{
              const previous=save(true)
              if(asset){
                cache.get(asset)
                doc.assets=[asset,...doc.assets.slice(1)]
              } else {
                const image=doc.objects.find(o=>o.type==="image")
                if(image) {
                  blocks.add(image)
                  image.center=image.center.add(new Point(3,0))
                }
                else {
                  active=doc.objects.find(o=>o.type==="vector")
                  const node=active.paths[0].nodes[0]
                  node.p=node.p.add(new Point(3,0))
                }
              }
              commit(previous)
            },
            parts:()=>({content:snapshotContent(doc),assets:doc.assets})},canvas,refresh)
          function exportFile() {`)
          if(final) return {loader:"ts",contents:'import {attach} from "../../test/browser/package_probe.mjs"\n'+code}
          return {loader:"ts",contents:'import {attach} from "../../test/browser/container_probe.mjs"\n'+code}
        })
      }
    }]})
  return built.outputFiles[0].text
}

export async function measure(page,system,cdp,action,argument) {
  await cdp.send("HeapProfiler.collectGarbage")
  const {processInfo}=await system.send("SystemInfo.getProcessInfo")
  const ids=processInfo.filter(p=>p.type==="renderer").map(p=>p.id)
  async function sample(){
    const [heap,rss]=await Promise.all([cdp.send("Runtime.getHeapUsage"),
      process.platform==="darwin" && ids.length ? run("ps",["-o","rss=","-p",ids.join(",")]) : null])
    return {heap:mib(heap.usedSize),buffers:mib(heap.backingStorageSize),
      ...(rss && {rss:mib(rss.stdout.trim().split(/\s+/).reduce((a,b)=>a+Number(b),0)*1024)})}
  }
  const before=await sample()
  const peak={...before}
  let done=false,samples=0
  const polling=(async()=>{
    do {
      const current=await sample()
      for(const key of Object.keys(peak)) peak[key]=Math.max(peak[key],current[key])
      samples++
      if(!done) await new Promise(resolve=>setTimeout(resolve,25))
    } while(!done)
  })()
  let timing
  try { timing=await page.evaluate(([op,z])=>window.probe[op](z),[action,argument]) }
  finally { done=true;await polling }
  const after=await sample()
  for(const key of Object.keys(peak)) peak[key]=Math.max(peak[key],after[key])
  await cdp.send("HeapProfiler.collectGarbage")
  return {...timing,before,peak,samples:samples+2,retained:await sample()}
}

export async function fixtures(page,scene,uniqueScene){
  const photo=execFileSync("ruby",["-r","./script/storage_benchmark","-e","STDOUT.binmode.write(StorageBenchmark.image)"],{maxBuffer:12*1024*1024})
  const photo64=photo.toString("base64")
  const image={id:"image",data:photo64}
  const icons=await uniqueScene(page,6000)
  return [
    ["bloom",JSON.parse(await readFile("examples/bloom.magenta","utf8"))],
    ["photo",scene("photo",1,"image",[image])],
    ["references",scene("references",128,"image",[image])],
    ["duplicate",scene("duplicate",2,"image",[image,{id:"copy",data:photo64}])],
    ["distinct",scene("distinct",icons.assets.length,"image",icons.assets)],
    ["mixed",icons]
  ]
}

export async function compareContainers({browser,system,environment,url,page,scene,uniqueScene}){
  if(process.env.CHECK_PACKAGES==="1"){
    const {benchmark}=await import("./package_benchmark.mjs")
    return benchmark({browser,system,environment,url,page,scene,uniqueScene})
  }
  const indexed=process.env.CHECK_INDEXED==="1"
  const incremental=indexed || process.env.CHECK_INCREMENTAL==="1"
  const session=incremental || process.env.CHECK_SESSION==="1"
  const compression=session || process.env.CHECK_COMPRESSION==="1"
  const persistent=session && (await build({entryPoints:["script/prototypes/session_worker.mjs"],
    bundle:true,write:false,format:"iife"})).outputFiles[0].text
  const levels=session ? [1] : compression ? [0,1,6,9] : []
  const target=indexed ? "indexed" : incremental ? "incremental" : session ? "session" : compression ? "compression" : "containers"
  const worker=compression && (await build({entryPoints:["script/prototypes/pack_worker.mjs"],
    bundle:true,write:false,format:"iife"})).outputFiles[0].text
  const script=await bundle()
  const cases=await fixtures(page,scene,uniqueScene)
  await page.context().close()
  const report={environment,units:{time:"ms",memory:"MiB",size:"bytes"},scenes:[]}
  for(const [name,doc] of cases){
    const json=JSON.stringify(doc)
    const content=JSON.stringify({...doc,assets:[]})
    const zip=pack(content,doc.assets)
    assert.deepEqual(unpack(zip),{content,assets:doc.assets})
    const row={name,objects:doc.objects.length,assets:doc.assets.length,originals:new Set(doc.assets.map(a=>a.data)).size,
      inputBytes:{json:Buffer.byteLength(json),zip:zip.length},trials:[]}
    report.scenes.push(row)
    for(const [key,data] of [["json",json],["zip",zip]]) await writeFile(join(root,name+"."+key),data)
    const formats=session ? [] : ["json","zip"]
    for(const level of levels){
      const key="worker"+level
      const chunks=[]
      const stats=await streamPackage({content,assets:doc.assets},level,{write:data=>chunks.push(Buffer.from(data))})
      const input=Buffer.concat(chunks)
      assert.deepEqual(unpack(input),{content,assets:doc.assets})
      await writeFile(join(root,name+"."+key),input)
      row.inputBytes[key]=stats.bytes
      formats.push(key)
    }
    if(session) formats.push("session")
    if(incremental) formats.splice(0,1,"incremental")
    if(indexed) formats[1]="indexed"
    const hashes={}
    let expected
    for(let i=0;i<3;i++) {
      const offset=(report.scenes.length-1+2*i)%formats.length
      const order=compression && !session ? formats.slice(offset).concat(formats.slice(0,offset)) :
        (i+report.scenes.length)%2 ? formats : formats.slice().reverse()
      for(const format of order) {
        const tab=await browser.newPage({viewport:environment.viewport,deviceScaleFactor:1})
        try {
          const errors=[]
          tab.on("pageerror",e=>{errors.push(e.message);console.error(e.message.slice(0,200))})
          await tab.route(/\/assets\/application[^/]*\.js(\?.*)?$/,route=>route.fulfill({contentType:"text/javascript",body:script}))
          if(worker) await tab.route("**/benchmark-pack.js",route=>route.fulfill({contentType:"text/javascript",body:worker}))
          if(persistent) await tab.route("**/benchmark-session.js",route=>route.fulfill({contentType:"text/javascript",body:persistent}))
          await tab.goto(url+"?canvas&renderStats")
          await tab.waitForFunction(()=>window.probe && document.querySelector("#reset").textContent.includes("%"),null,{timeout:15000})
          const persistentMode=incremental || format==="session"
          const startup=await tab.evaluate(active=>window.probe.init(active),persistentMode)
          await tab.locator("#benchmark-file").setInputFiles(join(root,name+"."+(persistentMode ? "worker1" : format)))
          const cdp=await tab.context().newCDPSession(tab)
          const open=await measure(tab,system,cdp,"open",format!=="json")
          const save=await measure(tab,system,cdp,"save",format)
          const hash=await tab.evaluate(z=>window.probe.verify(z),format!=="json")
          expected??=hash
          assert.equal(hash,expected)
          const edits={}
          let repeat
          if(session){
            repeat=await measure(tab,system,cdp,"save",format)
            assert.equal(repeat.bytes,save.bytes)
            assert.equal(await tab.evaluate(()=>window.probe.verify(true)),expected)
            if(persistentMode) assert.equal(repeat.sent,0)
            if(incremental){
              const partial=indexed || format==="incremental"
              assert.equal(save.objectsSent,row.objects)
              assert.equal(repeat.objectsSent,partial ? 0 : row.objects)
              assert.equal(repeat.resourcesSent,partial ? 0 : row.assets)
              for(const kind of row.assets ? ["move","replace"] : ["move"]){
                await tab.evaluate(k=>window.probe.edit(k),kind)
                const result=await measure(tab,system,cdp,"save",format)
                if(kind==="move") assert.equal(result.indexed,format==="indexed")
                const digest=await tab.evaluate(()=>window.probe.verify(true))
                hashes[kind]??=digest
                assert.equal(digest,hashes[kind])
                assert.notEqual(digest,kind==="move" ? expected : hashes.move)
                assert.equal(result.objectsSent,partial ? Number(kind==="move") : row.objects)
                assert.equal(result.resourcesSent,partial ? Number(kind==="replace") : row.assets)
                assert.equal(result.sent>0,kind==="replace")
                edits[kind]=result
              }
            }
            await tab.evaluate(()=>window.probe.close())
          }
          assert.deepEqual(errors,[])
          row.trials.push({format,run:i+1,open,save,...(session && {startup,repeat}),...edits})
          console.log(name,i+1,format,Math.round(open.ms),Math.round(save.ms),save.bytes)
          await writeFile("tmp/performance-"+target+".json",JSON.stringify(report,(_,v)=>
            typeof v==="number" ? Math.round(v*100)/100 : v,2)+"\n")
        } finally { await tab.context().close() }
      }
    }
  }
}
