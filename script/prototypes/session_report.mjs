import { readFile } from "node:fs/promises"
import assert from "node:assert/strict"

const report=JSON.parse(await readFile(process.argv[2] ?? "tmp/performance-session.json","utf8"))
const series=scene=>["worker1","session"].map(key=>scene.trials.filter(t=>t.format===key))
const median=values=>values.sort((a,b)=>a-b)[1]
assert.equal(report.scenes.length,6)
for(const scene of report.scenes){
  const sizes=new Set()
  for(const rows of series(scene)){
    assert.deepEqual(rows.map(t=>t.run),[1,2,3])
    for(const t of rows){
      sizes.add(t.save.bytes)
      sizes.add(t.repeat.bytes)
      if(t.format==="session"){
        assert.equal(t.repeat.sent,0)
        assert.equal(t.save.sent,t.repeat.cacheBytes)
      }
    }
  }
  assert.equal(sizes.size,1)
}
function table(title,metrics,paired=true){
  console.log("\n### "+title+"\n")
  console.log("| Scene | "+Object.keys(metrics).join(" | ")+" |")
  console.log("| --- |"+" ---: |".repeat(Object.keys(metrics).length))
  for(const scene of report.scenes){
    const groups=series(scene).slice(paired ? 0 : 1)
    const cells=Object.values(metrics).map(metric=>groups.map(rows=>median(rows.map(metric)).toFixed(1)).join(" / "))
    console.log("| "+[scene.name,...cells].join(" | ")+" |")
  }
}
table("Elapsed time (ms)",{
  Open:t=>t.open.ms,"First save":t=>t.save.ms,"Repeat save":t=>t.repeat.ms,
  "First gap":t=>t.save.gap,"Repeat gap":t=>t.repeat.gap
})
if(report.scenes[0].trials[0].open.peak.rss) table("Renderer RSS (MiB)",{
  "Open peak":t=>t.open.peak.rss,"First peak":t=>t.save.peak.rss,"Repeat peak":t=>t.repeat.peak.rss,
  "After repeat":t=>t.repeat.retained.rss
})
table("Page memory after repeat and GC (MiB)",{
  Heap:t=>t.repeat.retained.heap,"Backing storage":t=>t.repeat.retained.buffers
})
table("Persistent worker only",{
  "Startup ms":t=>t.startup,"First dispatch ms":t=>t.save.dispatch,"Repeat dispatch ms":t=>t.repeat.dispatch,
  "Repeat serialization ms":t=>t.repeat.serialize,"Cache MiB":t=>t.repeat.cacheBytes/1048576
},false)
