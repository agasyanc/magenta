import { test } from "node:test"
import assert from "node:assert/strict"
import { cpus, arch, platform } from "node:os"
import { execFileSync } from "node:child_process"
import { readFile,writeFile } from "node:fs/promises"
import { build } from "esbuild"
import { chromium } from "playwright-core"
import { join } from "./team.mjs"

const round=n=>Math.round(n*10)/10
const mib=n=>round(n/1048576)
const median=values=>round([...values].sort((a,b)=>a-b)[Math.floor(values.length/2)])

// Only the disposable browser gets access to the editor and submission clock.
async function bundle(){
  const source=await readFile("app/javascript/application.ts","utf8")
  const code=source.replace("let renderedSession=",`
    window.probe={editor,formats:editorFormats(kit,fonts),adapter:()=>change.current().server}
    let renderedSession=`).replace("surface.flush()","surface.flush(); window.probe.submitted?.()")
  const result=await build({stdin:{contents:code,loader:"ts",resolveDir:process.cwd()+"/app/javascript"},
    plugins:[{name:"style-timings",setup(plugin){
      plugin.onLoad({filter:/\/editor\.ts$/},async({path})=>{
        const src=await readFile(path,"utf8")
        const instrumented=src.replace("const colors=changeColors","window.probe.start=performance.now(); const colors=changeColors")
          .replace("if (colors) {","if (colors) { window.probe.valid=window.probe.edited=performance.now()")
          .replace("recordCheckpoint(before,colors.content,colors)", "recordCheckpoint(before,colors.content,colors); window.probe.committed=performance.now()")
          .replace("const changed=editStyles", "window.probe.start=performance.now(); const changed=editStyles")
          .replace("if (changed) for (const page of scenes(doc))", "window.probe.edited=performance.now(); if (changed) for (const page of scenes(doc))")
          .replace("validateLibrary(doc)\n      commit(before)", "validateLibrary(doc); window.probe.valid=performance.now(); commit(before); window.probe.committed=performance.now()")
        return {contents:instrumented,loader:"ts"}
      })
    }}],
    inject:["app/javascript/files/wasm_stream.ts"],bundle:true,format:"esm",external:["fs","path"],write:false})
  return result.outputFiles[0].text
}

async function setup(shared){
  const {editor,formats,adapter}=window.probe
  const server=adapter()
  const api=server.styleLibraries()
  const [kit]=await api.list()
  const initial=await api.read(kit.id,1)
  const {id,style_id,...values}=initial.entries[0]
  const entry={id:style_id,...values}
  if(shared) entry.source={libraryId:kit.id,entryId:id,libraryName:kit.name,version:1}
  const objects=Array.from({length:10000},(_,i)=>{
    const x=(i%125)*8-500,y=Math.floor(i/125)*8-320
    return {type:"vector",pageId:"main",id:"v"+i,fill:true,
      appearance:[{kind:"fill",visible:true,blendMode:"normal",id:"fill",color:entry.light}],
      paths:[{id:"path",closed:true,nodes:[[0,0],[6,0],[6,6],[0,6]].map(([dx,dy],n)=>({id:"n"+n,p:{x:x+dx,y:y+dy}}))}],
      links:[{styleId:style_id,path:["layer","fill","color"]}]}
  })
  const name=shared?"Published":"Local"
  const source=JSON.stringify({name,id:"canvas",format:"magenta",version:20,assets:[],
    pages:[{id:"main",name:"Main 0"}],objects,library:{theme:"light",entries:[entry]}})
  const now=()=>performance.now()
  function measure(action){
    const start=now()
    const done=new Promise(resolve=>{
      window.probe.submitted=()=>{
        window.probe.submitted=null
        resolve(now()-start)
      }
    })
    action()
    const cpu=now()-start
    return done.then(frame=>({cpu,frame}))
  }
  function verify(doc,after){
    const style=doc.library.entries[0]
    if(style.light!==(after?"#abcdef":"#224466") || style.source?.version!==(shared?(after?2:1):undefined) ||
      doc.objects.length!==10000 || !doc.objects.every(item=>item.links?.[0].styleId===style.id &&
      item.appearance[0].color===(after?"rgba(171, 205, 239, 1)":"rgba(34, 68, 102, 1)")))
      throw Error("Unexpected binding or fill: "+JSON.stringify([style,doc.objects[0]]))
  }
  async function history(redo){
    const result=await measure(()=>window.dispatchEvent(new KeyboardEvent("keydown",{
      key:"z",code:"KeyZ",ctrlKey:true,shiftKey:redo,cancelable:true})))
    verify(JSON.parse(editor.packageCheckpoint().content),redo)
    return result
  }
  window.probe.cycle=async()=>({undo:await history(false),redo:await history(true)})
  const latest=await api.read(kit.id,2)
  window.probe.repeat=async i=>{
    const after=i%2===0
    await measure(()=>{
      if(!editor.styleAction(shared?{action:"connect",publication:after?latest:initial}:
        {action:"value",theme:"light",id:style_id,value:after?"#abcdef":"#224466"})) throw Error("Switch failed")
    })
    verify(JSON.parse(editor.packageCheckpoint().content),after)
  }
  let handle,round=0
  window.probe.run=async()=>{
    // Distinct page names force real revisions, avoiding identical-content writes.
    const input=formats.write({name,content:source.replace("Main 0","Main "+round)})
    const start=now()
    const text=await formats.read(input)
    const open=await measure(()=>editor.openFile(text))
    const opened=now()
    verify(JSON.parse(editor.packageCheckpoint().content),false)
    const reviewStart=now()
    const publication=shared ? await api.read(kit.id,2) : undefined
    const read=now()
    if(shared && editor.styleUsage().get(style_id)?.length!==10000) throw Error("Missing usage")
    const reviewed=now()
    const fresh=shared ? await api.read(kit.id,2) : undefined
    if(shared && JSON.stringify(publication)!==JSON.stringify(fresh)) throw Error("Changed publication")
    const applying=now()
    const update=await measure(()=>{
      if(!editor.styleAction(shared?{action:"connect",publication:fresh,selected:[id]}:
        {action:"value",theme:"light",id:style_id,value:"#abcdef"})) throw Error("Update failed")
    })
    const applied=now()
    const payload=formats.write(editor.exportFile())
    const serialized=now()
    handle=await server.write(payload,handle)
    const written=now()
    const saved=await server.read(handle)
    const received=now()
    const doc=JSON.parse(await formats.read(saved))
    if(handle.lock_version!==round || doc.pages[0].name!=="Main "+round) throw Error("Missing server revision")
    round++
    verify(doc,true)
    const {undo,redo}=await window.probe.cycle()
    const probe=window.probe
    if(!probe.committed) throw Error("Missing editor instrumentation")
    return {edit:probe.edited-probe.start,validate:probe.valid-probe.edited,commit:probe.committed-probe.valid,
      open:opened-start,openCPU:open.cpu,readPublication:read-reviewStart,usage:reviewed-read,
      recheck:applying-reviewed,update:update.frame,updateCPU:update.cpu,applyWithRead:applied-reviewed,
      save:serialized-applied,write:written-serialized,read:received-written,bytes:payload.blob.size,
      undo:undo.frame,undoCPU:undo.cpu,redo:redo.frame,redoCPU:redo.cpu}
  }
  return new Blob([source]).size
}

