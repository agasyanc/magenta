import {test} from "node:test"
import assert from "node:assert/strict"
import {readFile,readdir} from "node:fs/promises"
import {build} from "esbuild"
import {chromium} from "playwright-core"

test("production artwork, bounded imports and recovery after errors",async t=>{
  const dir="node_modules/playwright-core/lib/vite/dashboard/assets"
  const files=["docs/cover.svg",...(await readdir(dir)).filter(n=>n.endsWith(".svg")).sort().map(n=>dir+"/"+n)]
  assert.ok(files.length>=5)
  const sources=await Promise.all(files.map(path=>readFile(path,"utf8")))
  const bundle=await build({entryPoints:["test/browser/svg_resilience_probe.js"],
    external:["fs","path"],bundle:true,format:"esm",write:false})
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  const errors=[]
  page.on("pageerror",error=>errors.push(error.message))
  const origin="http://127.0.0.1:"+process.env.CHECK_PORT
  await page.route(url=>/^https?:$/.test(url.protocol) && url.origin!==origin,route=>{
    errors.push(route.request().url())
    return route.abort()
  })
  await page.route(/\/application[^/]*\.js(\?.*)?$/,route=>
    route.fulfill({contentType:"text/javascript",body:bundle.outputFiles[0].text}))
  await page.goto(origin+"/?canvas")
  const rows=await page.evaluate(sources=>window.checkSVG(sources),sources)
  console.table(rows)
  assert.ok(rows[0].vectors>=46)
  for(const row of rows){
    assert.ok(row.vectors>0 && row.pixels>0)
    const tolerance=row.warnings==="filter x4" ? 18 : row.warnings==="filter x1" ? 3 : 0.5
    assert.ok(row.changedPct<tolerance,JSON.stringify(row))
  }
  assert.ok(rows.some(row=>row.warnings.includes("filter x4")))
  assert.ok(rows.some(row=>row.warnings==="filter x1"))
  assert.deepEqual(errors,[])
})
