import { test } from "node:test"
import assert from "node:assert/strict"
import { chromium } from "playwright-core"

test("decoded export pixels against direct editor animation frames",async t=>{
  const {build}=await import("esbuild")
  const bundle=await build({entryPoints:["test/browser/export_pixels.js"],external:["fs","path"],bundle:true,format:"esm",write:false})
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  const errors=[]
  page.on("pageerror",error=>errors.push(error.message))
  await page.route(/\/application[^/]*\.js(\?.*)?$/,route=>route.fulfill({contentType:"text/javascript",body:bundle.outputFiles[0].text}))
  await page.goto("http://127.0.0.1:"+process.env.CHECK_PORT+"/?canvas")
  const {rows,sheet}=await page.evaluate(()=>window.compareExports())
  const {writeFile}=await import("node:fs/promises")
  await writeFile("tmp/export-pixels.json",JSON.stringify(rows,null,2))
  await writeFile("tmp/export-sheet.png",Buffer.from(sheet,"base64"))
  assert.deepEqual(errors,[])
  assert.equal(rows.length,112)
  // MAE in 8-bit premultiplied channels, then % of pixels with any error >32.
  const limits={PNG:[.05,0,0],JPEG:[3,0,2],WebP:[2,0,1.6],SVG:[1.2,3,3.5]}
  for (const sample of rows) {
    const {scene,format,coverage,rgb,alpha,percent,maxAlpha,regions}=sample
    const [colorLimit,alphaLimit,tailLimit]=limits[format]
    const message=JSON.stringify(sample)
    assert.ok(coverage>.02 && coverage<.55,message)
    assert.ok(rgb<=colorLimit && alpha<=alphaLimit && percent<=tailLimit,message)
    if (format!=="SVG") assert.equal(maxAlpha,0,message)
    if (scene==="motion") assert.ok(rgb<.4 && maxAlpha<=1 && percent<.1,message)
    if (scene==="masks" || scene==="effects") {
      if (format==="SVG") assert.ok(percent<.1 && alpha<1.6,message)
    }
    for (const {offset,ratio} of regions) {
      assert.ok(offset<1 && Math.abs(1-ratio)<.13,message)
    }
  }
})
