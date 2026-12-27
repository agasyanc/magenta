// Test-only hooks into the real file controller. No substitute codec or sink.
export function attach(editor,canvas,refresh){
  const input=document.createElement("input")
  input.type="file"
  input.id="benchmark-file"
  input.hidden=true
  document.body.append(input)
  const now=()=>performance.now()
  async function timed(task){
    const start=now()
    let last=start,gap=0
    const tick=()=>{const at=now();gap=Math.max(gap,at-last);last=at}
    const timer=setInterval(tick,4)
    try{
      const data=await task(start)
      tick()
      return {ms:last-start,gap,...data}
    } finally {clearInterval(timer)}
  }
  function frame(){
    return new Promise(resolve=>{
      canvas.addEventListener("magenta:frame",e=>resolve(e.detail),{once:true})
      refresh()
    })
  }
  const probe=window.probe={
    async open(zip){
      probe.stats={}
      return timed(async start=>{
        const session=editor.packageCheckpoint().session
        await probe.openLocal(input.files[0])
        const committed=now()
        if(editor.packageCheckpoint().session===session) throw Error(document.querySelector("#notifications").innerText)
        const rendered=await frame()
        if(rendered.kind!=="detail" || !rendered.gpu) throw Error("Incomplete open")
        const read=zip ? probe.stats.readAt-start : 0
        return {read:zip ? read : undefined,commit:committed-start-read,render:now()-committed,frame:rendered.frameMs}
      })
    },
    async save(zip){
      probe.stats={}
      return timed(async()=>{
        if(zip) await probe.downloadPackage(true)
        else await probe.download("magenta",true)
        if(zip && !Number.isFinite(probe.stats.worker)) throw Error(document.querySelector("#notifications").innerText)
        return probe.stats
      })
    },
    async cold(){
      editor.openFile(editor.exportFile().content)
      await frame()
      probe.verify=editor.verify
      try{return await probe.save(true)} finally {delete probe.verify}
    },
    async move(){
      editor.edit()
      await frame()
    },
    async burst(count){
      const samples=[]
      for(let i=0;i<count;i++) samples.push(await probe.save(true))
      return {count,ms:samples.reduce((n,s)=>n+s.ms,0),gap:Math.max(...samples.map(s=>s.gap))}
    },
    async settle(){
      await new Promise(resolve=>setTimeout(resolve,31500))
    }
  }
}
