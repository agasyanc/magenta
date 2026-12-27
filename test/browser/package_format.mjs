import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { build } from "esbuild"
import { chromium } from "playwright-core"

test("browser decodes the reference package and streams a readable copy",async()=>{
  const input=await readFile("test/fixtures/files/package-v1.magentapack")
  const built=await build({entryPoints:["app/javascript/files/package.ts"],bundle:true,
    write:false,format:"iife",globalName:"packages"})
  const browser=await chromium.launch({channel:"chrome"})
  try {
    const page=await browser.newPage()
    await page.addScriptTag({content:built.outputFiles[0].text})
    const result=await page.evaluate(async bytes=>{
      const {packageFormat:codec}=packages
      const drawing=await codec.read({name:"sample.magentapack",blob:new Blob([Uint8Array.from(bytes)])})
      const parts=[]
      await codec.writeTo(drawing,{async write(chunk){parts.push(chunk.slice())}})
      const copy=await codec.read({name:"copy.magentapack",blob:new Blob(parts)})
      const sizes=[]
      for(const blob of [new Blob([copy.thumbnail]),...copy.assets.map(a=>new Blob([Uint8Array.fromBase64(a.data)]))]){
        const image=await createImageBitmap(blob)
        sizes.push([image.width,image.height])
        image.close()
      }
      return {same:drawing.content===copy.content,ids:copy.assets.map(a=>a.id),sizes}
    },[...input])
    assert.deepEqual(result,{same:true,ids:["first","second"],sizes:[[1,1],[1,1],[1,1]]})
  } finally { await browser.close() }
})
