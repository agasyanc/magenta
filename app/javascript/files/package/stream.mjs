import { Zip, ZipDeflate, ZipPassThrough } from "fflate"

export const packageMarker="magenta-package"
export const packageVersion=1
export const from64=data=>Uint8Array.fromBase64 ? Uint8Array.fromBase64(data) :
  Uint8Array.from(atob(data),c=>c.charCodeAt(0))

// Keep each ID, even when two IDs address the same original. Image payloads
// are already compressed. Deflate only the scene and the small index.
export function indexAssets(assets) {
  const paths=new Map()
  const resources=assets.map(({id,data})=>{
    if(!paths.has(data)) {
      const path="assets/"+paths.size
      paths.set(data,path)
    }
    return {id,path:paths.get(data)}
  })
  return {paths,manifest:JSON.stringify({format:packageMarker,version:packageVersion,resources})}
}

// fflate 0.8.4 writes bit 3 only in streaming local headers. The final
// chunk contains the whole central directory and a 22-byte ZIP32 footer.
// Our entries have UTF-8 names without comments or extra fields.
export function fixZipDirectory(data){
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
  const end=data.length-22
  let pos=0
  while(pos<end){
    if(pos+46>end || view.getUint32(pos,true)!==0x02014b50) throw Error("Invalid ZIP directory output.")
    data[pos+8]|=8
    pos+=46+view.getUint16(pos+28,true)
  }
  if(pos!==end || view.getUint32(end,true)!==0x06054b50) throw Error("Invalid ZIP footer output.")
}

// Encoding and ZIP callbacks are synchronous. Drain between pushes so a
// slow destination cannot queue the rest of the archive in memory.
export async function streamPackage({content,assets,thumbnail},level,writer,signal,onInput) {
  if(!Number.isInteger(level) || level<0 || level>9) throw RangeError("Invalid compression level")
  const {paths,manifest}=indexAssets(assets)
  const buffer=new Uint8Array(256*1024)
  let used=0,bytes=0,writes=0,writeMs=0
  async function flush(){
    signal?.throwIfAborted()
    if(!used) return
    const start=performance.now()
    await writer.write(buffer.subarray(0,used))
    writeMs+=performance.now()-start
    bytes+=used
    writes++
    used=0
  }
  const pending=[]
  const zip=new Zip((error,data,final)=>{
    if(error) throw error
    if(final) fixZipDirectory(data)
    pending.push(data)
  })
  async function drain(){
    signal?.throwIfAborted()
    for(const data of pending){
      for(let pos=0;pos<data.length;){
        const n=Math.min(data.length-pos,buffer.length-used)
        buffer.set(data.subarray(pos,pos+n),used)
        used+=n
        pos+=n
        if(used===buffer.length) await flush()
      }
    }
    pending.length=0
  }
  function entry(name,compression){
    const file=compression ? new ZipDeflate(name,{level:compression}) : new ZipPassThrough(name)
    file.mtime=new Date(2000,0,1)
    zip.add(file)
    return file
  }
  async function json(name,value,compression){
    const file=entry(name,compression)
    const encoder=new TextEncoder()
    const block=new Uint8Array(128*1024)
    let offset=0
    do {
      const {read,written}=encoder.encodeInto(value.slice(offset),block)
      offset+=read
      file.push(block.subarray(0,written),offset===value.length)
      await drain()
      onInput?.(written)
    } while(offset<value.length)
  }
  await json("document.json",content,level)
  for(const [data,path] of paths){
    const file=entry(path,0)
    // A multiple of four keeps Base64 groups intact across boundaries.
    const step=128*1024
    for(let i=0;i<data.length;i+=step){
      const bytes=typeof data==="string" ? from64(data.slice(i,i+step)) : data.subarray(i,i+step)
      file.push(bytes,i+step>=data.length)
      await drain()
      onInput?.(bytes.length)
    }
    if(!data.length) throw Error("Empty original")
  }
  if(thumbnail){
    entry("thumbnail.png",0).push(thumbnail,true)
    await drain()
    onInput?.(thumbnail.length)
  }
  await json("manifest.json",manifest,1)
  zip.end()
  await drain()
  await flush()
  return {bytes,writes,writeMs}
}
