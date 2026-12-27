import { readFile } from "node:fs/promises"
import assert from "node:assert/strict"

const input=process.argv[2] ?? "tmp/performance-packages.json"
const {scenes}=JSON.parse(await readFile(input,"utf8"))
assert.equal(scenes.length,6)
const trials=(scene,format="package")=>scene.trials.filter(t=>t.format===format)
const ops=["open","save","repeat","move"]
const median=values=>values.sort((a,b)=>a-b)[1]
const value=(scene,fn,format)=>median(trials(scene,format).map(fn))
const n=x=>x.toFixed(1)
const both=(s,fn)=>["json","package"].map(f=>n(value(s,fn,f))).join(" / ")
const row=values=>console.log("| "+values.join(" | ")+" |")
function table(header,format){
  row(["Scene",...header])
  row(["---",...header.map(()=>"---:")])
  for(const s of scenes) row([s.name,...format(s)])
  console.log()
}
for(const s of scenes){
  for(const format of ["package","json"]){
    assert.deepEqual(trials(s,format).map(t=>t.run),[1,2,3])
    for(const trial of trials(s,format)){
      assert.equal(trial.save.hash,s.hash)
      assert.equal(trial.repeat.hash,s.hash)
      assert.equal(trial.move.hash,s.movedHash)
      assert.notEqual(s.hash,s.movedHash)
      assert.equal(trial.save.downloadHash,trial.repeat.downloadHash)
      if(format==="package"){
        assert.ok(trial.save.previewBytes>0)
        assert.equal(trial.save.sent>0,s.assets>0)
        assert.equal(trial.save.objectsSent,s.objects)
        assert.ok(Number.isFinite(trial.open.read))
        assert.equal(trial.move.indexed,true)
        assert.equal(trial.move.objectsSent,1)
        assert.equal(trial.repeat.sent,0)
        assert.equal(trial.move.sent,0)
      }
    }
  }
}
table(["JSON bytes","Package bytes","PNG bytes","Size change"],s=>{
  const j=value(s,t=>t.save.bytes,"json"),p=value(s,t=>t.save.bytes)
  return [j,p,value(s,t=>t.save.previewBytes),n(100*(p/j-1))+"%"]
})
table(["Open","First save","Unchanged","After move"],s=>ops.map(op=>both(s,t=>t[op].ms)))
table(["Read","Install","Frame","Preview","Dispatch","Worker","Move preview","Move dispatch","Max move dispatch"],s=>
  [t=>t.open.read,t=>t.open.commit,t=>t.open.render,t=>t.save.preview,t=>t.save.dispatch,t=>t.save.worker,t=>t.move.preview,t=>t.move.dispatch]
    .map(fn=>n(value(s,fn))).concat(n(Math.max(...trials(s).map(t=>t.move.dispatch)))))
table(["Open gap","First gap","Unchanged gap","Move gap"],s=>ops.map(op=>both(s,t=>t[op].gap)))
table(["Open RSS increase","First RSS increase","Peak RSS","Peak heap","Peak backing storage","Final RSS increase"],s=>[
  t=>t.open.peak.rss-t.open.before.rss,t=>t.save.peak.rss-t.save.before.rss,
  ...["rss","heap","buffers"].map(key=>t=>Math.max(...ops.map(op=>t[op].peak[key]))),
  t=>t.move.retained.rss-t.open.before.rss
].map(fn=>both(s,fn)))
row(["Scene","Mean ms","RSS","Heap","Backing storage"])
row(["---","---:","---:","---:","---:"])
for(const s of scenes)for(const t of trials(s))if(t.burst){
  const b=t.burst
  assert.equal(b.count,20)
  row([s.name,n(b.ms/b.count),...["rss","heap","buffers"].map(key=>
    [b.before,b.peak,b.retained,t.settled].map(m=>n(m[key])).join(" / "))])
}

// Compare paired samples from the same browser and machine. Encoded
// previews can legitimately differ across platforms and font versions.
if(process.argv[3]){
  const baseline=JSON.parse(await readFile(process.argv[3],"utf8"))
  const prior=s=>baseline.scenes.find(row=>row.name===s.name)
  for(const s of scenes)for(const t of trials(s)){
    const old=trials(prior(s)).find(p=>p.run===t.run)
    assert.equal(prior(s).assetHash,s.assetHash)
    for(const key of ["save","repeat","move"]){
      const tiled=key==="repeat" ? t.save.tiles : t[key].tiles
      assert.equal(t[key].hash,old[key].hash,s.name+" "+key)
      if(t.save.encode!==undefined && old.save.encode===undefined){
        // Changing PNG encoders changes ZIP bytes. The browser decoded
        // both encodings of the same pixels outside the timed interval.
        assert.equal(t.samePixels,true)
        assert.equal(t[key].tiles,old[key].tiles)
      } else if(!tiled) assert.equal(t[key].downloadHash,old[key].downloadHash,s.name+" "+key)
    }
    if(t.move.tiles) assert.ok(t.tileDiff.changed<=16 && t.tileDiff.max<=2)
    else assert.equal(t.move.downloadHash,t.coldHash)
    assert.equal(t.save.painted,t.save.tiles ? 0 : s.objects)
    assert.equal(t.repeat.painted,undefined)
    if(t.move.tiles) assert.equal(t.move.painted,0)
    else assert.ok(t.move.painted>0 && t.move.painted<=s.objects)
  }
  const pair=(s,fn)=>[prior(s),s].map(row=>n(value(row,fn))).join(" / ")
  console.log()
  table(["First gap","Repeat gap","Move gap","First dispatch","First preview","First save"],s=>[
    t=>t.save.gap,t=>t.repeat.gap,t=>t.move.gap,t=>t.save.dispatch,t=>t.save.preview,t=>t.save.ms
  ].map(fn=>pair(s,fn)))
  table(["Painted","Preview after move","Save after move","Page gap","Move dispatch"],s=>[
    value(s,t=>t.move.painted)+" / "+s.objects,
    ...["preview","ms","gap","dispatch"].map(key=>pair(s,t=>t.move[key]))])
  table(["First preview","First save","Unchanged save","Peak renderer RSS","Peak heap"],s=>[
    t=>t.save.preview,t=>t.save.ms,t=>t.repeat.ms,
    ...["rss","heap"].map(key=>t=>Math.max(...ops.map(op=>t[op].peak[key])))
  ].map(fn=>pair(s,fn)))
}