test("10k vector fills, local style and workspace library",{timeout:300000},async t=>{
  const code=await bundle()
  const report={environment:{cpu:cpus()[0].model,arch:arch(),os:platform()},results:{}}
  const order=process.env.LIBRARY_FIRST==="1"?[true,false]:[false,true]
  for(const shared of order){
    const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
    try {
      const errors=[]
      report.environment.chrome=browser.version()
      const system=await browser.newBrowserCDPSession()
      const {page}=await join(browser,"alex",errors,page=>page.route(/\/application[^/]*\.js(\?.*)?$/,
        route=>route.fulfill({contentType:"text/javascript",body:code})))
      const cdp=await page.context().newCDPSession(page)
      async function memory(){
        await cdp.send("HeapProfiler.collectGarbage")
        const heap=await cdp.send("Runtime.getHeapUsage")
        const {processInfo}=await system.send("SystemInfo.getProcessInfo")
        const pids=processInfo.filter(p=>p.type==="renderer").map(p=>p.id)
        const rss=platform()==="darwin" && pids.length?execFileSync("ps",["-o","rss=","-p",pids.join(",")],{encoding:"utf8"})
          .trim().split(/\s+/).reduce((a,b)=>a+Number(b),0)/1024:undefined
        return {js:mib(heap.usedSize),buffers:mib(heap.backingStorageSize),rss:rss && round(rss)}
      }
      const mode=shared?"library":"local"
      const result=report.results[mode]={samples:[],memory:{empty:await memory()}}
      result.inputBytes=await page.evaluate(setup,shared)
      for(let i=0;i<6;i++){
        const row=await page.evaluate(()=>window.probe.run())
        if(i) result.samples.push(row)
        else result.first=row
        result.memory["round"+(i+1)]=await memory()
        console.log(mode+" "+(i+1)+" "+JSON.stringify(row))
      }
      result.median=Object.fromEntries(Object.keys(result.first).map(k=>[k,median(result.samples.map(r=>r[k]))]))
      for(let i=1;i<=15;i++){
        await page.evaluate(()=>window.probe.cycle())
        if(i%5===0) result.memory["cycle"+i]=await memory()
      }
      for(let i=1;i<=15;i++){
        await page.evaluate(n=>window.probe.repeat(n),i)
        if(i%5===0) result.memory["switch"+i]=await memory()
      }
      assert.deepEqual(errors,[])
      t.diagnostic(mode+" "+JSON.stringify({median:result.median,memory:result.memory}))
      await writeFile("tmp/library-performance.json",JSON.stringify(report,null,2)+"\n")
    } finally {await browser.close()}
  }
})
