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
if (process.argv[2]) {
  const old=await codec(resolve(process.argv[2]))
  const {assets,...scene}=doc
  const file={content:JSON.stringify({...scene,assets:[]}),assets,thumbnail:drawing.thumbnail}
  const reopened=await old.packageFormat.read(await packageFormat.write("New",file))
  assert.equal(old.serializeDocument(old.parseDocument(reopened.content,reopened.assets)),content)
  assert.deepEqual(reopened.thumbnail,drawing.thumbnail)
  const back=await packageFormat.read(await old.packageFormat.write("Old",reopened))
  assert.equal(serializeDocument(parseDocument(back.content,back.assets)),content)
  assert.deepEqual(back.thumbnail,drawing.thumbnail)
}
process.stdout.write(content)
