import { Zip, ZipDeflate, ZipPassThrough } from "fflate"
import { extensions, type exportSession, type Settings } from "./export_session"
import { exportName } from "./formats"
import { fixZipDirectory } from "./package/stream.mjs"

type Session=ReturnType<typeof exportSession>
type Options=Omit<Settings,"scale">

export function batchEntries(frames:Session["areas"],scales:number[],format:Settings["format"]) {
  const used=new Set<string>(),next=new Map<string,number>()
  return frames.map(area=>{
    // Leave room for suffixes even with four-byte Unicode characters.
    const base=Array.from(exportName(area.name.normalize("NFC"))).slice(0,54).join("").replace(/^[. ]+/,"") || "Frame"
    const key=base.toLowerCase()
    let n=next.get(key) ?? 1
    let name=base
    while (used.has(name.toLowerCase())) name=base+" ("+(++n)+")"
    used.add(name.toLowerCase())
    next.set(key,n)
    return {area,files:scales.map(scale=>({scale,name:name+"@"+scale+"x."+extensions[format]}))}
  })
}

// Drain each ZIP chunk into the browser's Blob storage before rendering
// the next image. Only the completed archive reaches the download adapter.
export async function renderBatch(session:Session,entries:ReturnType<typeof batchEntries>,options:Options,
  signal:AbortSignal,progress:(done:number,name:string)=>void) {
  const stream=new TransformStream<Uint8Array,Uint8Array>()
  const writer=stream.writable.getWriter()
  const result=new Response(stream.readable,{headers:{"Content-Type":"application/zip"}}).blob()
  void result.catch(()=>{}) // abort also rejects the consumer
  const pending:Uint8Array[]=[]
  let bytes=0,done=0,current=""
  const zip=new Zip((error,data,final)=>{
    if (error) throw error
    bytes+=data.length
    if (bytes>=0xffffffff) throw Error("ZIP exceeds 4 GB. Select fewer frames.")
    if (final) fixZipDirectory(data)
    pending.push(data)
  })
  async function drain() {
    for (const part of pending) {
      signal.throwIfAborted()
      await writer.write(part)
    }
    pending.length=0
  }
  try {
    for (const {area,files} of entries) {
      signal.throwIfAborted()
      current=files[0].name
      progress(done,current)
      const plan=await session.prepare(area)
      signal.throwIfAborted()
      for (const {name,scale} of files) {
        current=name
        progress(done,name)
        await new Promise(resolve=>setTimeout(resolve,0))
        signal.throwIfAborted()
        const blob=await plan.render({...options,scale})
        signal.throwIfAborted()
        const file=options.format==="SVG" ? new ZipDeflate(name,{level:1}) : new ZipPassThrough(name)
        zip.add(file)
        const chunk=256*1024
        for (let i=0;i<blob.size;i+=chunk) {
          const data=await blob.slice(i,i+chunk).arrayBuffer()
          signal.throwIfAborted()
          file.push(new Uint8Array(data),i+chunk>=blob.size)
          await drain()
        }
        done++
      }
    }
    progress(done,"Finishing ZIP…")
    zip.end()
    await drain()
    await writer.close()
    return await result
  } catch (error) {
    zip.terminate()
    await writer.abort(error).catch(()=>{})
    signal.throwIfAborted()
    throw Error(current+" — "+(error instanceof Error ? error.message : "Export failed."))
  }
}
