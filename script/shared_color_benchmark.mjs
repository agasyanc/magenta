// Compare style model operations only. Excludes rendering, history and file I/O.
import assert from "node:assert/strict"
import {build} from "esbuild"

const result=await build({stdin:{resolveDir:process.cwd(),contents:`
  export {parseDocument,serializeDocument} from "./app/javascript/document"
  export {editStyles} from "./app/javascript/styles"
  export {publishColor} from "./app/javascript/shared_colors"
`},write:false,bundle:true,platform:"node",format:"esm"})
const {parseDocument,serializeDocument,editStyles,publishColor}=await import(
  "data:text/javascript;base64,"+Buffer.from(result.outputFiles[0].contents).toString("base64"))
const source={id:"accent",kind:"color",name:"Accent",light:"#224466",dark:"#eeccaa"}
const first=publishColor("source",source)
const second=publishColor("source",{...source,light:"#abcdef"})
for (const count of [1,1000,10000]) {
  const shape={type:"frame",name:"Card",width:100,height:100,rotation:0,clip:true,
    color:first.light,links:[{styleId:"local",path:["color"]}],pageId:"page"}
  const objects=Array.from({length:count},(_,i)=>({...shape,id:"f"+i,center:{x:120*(i%100),y:120*Math.floor(i/100)}}))
  const rows=[false,true].map(shared=>{
    const entry={...source,id:"local",light:first.light,dark:first.dark,source:shared?first.source:undefined}
    const text=JSON.stringify({format:"magenta",version:20,id:"target",name:"Target",pages:[{id:"page",name:"Page"}],
      objects,assets:[],library:{theme:"light",entries:[entry]}})
    const command=shared?{action:"receive",color:second,expected:first.source.snapshot}:
      {action:"value",id:"local",theme:"light",value:second.light}
    return {shared,bytes:Buffer.byteLength(text),samples:[],run(){
      const start=performance.now()
      const doc=parseDocument(text)
      const open=performance.now()
      const changed=editStyles(doc,[],command)
      const update=performance.now()
      const saved=serializeDocument(doc)
      const end=performance.now()
      assert.equal(changed.size,count)
      assert.ok(JSON.parse(saved).objects.every(item=>item.color===second.light))
      this.samples.push([open-start,update-open,end-update])
    }}
  })
  for(let i=0;i<12;i++) for(const row of rows) row.run()
  for(const row of rows) {
    const [open,update,save]=[0,1,2].map(k=>+row.samples.slice(3).map(s=>s[k]).sort((a,b)=>a-b)[4].toFixed(3))
    console.log(JSON.stringify({count,shared:row.shared,bytes:row.bytes,open,update,save}))
  }
}
