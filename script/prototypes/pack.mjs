// Create a disposable package from a trusted native JSON file. Never
// overwrite the input or accept external archives in this prototype.
import assert from "node:assert/strict"
import {readFile,writeFile} from "node:fs/promises"
import {pack,unpack} from "./container.mjs"

const [input,output]=process.argv.slice(2)
if(!input || !output?.endsWith(".zip")) throw Error("Usage: node script/prototypes/pack.mjs input.magenta output.zip")
const doc=JSON.parse(await readFile(input,"utf8"))
if(doc?.format!=="magenta" || !Array.isArray(doc.assets)) throw Error("Expected Magenta JSON")
const content=JSON.stringify({...doc,assets:[]})
const zip=pack(content,doc.assets)
assert.deepEqual(unpack(zip),{content,assets:doc.assets})
await writeFile(output,zip,{flag:"wx"})
console.log("Compact JSON",Buffer.byteLength(JSON.stringify(doc)),"bytes, ZIP",zip.length,"bytes, round trip verified")
