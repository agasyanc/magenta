import { binaryAsset } from "../../app/javascript/binary_asset"
import { packageSession,openPackage } from "../../script/prototypes/session.mjs"
import { pack, unpack } from "../../script/prototypes/container.mjs"
import { nativeFormat } from "../../app/javascript/files/formats"

async function saveWorker(file,level,handle){
  const worker=new Worker("/benchmark-pack.js")
  try {
    return await new Promise((resolve,reject)=>{
      worker.onerror=e=>reject(Error(e.message))
      worker.onmessageerror=()=>reject(Error("Cannot receive worker result"))
      worker.onmessage=({data})=>data.error ? reject(Error(data.error)) : resolve(data)
      worker.postMessage({file,level,handle})
    })
  } finally { worker.terminate() }
}

// OPFS gives both adapters the same measurable write/close boundary.
export function attach(editor,canvas,refresh) {
  const input=document.createElement("input")
  input.type="file"
  input.id="benchmark-file"
  input.hidden=true
  document.body.append(input)
  let output,session,replacement
  const now=()=>performance.now()
  window.probe={
    async init(persistent){
      const root=await navigator.storage.getDirectory()
      output=await root.getFileHandle("benchmark-output",{create:true})
      if(persistent){
        const start=now()
        session=packageSession(new Worker("/benchmark-session.js"))
        await session.startup
        return now()-start
      }
      return 0
    },
    close(){session?.close()},
    async open(zip){
      const start=now()
      const file=input.files[0]
      const source=zip ? await file.arrayBuffer() : await nativeFormat.read({name:file.name,blob:file})
      const loaded=now()
      const parts=session ? openPackage(new Uint8Array(source)) : zip ? unpack(new Uint8Array(source)) : {content:source}
      const decoded=now()
      editor.openFile(parts.content,parts.assets)
      const committed=now()
      const frame=await new Promise(resolve=>{
        canvas.addEventListener("magenta:frame",e=>resolve(e.detail),{once:true})
        refresh()
      })
      const end=now()
      if(frame.kind!=="detail" || !frame.gpu || !editor.sharedReady()) throw Error("Incomplete open")
      return {ms:end-start,read:loaded-start,decode:zip ? decoded-loaded : null,commit:committed-decoded,
        render:end-committed,frame:frame.frameMs}
    },
    async edit(kind){
      if(kind==="replace"){
        const surface=document.createElement("canvas")
        surface.width=surface.height=16
        const ctx=surface.getContext("2d")
        ctx.fillStyle="#ec008c"
        ctx.fillRect(0,0,16,16)
        const blob=await new Promise(resolve=>surface.toBlob(resolve))
        replacement=binaryAsset(editor.document().assets[0].id,new Uint8Array(await blob.arrayBuffer()))
      }
      editor.edit(replacement)
    },
    async save(format){
      const start=now()
      let last=start,gap=0
      function tick(){
        const time=now()
        gap=Math.max(gap,time-last)
        last=time
      }
      const timer=setInterval(tick,4)
      try {
        if(session){
          const job=session.save(editor.document(),output,format==="indexed" ? editor.packageCheckpoint() :
            format==="incremental" ? editor.checkpoint() : undefined)
          const dispatch=now()-start
          const stats=await job
          tick()
          return {ms:last-start,dispatch,gap,...stats}
        }
        const file=format==="json" ? editor.exportFile() : editor.parts()
        const serialized=now()
        if(format.startsWith("worker")){
          const stats=await saveWorker(file,Number(format.slice(6)),output)
          tick()
          return {ms:last-start,serialize:serialized-start,worker:last-serialized,gap,...stats}
        }
        const blob=format==="zip" ? new Blob([pack(file.content,file.assets)]) : nativeFormat.write(file)
        const encoded=now()
        const writer=await output.createWritable()
        await writer.write(blob)
        await writer.close()
        tick()
        return {ms:last-start,serialize:serialized-start,encode:encoded-serialized,write:last-encoded,bytes:blob.size,gap}
      } finally { clearInterval(timer) }
    },
    async verify(zip){
      const file=await output.getFile()
      const {content,assets}=zip ? unpack(new Uint8Array(await file.arrayBuffer())) : {content:await file.text()}
      const result=JSON.parse(content)
      if(assets) result.assets=assets
      const canonical=editor.exportFile().content
      if(JSON.stringify(result)!==canonical) throw Error("Saved document differs from editor")
      const original=zip ? unpack(new Uint8Array(await input.files[0].arrayBuffer())) : JSON.parse(await input.files[0].text())
      if(replacement) original.assets[0]=replacement
      if(JSON.stringify(original.assets)!==JSON.stringify(result.assets)) throw Error("Original assets changed")
      return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(canonical)))).join("-")
    }
  }
}
