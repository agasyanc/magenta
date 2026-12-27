import { join } from "node:path"
import { readFile,writeFile } from "node:fs/promises"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { unzipSync,strFromU8 } from "fflate"
import { bundle,fixtures,measure } from "./containers.mjs"

const hash=bytes=>createHash("sha256").update(bytes).digest("hex")
const root=join(process.env.CHECK_PROFILE,"..")
async function inspect(file,zip,row){
  const bytes=await readFile(await file.path())
  const entries=zip && unzipSync(bytes)
  const doc=JSON.parse(zip ? strFromU8(entries["document.json"]) : bytes)
  let previewBytes
  if(zip){
    const {resources}=JSON.parse(strFromU8(entries["manifest.json"]))
    assert.equal(new Set(resources.map(r=>r.path)).size,row.originals)
    doc.assets=resources.map(({id,path})=>({id,data:Buffer.from(entries[path]).toString("base64")}))
    const png=Buffer.from(entries["thumbnail.png"])
    assert.equal(png.readUInt32BE(16),480)
    assert.equal(png.readUInt32BE(20),300)
    previewBytes=png.length
  }
  assert.equal(hash(JSON.stringify(doc.assets)),row.assetHash)
  return {bytes:bytes.length,previewBytes,hash:hash(JSON.stringify(doc)),downloadHash:hash(bytes)}
}
// Rendering identical artwork at different GPU tile origins can change
// filter rounding. Check the entire archive and bound every pixel delta.
async function compareTiles(tab,move,cold){
  const a=unzipSync(move),b=unzipSync(cold)
  assert.deepEqual(Object.keys(a),Object.keys(b))
  for(const key of Object.keys(a)) if(key!=="thumbnail.png") assert.equal(hash(a[key]),hash(b[key]),key)
  const diff=await tab.evaluate(async pngs=>{
    const canvas=new OffscreenCanvas(480,300)
    const ctx=canvas.getContext("2d",{willReadFrequently:true})
    async function pixels(data){
      const bitmap=await createImageBitmap(new Blob([Uint8Array.fromBase64(data)],{type:"image/png"}))
      if(bitmap.width!==480 || bitmap.height!==300) throw Error("Invalid preview size")
      ctx.clearRect(0,0,480,300)
      ctx.drawImage(bitmap,0,0)
      bitmap.close()
      return ctx.getImageData(0,0,480,300).data
    }
    const a=await pixels(pngs[0]),b=await pixels(pngs[1])
    let changed=0,max=0
    for(let i=0;i<a.length;i+=4){
      let delta=Math.abs(a[i+3]-b[i+3])
      for(let j=i;j<i+3;j++) delta=Math.max(delta,Math.abs(a[j]*a[i+3]-b[j]*b[i+3])/255)
      if(delta) changed++
      max=Math.max(max,delta)
    }
    return {changed,max}
  },[a,b].map(entries=>Buffer.from(entries["thumbnail.png"]).toString("base64")))
  assert.ok(diff.changed<=16 && diff.max<=2,JSON.stringify(diff))
  return diff
}

