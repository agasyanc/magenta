// Feed the same portable JSON to the local and Compose upgrade rehearsals.
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {resolve} from "node:path"
import {build} from "esbuild"

async function codec(resolveDir) {
  const result=await build({stdin:{resolveDir,contents:`
    export {packageFormat} from "./app/javascript/files/package"
    export {parseDocument,serializeDocument} from "./app/javascript/document"
  `},nodePaths:[resolve("node_modules")],write:false,bundle:true,format:"esm"})
  return import("data:text/javascript;base64,"+Buffer.from(result.outputFiles[0].contents).toString("base64"))
}

const {packageFormat,parseDocument,serializeDocument}=await codec(process.cwd())
const fixture=readFileSync("test/fixtures/files/package-v1.magentapack")
const drawing=await packageFormat.read({name:"example.magentapack",blob:new Blob([fixture])})
const imported=JSON.parse(serializeDocument(parseDocument(drawing.content,drawing.assets)))
imported.version=35
imported.objects.push({type:"vector",id:"stroke",pageId:imported.pages[1].id,fill:false,width:2,
  paths:[{id:"path",closed:false,nodes:[{id:"a",p:{x:0,y:0}},{id:"b",p:{x:100,y:0}}],
    widths:[{id:"middle",at:.5,left:7,right:3}]}]})
const content=serializeDocument(parseDocument(JSON.stringify(imported)))
const doc=JSON.parse(content)
assert.equal(doc.version,35)
assert.equal(doc.pages.length,2)
assert.deepEqual(doc.assets.map(a=>a.id),["first","second"])
assert.equal(doc.assets[0].data,doc.assets[1].data)
// Exercise both package writers and readers across the rollback boundary.
const old=process.argv[2] && await codec(resolve(process.argv[2]))
if (old) {
  const {assets,...scene}=doc
  const file={content:JSON.stringify({...scene,assets:[]}),assets,thumbnail:drawing.thumbnail}
  const reopened=await old.packageFormat.read(await packageFormat.write("New",file))
  assert.equal(old.serializeDocument(old.parseDocument(reopened.content,reopened.assets)),content)
  assert.deepEqual(reopened.thumbnail,drawing.thumbnail)
  const back=await packageFormat.read(await old.packageFormat.write("Old",reopened))
  assert.equal(serializeDocument(parseDocument(back.content,back.assets)),content)
  assert.deepEqual(back.thumbnail,drawing.thumbnail)
}
// Save publishable styles and editable SVG paint fields on the candidate.
// The rollback point must be the old backup, before these edits.
doc.library={theme:"light",entries:[{id:"ink",name:"Ink",kind:"color",light:"#224466",dark:"#eeccaa"}]}
const shape=doc.objects.at(-1)
shape.compositeOpacity=.7
shape.appearance=[{id:"line",kind:"stroke",width:2,visible:true,blendMode:"normal",
  gradient:{kind:"radial",center:{x:.5,y:.5},focal:{x:.35,y:.45},radius:.5,
    transform:{a:1,b:0,c:.2,d:.7,tx:0,ty:0},
    stops:[{id:"red",offset:0,color:"#ff0000"},{id:"blue",offset:1,color:"#0000ff"}]}}]
const candidate=serializeDocument(parseDocument(JSON.stringify(doc)))
const {assets,...scene}=JSON.parse(candidate)
const portable=await packageFormat.write("Paint",{content:JSON.stringify({...scene,assets:[]}),assets,thumbnail:drawing.thumbnail})
const checked=await packageFormat.read(portable)
assert.equal(serializeDocument(parseDocument(checked.content,checked.assets)),candidate)
assert.deepEqual(checked.thumbnail,drawing.thumbnail)
const item=scene.objects.at(-1)
assert.equal(item.compositeOpacity,shape.compositeOpacity)
for(const field of ["focal","transform"])
  assert.deepEqual(item.appearance[0].gradient[field],shape.appearance[0].gradient[field])
if (old) {
  const roundTrip=old.serializeDocument(old.parseDocument(candidate))
  if(process.argv[3]==="--alpha10") assert.equal(roundTrip,candidate)
  const saved=JSON.parse(roundTrip).objects.at(-1)
  const lost=["focal","transform"].filter(field=>saved.appearance?.[0]?.gradient?.[field]==null)
  if (saved.compositeOpacity==null) lost.unshift("compositeOpacity")
  if (lost.length) console.error("Tagged editor dropped "+lost.join(", ")+". Roll back from the pre-upgrade backup.")
}
process.stdout.write(candidate)
