import {test} from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {unzipSync,zipSync,strFromU8,strToU8} from "fflate"
import {pack,unpack} from "../../script/prototypes/container.mjs"

test("prototype preserves scene JSON, Unicode and all resource references",()=>{
  for(const path of ["examples/bloom.magenta","docs/nested-timelines.magenta","test/fixtures/files/alpha6-width.magenta"]) {
    const doc=JSON.parse(readFileSync(path,"utf8"))
    const content=JSON.stringify({...doc,assets:[]})
    assert.deepEqual(unpack(pack(content,doc.assets)),{content,assets:doc.assets})
  }
})

test("prototype stores one binary per unique payload without rewriting IDs",()=>{
  const assets=[{id:"a",data:"AP8="},{id:"b",data:"AQ=="},{id:"c",data:"AP8="}]
  const content=JSON.stringify({name:"Тест",objects:assets.map(a=>({assetId:a.id})),assets:[]})
  const bytes=pack(content,assets)
  assert.deepEqual(unpack(bytes),{content,assets})
  const files=unzipSync(bytes)
  assert.deepEqual(Object.keys(files).sort(),["assets/0","assets/1","document.json","manifest.json"])
  assert.deepEqual([...files["assets/0"]],[0,255])
  const index=JSON.parse(strFromU8(files["manifest.json"]))
  assert.deepEqual(index.resources.map(r=>r.path),["assets/0","assets/1","assets/0"])
  delete files["assets/1"]
  assert.throws(()=>unpack(zipSync(files)),/Invalid resource/)
  files["manifest.json"]=strToU8(JSON.stringify({...index,version:2}))
  assert.throws(()=>unpack(zipSync(files)),/Unsupported package/)
})

import { streamPackage, writePackage } from "../../script/prototypes/stream.mjs"

test("stream levels preserve Unicode, chunk boundaries, shared originals and await writes",async()=>{
  const data=Buffer.alloc(600001,247).toString("base64")
  const file={content:JSON.stringify({text:"a".repeat(131062)+"🎨Ж".repeat(60000)}),assets:[{id:"a",data},{id:"b",data}]}
  for(const level of [0,1,6,9]){
    const chunks=[]
    let busy=false
    const result=await streamPackage(file,level,{async write(chunk){
      assert.ok(!busy && chunk.length<=262144)
      busy=true
      await new Promise(resolve=>setImmediate(resolve))
      chunks.push(Buffer.from(chunk))
      busy=false
    }})
    const bytes=Buffer.concat(chunks)
    assert.equal(result.bytes,bytes.length)
    assert.equal(result.writes,chunks.length)
    assert.ok(chunks.length>=3)
    assert.equal(bytes.readUInt16LE(8),level===0 ? 0 : 8)
    assert.deepEqual(unpack(bytes),file)
  }
})

test("worker destination aborts after failed write",async()=>{
  const calls=[]
  const handle={async createWritable(){return {
    async write(){calls.push("write");throw Error("Disk full")},
    async close(){calls.push("close")},
    async abort(){calls.push("abort")}
  }}}
  await assert.rejects(writePackage({content:"{}",assets:[]},1,handle),/Disk full/)
  assert.deepEqual(calls,["write","abort"])
})
