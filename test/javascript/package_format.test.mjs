import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { build } from "esbuild"
import { unzipSync,zipSync,strToU8,strFromU8 } from "fflate"

const result=await build({stdin:{resolveDir:process.cwd(),contents:`
  export * from "./app/javascript/files/package"
  export { assetPayload,binaryAsset } from "./app/javascript/binary_asset"
  export { parseDocument,snapshotContent,serializeDocument } from "./app/javascript/document"
`},write:false,bundle:true,format:"esm"})
const {packageFormat:codec,assetPayload,binaryAsset,parseDocument,snapshotContent,serializeDocument,limits}=
  await import("data:text/javascript;base64,"+Buffer.from(result.outputFiles[0].contents).toString("base64"))
const fixture=readFileSync("test/fixtures/files/package-v1.magentapack")
const payload=bytes=>({name:"fixture.magentapack",blob:new Blob([bytes])})
const load=bytes=>codec.read(payload(bytes))
const json=o=>strToU8(JSON.stringify(o))
function change(update){
  const files=unzipSync(fixture)
  const manifest=JSON.parse(strFromU8(files["manifest.json"]))
  const doc=JSON.parse(strFromU8(files["document.json"]))
  update(manifest,doc,files)
  files["manifest.json"]=json(manifest)
  files["document.json"]=json(doc)
  return zipSync(files,{level:0})
}

test("independent v1 ZIP, two pages, binary sharing, legacy export and streamed round trip",async()=>{
  const drawing=await load(fixture)
  const [a,b]=drawing.assets
  assert.equal(assetPayload(a),assetPayload(b))
  assert.deepEqual(drawing.thumbnail,assetPayload(a))
  const doc=parseDocument(drawing.content,drawing.assets)
  assert.equal(doc.name,"Magenta • Пример")
  assert.equal(doc.book.pages[1].objects[0].assetId,"second")
  const legacy=parseDocument(serializeDocument(doc))
  assert.deepEqual(legacy.assets.map(a=>a.id),["first","second"])
  assert.equal(legacy.assets[0].data,a.data)
  const progress=[]
  const written=await codec.write("a/b",{...drawing,assets:[a,binaryAsset(b.id,assetPayload(b).slice())]},
    {onProgress:n=>progress.push(n)})
  assert.equal(written.name,"a_b.magentapack")
  assert.equal(written.blob.type,codec.mime)
  assert.equal(progress.at(-1),written.blob.size)
  const files=unzipSync(new Uint8Array(await written.blob.arrayBuffer()))
  assert.deepEqual(Object.keys(files).sort(),["assets/0","document.json","manifest.json","thumbnail.png"])
  assert.deepEqual(files["assets/0"],assetPayload(a))
  assert.deepEqual(await codec.read(written),drawing)
})

test("streamed JSON and stored originals declare matching data descriptors",async()=>{
  const file=await codec.write("copy",await load(fixture))
  const bytes=Buffer.from(await file.blob.arrayBuffer())
  const start=bytes.readUInt32LE(bytes.length-6)
  let pos=start
  for(let i=0;i<4;i++){
    assert.equal(bytes.readUInt32LE(pos),0x02014b50)
    const local=bytes.readUInt32LE(pos+42)
    const flags=bytes.readUInt16LE(pos+8)
    assert.equal(flags&8,8)
    assert.equal(bytes.readUInt16LE(local+6),flags)
    pos+=46+bytes.readUInt16LE(pos+28)
  }
  assert.equal(pos,bytes.length-22)
  bytes[start+8]^=8
  await assert.rejects(load(bytes),{code:"archive"})
})

test("legacy scenes round trip without previews and preserve the snapshot",async()=>{
  for(const path of ["examples/bloom.magenta","docs/nested-timelines.magenta","test/fixtures/files/alpha6-width.magenta"]){
    const doc=parseDocument(readFileSync(path,"utf8"))
    const content=snapshotContent(doc)
    const result=await codec.read(await codec.write(doc.name,{content,assets:doc.assets}))
    assert.equal(result.content,content)
    assert.equal(result.thumbnail,undefined)
  }
})

