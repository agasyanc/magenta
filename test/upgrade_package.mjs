// Feed the same portable JSON to the local and Compose upgrade rehearsals.
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {build} from "esbuild"

const result=await build({stdin:{resolveDir:process.cwd(),contents:`
  export {packageFormat} from "./app/javascript/files/package"
  export {parseDocument,serializeDocument} from "./app/javascript/document"
`},write:false,bundle:true,format:"esm"})
const {packageFormat,parseDocument,serializeDocument}=await import(
  "data:text/javascript;base64,"+Buffer.from(result.outputFiles[0].contents).toString("base64"))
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
process.stdout.write(content)
