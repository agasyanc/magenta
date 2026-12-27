// The portable format is a small ZIP32 subset. Never extract paths or
// allocate from an entry header before preflighting the entire directory.
const MiB=1024*1024
export const limits=Object.freeze({
  archive:128*MiB,expanded:128*MiB,scene:32*MiB,manifest:MiB,thumbnail:MiB,
  original:64*MiB,originals:4096,resources:8192,side:16384,pixels:64*MiB,totalPixels:128*MiB
})
export type PackageErrorCode="archive"|"limit"|"integrity"|"manifest"|"version"|"scene"|"image"
export class PackageError extends Error {
  constructor(readonly code:PackageErrorCode,message:string){ super(message) }
}
export function check(ok:unknown,code:PackageErrorCode="archive",message="Invalid Magenta ZIP container."): asserts ok {
  if(!ok) throw new PackageError(code,message)
}

const crcTable=Uint32Array.from({length:256},(_,i)=>{
  for(let j=0;j<8;j++) i=(i>>>1)^((i&1) ? 0xedb88320 : 0)
  return i
})
export function crc32(bytes:Uint8Array){
  let crc=-1
  for(let i=0;i<bytes.length;i++) crc=crcTable[(crc^bytes[i])&255]^(crc>>>8)
  return (crc^-1)>>>0
}

type Entry={name:string,offset:number,flags:number,method:number,crc:number,size:number,packed:number}
function directory(bytes:Uint8Array){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const u16=(i:number)=>view.getUint16(i,true)
  const u32=(i:number)=>view.getUint32(i,true)
  const end=bytes.length-22
  check(end>=0 && u32(end)===0x06054b50 && !u32(end+4) && !u16(end+20))
  const count=u16(end+10),start=u32(end+16)
  check(count===u16(end+8) && start+u32(end+12)===end)
  check(count>=2 && count<=limits.originals+3,"limit","Invalid package entry count.")
  const records:Entry[]=[],names=new Set<string>()
  let pos=start,total=0
  for(let i=0;i<count;i++){
    check(pos+46<=end && u32(pos)===0x02014b50)
    const flags=u16(pos+8),method=u16(pos+10),len=u16(pos+28)
    check(u16(pos+6)<=20 && !(flags & ~0x80e) && (method===0 || method===8))
    check(!u32(pos+30) && !u16(pos+34) && len<=32 && pos+46+len<=end)
    const name=String.fromCharCode(...bytes.subarray(pos+46,pos+46+len))
    const json=name==="manifest.json" || name==="document.json"
    check(json || name==="thumbnail.png" || /^assets\/(0|[1-9][0-9]*)$/.test(name))
    check(!names.has(name) && (json || method===0))
    names.add(name)
    const packed=u32(pos+20),size=u32(pos+24)
    const max=name==="document.json" ? limits.scene : name==="manifest.json" ? limits.manifest :
      name==="thumbnail.png" ? limits.thumbnail : limits.original
    total+=size
    check(size>0 && size<=max && total<=limits.expanded,"limit","Package exceeds expanded size limits.")
    check(method!==0 || size===packed)
    records.push({name,flags,method,packed,size,crc:u32(pos+16),offset:u32(pos+42)})
    pos+=46+len
  }
  check(pos===end && names.has("manifest.json") && names.has("document.json"))
  let cursor=0
  for(const entry of records.sort((a,b)=>a.offset-b.offset)){
    const {offset:p,flags,method,packed,size,name,crc}=entry
    check(p===cursor && p+30+name.length<=start && u32(p)===0x04034b50)
    check(u16(p+4)<=20 && flags===u16(p+6) && method===u16(p+8) && !u16(p+28))
    check(u16(p+26)===name.length && String.fromCharCode(...bytes.subarray(p+30,p+30+name.length))===name)
    entry.offset=p+30+name.length
    cursor=entry.offset+packed
    check(cursor<=start)
    let values=p+14
    if(flags&8){
      check(!u32(values) && !u32(values+4) && !u32(values+8))
      check(cursor+16<=start && u32(cursor)===0x08074b50)
      values=cursor+4
      cursor+=16
    }
    check(u32(values)===crc && u32(values+4)===packed && u32(values+8)===size)
  }
  check(cursor===start)
  return records
}

async function inflate(bytes:Uint8Array<ArrayBuffer>,size:number,signal?:AbortSignal){
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"),{signal}).getReader()
  const result=new Uint8Array(size)
  let offset=0
  try {
    while(true){
      const {done,value}=await reader.read()
      if(done) break
      check(offset+value.length<=size,"limit","Inflated data exceeds the declared size.")
      result.set(value,offset)
      offset+=value.length
    }
    check(offset===size)
    return result
  } finally { await reader.cancel().catch(()=>{}) }
}

export async function readArchive(blob:Blob,signal?:AbortSignal,onProgress?:(bytes:number)=>void){
  signal?.throwIfAborted()
  check(blob.size<=limits.archive,"limit","Package exceeds 128 MiB.")
  const bytes=new Uint8Array(await blob.arrayBuffer())
  signal?.throwIfAborted()
  const entries=new Map<string,Uint8Array>()
  for(const {name,offset,packed,size,method,crc} of directory(bytes)){
    signal?.throwIfAborted()
    const source=bytes.subarray(offset,offset+packed)
    // Detach originals so one retained asset cannot pin the whole ZIP.
    const data=method===0 ? source.slice() : await inflate(source,size,signal)
    check(crc32(data)===crc,"integrity","Package checksum mismatch.")
    entries.set(name,data)
    onProgress?.(offset+packed)
    signal?.throwIfAborted()
  }
  return entries
}