test("reject malformed ZIP directory, local mismatch, CRC, duplicate and unsafe names",async()=>{
  await assert.rejects(load(fixture.subarray(0,-1)),{code:"archive"})
  const wrong=Buffer.from(fixture)
  wrong[30]^=1
  await assert.rejects(load(wrong),{code:"archive"})
  const crc=Buffer.from(fixture)
  crc[crc.indexOf(Buffer.from([137,80,78,71]))+12]^=1
  await assert.rejects(load(crc),{code:"integrity"})
  await assert.rejects(load(change((m,d,f)=>{ f["../x"]=Uint8Array.of(1) })),{code:"archive"})
  const dup=Buffer.from(change((m,d,f)=>{f["assets/1"]=f["assets/0"]}))
  for(let i=dup.indexOf("assets/1");i>=0;i=dup.indexOf("assets/1",i+8)) dup[i+7]=48
  await assert.rejects(load(dup),{code:"archive"})
  const oversized=Buffer.from(fixture)
  oversized.writeUInt32LE(limits.manifest+1,oversized.indexOf(Buffer.from("504b0102","hex"))+24)
  await assert.rejects(load(oversized),{code:"limit"})
  const inflated=Buffer.from(fixture)
  inflated.writeUInt32LE(1,22)
  inflated.writeUInt32LE(1,inflated.indexOf(Buffer.from("504b0102","hex"))+24)
  await assert.rejects(load(inflated),{code:"limit"})
})

test("validate versions, mappings, scene references, image headers and limits",async()=>{
  for(const [code,mutate] of [
    ["version",m=>m.version=2],
    ["manifest",m=>m.resources[1].id="first"],
    ["manifest",m=>m.resources[0].path="assets/00"],
    ["manifest",(m,d,f)=>delete f["assets/0"]],
    ["manifest",(m,d,f)=>f["assets/1"]=f["assets/0"]],
    ["scene",(m,d)=>d.version=1000],
    ["scene",(m,d)=>d.objects[1].assetId="missing"],
    ["scene",(m,d)=>d.assets.push({id:"x",data:"AQ=="})],
    ["scene",(m,d)=>d.id="first"],
    ["image",(m,d,f)=>f["assets/0"]=Uint8Array.of(1)],
    ["image",(m,d,f)=>f["thumbnail.png"]=Uint8Array.of(1)],
    ["limit",(m,d,f)=>f["assets/0"][16]=1]
  ]) await assert.rejects(load(change(mutate)),{code})
})

test("read and write honor cancellation and sink errors",async()=>{
  const signal=AbortSignal.abort()
  await assert.rejects(codec.read(payload(fixture),{signal}),{name:"AbortError"})
  const file=await load(fixture)
  await assert.rejects(codec.write("a",file,{signal}),{name:"AbortError"})
  const controller=new AbortController()
  await assert.rejects(codec.writeTo(file,{async write(){controller.abort()}},{signal:controller.signal}),{name:"AbortError"})
  await assert.rejects(codec.writeTo(file,{async write(){throw Error("Disk full")}}),/Disk full/)
})

test("reject truncated and corrupt PNG previews even with a valid ZIP checksum",async()=>{
  for(const damage of [a=>a.slice(0,33),a=>a.slice(0,-1),a=>{a[42]^=1;return a}]){
    const broken=change((m,d,f)=>{ f["thumbnail.png"]=damage(f["thumbnail.png"]) })
    await assert.rejects(load(broken),{code:"image"})
    const drawing=await load(fixture)
    await assert.rejects(codec.write("bad",{...drawing,thumbnail:damage(drawing.thumbnail)}),{code:"image"})
  }
})

