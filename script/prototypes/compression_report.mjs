import { readFile } from "node:fs/promises"
import assert from "node:assert/strict"

const report=JSON.parse(await readFile(process.argv[2] ?? "tmp/performance-compression.json","utf8"))
const formats=["json","zip","worker0","worker1","worker6","worker9"]
const metrics=[
  ["Saved bytes",t=>t.save.bytes],
  ["Open (ms)",t=>t.open.ms],
  ["Save (ms)",t=>t.save.ms],
  ["Longest main-thread timer gap during save (ms)",t=>t.save.gap],
  ["Sampled peak renderer RSS on open (MiB)",t=>t.open.peak.rss],
  ["Sampled peak renderer RSS on save (MiB)",t=>t.save.peak.rss],
  ["Sampled peak main-thread JS heap on save (MiB)",t=>t.save.peak.heap],
  ["Sampled peak main-thread backing storage on save (MiB)",t=>t.save.peak.buffers]
]
assert.equal(report.scenes.length,6)
for(const scene of report.scenes){
  assert.equal(scene.trials.length,18)
  for(const format of formats){
    const trials=scene.trials.filter(t=>t.format===format)
    assert.deepEqual(trials.map(t=>t.run),[1,2,3])
    assert.equal(new Set(trials.map(t=>t.save.bytes)).size,1)
    if(format.startsWith("worker")) {
      for(const {save} of trials) assert.equal(save.writes,Math.ceil(save.bytes/262144))
    }
  }
}
for(const [title,metric] of metrics){
  if(report.scenes.some(s=>s.trials.some(t=>metric(t)===undefined))) continue
  console.log("\n### "+title+"\n")
  console.log("| Scene | JSON | Sync 1 | Worker 0 | Worker 1 | Worker 6 | Worker 9 |")
  console.log("| --- | ---: | ---: | ---: | ---: | ---: | ---: |")
  for(const {name,trials} of report.scenes){
    const values=formats.map(format=>{
      const median=trials.filter(t=>t.format===format).map(metric).sort((a,b)=>a-b)[1]
      return title==="Saved bytes" ? median.toLocaleString("en-US") : median.toFixed(1)
    })
    console.log("| "+[name,...values].join(" | ")+" |")
  }
}