export async function benchmark({browser,system,environment,url,page,scene,uniqueScene}){
  const script=await bundle(true)
  const cases=await fixtures(page,scene,uniqueScene)
  await page.context().close()
  const report={environment,units:{time:"ms",memory:"MiB",size:"bytes"},scenes:[]}
  const record=()=>writeFile("tmp/performance-packages.json",JSON.stringify(report,(_,v)=>
    typeof v==="number" ? Math.round(v*100)/100 : v,2)+"\n")
  // Exercise the most expensive preview first.
  for(const [name,doc] of cases.toReversed()){
    const json=join(root,name+".magenta"),pack=join(root,name+".magentapack")
    await writeFile(json,JSON.stringify(doc))
    const row={name,objects:doc.objects.length,assets:doc.assets.length,originals:new Set(doc.assets.map(a=>a.data)).size,
      assetHash:hash(JSON.stringify(doc.assets)),trials:[]}
    report.scenes.push(row)
    for(let i=1;i<=3;i++)for(const zip of i===2 ? [true,false] : [false,true]){
      const tab=await browser.newPage({viewport:environment.viewport,deviceScaleFactor:1})
      const errors=[],workers=[]
      try {
        tab.on("pageerror",error=>{errors.push(error.message);console.error(error.message.slice(0,200))})
        tab.on("worker",worker=>workers.push(worker))
        await tab.route(/\/assets\/application[^/]*\.js(\?.*)?$/,route=>route.fulfill({contentType:"text/javascript",body:script}))
        await tab.goto(url+"?canvas&renderStats")
        await tab.waitForFunction(()=>window.probe?.openLocal && document.querySelector("#reset").textContent.includes("%"))
        await tab.locator("#benchmark-file").setInputFiles(zip ? pack : json)
        const cdp=await tab.context().newCDPSession(tab)
        const run=(op,param)=>measure(tab,system,cdp,op,param)
        const trial={format:zip ? "package" : "json",run:i,open:await run("open",zip)}
        let moved
        for(const op of ["save","repeat","move"]){
          if(op==="move") await tab.evaluate(()=>window.probe.move())
          const next=tab.waitForEvent("download")
          const stats=await run("save",zip)
          const download=await next
          if(op==="move") moved=download
          const data=await inspect(download,zip,row)
          const key=op==="move" ? "movedHash" : "hash"
          row[key]??=data.hash
          assert.equal(data.hash,row[key],name+" "+op)
          if(op==="move") assert.notEqual(data.hash,row.hash)
          if(zip){
            if(op==="save") assert.equal(stats.sent>0,row.assets>0)
            else assert.equal(stats.sent,0)
            assert.equal(stats.objectsSent,op==="save" ? row.objects : Number(op==="move"))
          }
          trial[op]={...stats,...data}
          if(!zip && i===1 && op==="repeat"){
            // Seed subsequent imports with the editor's complete validated package.
            const seed=tab.waitForEvent("download")
            await tab.evaluate(()=>window.probe.save(true))
            await (await seed).saveAs(pack)
          }
        }
        if(zip) assert.equal(workers.length,1)
        if(zip && i===3 && ["photo","mixed"].includes(name)){
          const downloads=[]
          tab.on("download",file=>downloads.push(file))
          trial.burst=await run("burst",20)
          while(downloads.length<20) await tab.waitForEvent("download")
          for(const file of downloads) assert.equal(hash(await readFile(await file.path())),trial.move.downloadHash)
          // Object URLs are released 30 seconds after each download.
          await tab.evaluate(()=>window.probe.settle())
          trial.settled=(await run("burst",0)).retained
        }
        if(zip){
          // Reinstall the moved scene in a fresh document session, then
          // compare the entire package including the cold PNG outside timing.
          const cold=tab.waitForEvent("download")
          const reference=await tab.evaluate(()=>window.probe.cold())
          trial.samePixels=reference.samePixels
          assert.equal(trial.samePixels,true,name+" worker PNG vs CanvasKit")
          console.log(name,"preview / PNG / dispatch / gap",trial.save.preview,trial.save.encode,trial.save.dispatch,trial.save.gap)
          const bytes=await readFile(await (await cold).path())
          trial.coldHash=hash(bytes)
          if(trial.move.tiles){
            trial.tileDiff=await compareTiles(tab,await readFile(await moved.path()),bytes)
            console.log(name,"tiles",trial.save.preview,trial.move.preview,trial.tileDiff)
          } else assert.equal(trial.coldHash,trial.move.downloadHash,name+" partial vs full render")
        }
        assert.deepEqual(errors,[])
        row.trials.push(trial)
        await record()
        console.log(name,i,trial.format,...["open","save","repeat","move"].map(op=>Math.round(trial[op].ms)),trial.save.bytes)
      } finally {await tab.context().close()}
    }
  }
}
