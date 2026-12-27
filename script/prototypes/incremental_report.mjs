import { readFile } from "node:fs/promises"
import assert from "node:assert/strict"

const report=JSON.parse(await readFile(process.argv[2] ?? "tmp/performance-incremental.json","utf8"))
const indexed=report.scenes[0].trials.some(t=>t.format==="indexed")
const formats=indexed ? ["incremental","indexed"] : ["session","incremental"]
const series=scene=>formats.map(key=>scene.trials.filter(t=>t.format===key))
const median=values=>values.sort((a,b)=>a-b)[1]
assert.equal(report.scenes.length,6)
for(const scene of report.scenes){
  const sizes=new Map()
  assert.equal(scene.trials.length,6)
  for(const rows of series(scene)){
    assert.deepEqual(rows.map(t=>t.run),[1,2,3])
    for(const t of rows){
      const partial=t.format!=="session"
      if(indexed) assert.equal(t.move.indexed,t.format==="indexed")
      for(const op of ["save","repeat","move",...(scene.assets ? ["replace"] : [])]){
        const s=t[op]
        if(!sizes.has(op)) sizes.set(op,s.bytes)
        assert.equal(sizes.get(op),s.bytes)
        assert.equal(s.objectsSent,partial && op!=="save" ? Number(op==="move") : scene.objects)
        assert.equal(s.resourcesSent,partial && op!=="save" ? Number(op==="replace") : scene.assets)
        if(op==="move" || op==="repeat") assert.equal(s.sent,0)
        if(op==="replace") assert.ok(s.sent>0)
      }
    }
  }
}
function table(title,metrics){
  console.log("\n### "+title+"\n")
  console.log("| Scene | "+Object.keys(metrics).join(" | ")+" |")
  console.log("| --- |"+" ---: |".repeat(Object.keys(metrics).length))
  for(const scene of report.scenes){
    const cells=Object.values(metrics).map(metric=>metric(scene.trials[0])===undefined ? "—" :
      series(scene).map(rows=>median(rows.map(metric)).toFixed(1)).join(" / "))
    console.log("| "+[scene.name,...cells].join(" | ")+" |")
  }
}
table("Elapsed time (ms)",{
  Open:t=>t.open.ms,First:t=>t.save.ms,Unchanged:t=>t.repeat.ms,Move:t=>t.move.ms,Replace:t=>t.replace?.ms
})
for(const [title,key] of [["Dispatch (ms)","dispatch"],["Longest page timer interval (ms)","gap"]]){
  table(title,{First:t=>t.save[key],Unchanged:t=>t.repeat[key],Move:t=>t.move[key],Replace:t=>t.replace?.[key]})
}
table("Memory on save after moving one object (MiB)",{
  "Peak RSS":t=>t.move.peak.rss,"Retained RSS":t=>t.move.retained.rss,
  "Peak page heap":t=>t.move.peak.heap,"Retained page heap":t=>t.move.retained.heap
})
if(indexed){
  console.log("\n### Indexed moves across all trials (ms)\n")
  console.log("| Scene | Dispatch | Timer gap | Dispatch ≤ 5 ms |")
  console.log("| --- | ---: | ---: | ---: |")
  for(const scene of report.scenes){
    const moves=series(scene)[1].map(t=>t.move)
    const list=k=>moves.map(s=>s[k].toFixed(1)).join(", ")
    console.log("| "+[scene.name,list("dispatch"),list("gap"),moves.filter(s=>s.dispatch<=5).length+" / 3"].join(" | ")+" |")
  }
}
