// Run from the repository root. Compare the same two immutable checkpoints
// with and without a verified coordinate change list, including JSON encoding.
import { build } from "esbuild"
import assert from "node:assert/strict"

const bundle=await build({entryPoints:["app/javascript/files/delta.ts"],bundle:true,
  write:false,format:"esm",platform:"node"})
const {drawingDelta}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"))
const session={},assets=[]
const state=count=>({session,version:{},assets,content:JSON.stringify({
  format:"magenta",version:12,id:"drawing",name:"Scene",assets,
  objects:Array.from({length:5000},(_,i)=>{
    const x=i%100*12+(i<count ? 30 : 0),y=Math.floor(i/100)*12+(i<count ? 20 : 0)
    return {type:"vector",id:"v"+i,fill:true,paths:[{closed:true,id:"p",
      nodes:[[0,0],[9,0],[9,9],[0,9]].map(([u,v],j)=>({id:"n"+j,p:{x:x+u,y:y+v}}))}]}
  })
})})
const base=state(0)
const result={node:process.version}
for(const count of [300,5000]) {
  const full=state(count)
  const indexed={...full,vertices:{from:base.version,indices:Array.from({length:count},(_,i)=>i)}}
  const payload=next=>JSON.stringify({lock_version:1,delta:drawingDelta(base,next)})
  const reference=payload(full)
  assert.equal(payload(indexed),reference)
  const timings={bytes:Buffer.byteLength(reference),full:[],indexed:[]}
  for(let i=0;i<11;i++) {
    for(const mode of i%2 ? ["indexed","full"] : ["full","indexed"]) {
      const start=performance.now()
      const body=payload(mode==="full" ? full : indexed)
      const elapsed=performance.now()-start
      assert.equal(body,reference)
      if(i) timings[mode].push(+elapsed.toFixed(2))
    }
  }
  result[count]=timings
}
console.log(JSON.stringify(result,null,2))