test("archive, entry count and per-entry limits are checked before reading payloads",async()=>{
  let read=false
  await assert.rejects(codec.read({blob:{size:limits.archive+1,arrayBuffer(){read=true}}}),{code:"limit"})
  assert.equal(read,false)
  const count=Buffer.from(fixture)
  for(const pos of [14,12]) count.writeUInt16LE(limits.originals+4,count.length-pos)
  await assert.rejects(load(count),{code:"limit"})
  for(const [name,max] of [["document.json",limits.scene],["assets/0",limits.original],
    ["thumbnail.png",limits.thumbnail],["manifest.json",limits.manifest]]){
    const bytes=Buffer.from(fixture)
    const header=bytes.lastIndexOf(name)-46
    assert.equal(bytes.readUInt32LE(header),0x02014b50)
    bytes.writeUInt32LE(max+1,header+24)
    await assert.rejects(load(bytes),{code:"limit"})
  }
  const combined=Buffer.from(change((m,d,f)=>{f["assets/1"]=f["assets/0"]}))
  for(const name of ["assets/0","assets/1"]){
    const header=combined.lastIndexOf(name)-46
    for(const offset of [20,24]) combined.writeUInt32LE(limits.original,header+offset)
  }
  await assert.rejects(load(combined),{code:"limit"})
})

test("reject oversized resource tables and per-image, preview and total pixel budgets",async()=>{
  const table=n=>Array.from({length:n},(_,i)=>({id:i<2 ? ["first","second"][i] : "id"+i,path:"assets/0"}))
  assert.equal((await load(change(m=>m.resources=table(limits.resources)))).assets.length,limits.resources)
  await assert.rejects(load(change(m=>m.resources=table(limits.resources+1))),{code:"limit"})
  const dimensions=(bytes,w,h)=>{
    const view=new DataView(bytes.buffer,bytes.byteOffset)
    view.setUint32(16,w)
    view.setUint32(20,h)
  }
  for(const [key,w,h] of [["thumbnail.png",1025,1],["assets/0",16385,1],["assets/0",8192,8193]])
    await assert.rejects(load(change((m,d,f)=>dimensions(f[key],w,h))),{code:"limit"})
  const excess=change((m,d,f)=>{
    for(let i=0;i<3;i++){
      const path="assets/"+i
      f[path]=f["assets/0"].slice()
      dimensions(f[path],8192,8192)
      if(i) m.resources.push({id:"extra"+i,path})
    }
  })
  await assert.rejects(load(excess),{code:"limit",message:/pixel budget/})
})

test("invalid metadata, UTF-8, dangling references on inactive pages and extra entries fail",async()=>{
  for(const key of ["manifest.json","document.json"]){
    const entries=unzipSync(fixture)
    entries[key]=Uint8Array.of(255)
    await assert.rejects(load(zipSync(entries,{level:0})),{code:"archive"})
    delete entries[key]
    await assert.rejects(load(zipSync(entries,{level:0})),{code:"archive"})
  }
  await assert.rejects(load(change((m,d)=>d.objects[1].pageId="gone")),{code:"scene"})
  await assert.rejects(load(change((m,d,f)=>{f["assets/1"]=f["assets/0"];delete f["assets/0"]})),{code:"manifest"})
  await assert.rejects(load(change(m=>m.resources[1]=null)),{code:"manifest"})
})

test("mid-read abort, partial sink failure and retry leave input intact",async()=>{
  const controller=new AbortController()
  let reads=0
  await assert.rejects(codec.read(payload(fixture),{signal:controller.signal,onProgress(){
    if(++reads===2) controller.abort()
  }}),{name:"AbortError"})
  assert.equal(reads,2)
  const drawing=await load(fixture)
  drawing.content+=" ".repeat(512*1024)
  const original=drawing.content
  let writes=0
  const file={...drawing,thumbnail:undefined,assets:drawing.assets.map(a=>{
    const data=new Uint8Array(600*1024)
    data.set(assetPayload(a))
    return binaryAsset(a.id,data)
  })}
  await assert.rejects(codec.writeTo(file,{async write(){if(++writes===2) throw Error("No space")}}),/No space/)
  assert.equal(writes,2)
  const restored=await codec.read(await codec.write("retry",drawing))
  assert.equal(restored.content,original)
  assert.deepEqual(restored.assets,drawing.assets)
})
