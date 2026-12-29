import assert from "node:assert/strict"
import {writeFile} from "node:fs/promises"

const count=10000

// The first relative handle encodes two independent coordinates. Moving
// paths to the same origin still leaves 10,000 different closed contours.
function fixture(kind){
  const painted=kind!=="geometry",clipped=kind==="clips"
  const defs=[],groups=[]
  if(painted) defs.push(`<linearGradient id="base"><stop stop-color="#f45176"/>
    <stop offset=".32" stop-color="#ffc243" stop-opacity=".6"/>
    <stop offset=".74" stop-color="#2865d9" stop-opacity=".85"/>
    <stop offset="1" stop-color="#7723ba"/></linearGradient>`)
  for(let block=0;block<100;block++){
    const x=(block%10)*100,y=Math.floor(block/10)*60
    if(clipped) defs.push(`<clipPath id="m${block}"><ellipse cx="${x+50}" cy="${y+30}" rx="50" ry="30"/></clipPath>`)
    const paths=[]
    for(let j=0;j<100;j++){
      const i=block*100+j
      const px=x+(j%10)*10+1,py=y+Math.floor(j/10)*6+1
      const d=`M${px} ${py}c${1+block/100} -${j/100} 6 -1 8 0c1 1 1 3 0 4c-2 1 -6 1 -8 0c-1 -1 -1 -3 0 -4Z`
      if(painted){
        const ramp=i%2 ? "radial" : "linear"
        const attr=i%2 ? "fx" : "y2"
        defs.push(`<${ramp}Gradient id="p${i}" href="#base" ${attr}=".${2000+Math.floor(i/2)}"/>`)
      }
      paths.push(`<path d="${d}"${painted ? ' fill="url(#p'+i+')"':''}/>`)
    }
    groups.push(`<g${clipped ? ' clip-path="url(#m'+block+')"':''}>${paths.join("")}</g>`)
  }
  const style=painted ? 'fill-opacity=".85" stroke="#29154f" stroke-opacity=".6" stroke-width=".25"' : 'fill="#2a2633"'
  const markup=`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="600"><defs>${defs.join("")}</defs><g ${style}>${groups.join("")}</g></svg>`
  const bytes=Buffer.byteLength(markup)
  assert.ok(bytes<2000000,"Keep clipboard input within the SVG text limit")
  function verify(saved,mode){
    const byId=new Map(saved.objects.map(o=>[o.id,o]))
    const masks=new Map(saved.objects.filter(o=>o.maskId).map(o=>[o.maskId,o]))
    assert.equal(masks.size,clipped?100:0)
    for(const [id,owner] of masks){
      const shape=byId.get(id)
      assert.equal(shape?.type,"vector")
      assert.equal(shape.parentId,owner.id)
    }
    const artwork=saved.objects.filter(o=>o.type==="vector" && !masks.has(o.id))
    assert.equal(artwork.length,count)
    const handles=new Set(),ramps=new Set(),owners=new Map()
    let linear=0,radial=0
    for(const shape of artwork){
      const path=shape.paths[0]
      assert.ok(path.closed && path.nodes.length===4 && path.nodes.every(n=>n.left && n.right))
      const {x,y}=path.nodes[0].right
      handles.add(x.toFixed(3)+":"+y.toFixed(3))
      if(clipped){
        const owner=byId.get(byId.get(shape.parentId).parentId)
        assert.ok(owner.maskId)
        owners.set(owner.id,(owners.get(owner.id)??0)+1)
      }
      if(!painted) continue
      const [fill,stroke]=shape.appearance
      assert.equal(fill.opacity,.85)
      assert.equal(stroke.width,.25)
      assert.equal(stroke.opacity,.6)
      const g=fill.gradient
      assert.equal(g.stops.length,4)
      if(g.kind==="linear") linear++
      else if(g.kind==="radial") radial++
      ramps.add(JSON.stringify([g.kind,g.end,g.focal]))
    }
    assert.equal(handles.size,count)
    assert.equal(linear,painted?5000:0)
    assert.equal(radial,linear)
    assert.equal(ramps.size,painted?count:0)
    assert.equal(owners.size,masks.size)
    assert.ok([...owners.values()].every(n=>n===100))
    assert.equal(saved.objects.filter(o=>o.type==="frame").length,mode==="open"?1:0)
    return {objects:byId.size,uniqueCurves:handles.size,linear,radial,uniqueGradients:ramps.size,masks:masks.size}
  }
  return {kind,bytes,markup,verify}
}

export async function measureComplex({fresh,environment,run}){
  // The GPU process can retain shader caches between fresh contexts.
  // Run the clipped drawing first in a separate Chrome process to check it.
  const trace=process.env.SVG_TRACE==="1"
  const profile=process.env.CHECK_SVG_PROFILE==="1"
  const fixtures=(trace ? ["paint","clips"] : profile ? ["clips"] : ["geometry","paint","clips"]).map(fixture)
  const report={environment,inputs:fixtures.map(({kind,bytes})=>({kind,bytes})),trials:[]}
  const path=trace ? "tmp/performance-svg-trace.json" : profile ? "tmp/performance-svg-complex-first.json" : "tmp/performance-svg-complex.json"
  const save=()=>writeFile(path,JSON.stringify(report,null,2)+"\n")
  await save()
  for(let pass=0;pass<(profile || trace ? 1 : 3);pass++){
    async function trial(source,mode){
      const context=await fresh()
      try{
        async function measure(warm=false){
          const result=await run(context,mode,count,warm?"Repeat.svg":"Unique.svg",true,source)
          assert.equal(result.worker.reused,warm)
          console.log(source.kind,mode,warm?"warm":"cold",result.firstMs,result.gapMs)
          report.trials.push({pass:pass+1,kind:source.kind,...result})
          await save()
        }
        await measure()
        if(!profile && source.kind==="clips" && (mode==="open" || process.env.SVG_REPEAT_PASTE==="1")) await measure(true)
      }finally{await context.page.context().close()}
    }
    for(const source of fixtures) await trial(source,"open")
    if(!profile) await trial(fixtures.at(-1),"paste")
  }
}

// Interleave builds so a long period of CPU or memory pressure does not
// affect just one version. Both use the same Rails page and WASM binary.
export async function compareBuilds({fresh,environment,run,baseline}){
  const report={environment,trials:[]}
  const builds={baseline,current:"app/assets/builds"}
  const paint=fixture("paint"),clips=fixture("clips")
  const cases=[["open"],["paste"],["open",paint],["open",clips],["paste",clips]]
  for(let pass=1;pass<=4;pass++){
    const order=Object.keys(builds)
    if(pass%2===0) order.reverse()
    for(const [mode,source] of cases) for(const version of order){
      const ctx=await fresh(builds[version])
      try{
        for(const repeated of mode==="paste" ? [false,true] : [false]){
          const result=await run(ctx,mode,count,"Artwork.svg",!!source,source)
          assert.deepEqual(ctx.loaded,new Set(["application.js","svg_worker.js"]))
          assert.equal(result.worker.reused,repeated)
          const kind=source?.kind ?? "straight"
          console.log(pass,version,kind,mode,repeated,result.firstMs,result.gapMs)
          report.trials.push({pass,version,kind,repeated,...result})
          await writeFile("tmp/performance-svg-paired.json",JSON.stringify(report,null,2)+"\n")
        }
      }finally{await ctx.page.context().close()}
    }
  }
}
