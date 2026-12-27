import { assetPayload,binaryAsset } from "../binary_asset"
import { parseDocument } from "../document"
import type { Drawing } from "./merge"
import type { Payload } from "./storage"
import { checkThumbnail,pixels } from "./package/images"
import { check,crc32,limits,PackageError,readArchive } from "./package/zip"
import { from64,indexAssets,packageMarker,packageVersion,streamPackage } from "./package/stream.mjs"

export { PackageError,limits } from "./package/zip"
export type PackageDrawing=Drawing & {thumbnail?:Uint8Array}
export type PackageOptions={signal?:AbortSignal,onProgress?:(bytes:number)=>void,onPacking?:(done:number,total:number)=>void}
type Resource={id:string,path:string}

function manifest(text:string){
  const value=JSON.parse(text)
  check(value?.format===packageMarker,"manifest","Missing Magenta package marker.")
  check(value.version===packageVersion,"version","Unsupported Magenta package version.")
  check(Array.isArray(value.resources) && Object.keys(value).length===3,"manifest","Invalid package manifest.")
  check(value.resources.length<=limits.resources,"limit","Too many resource IDs.")
  const ids=new Set<string>(),paths=new Set<string>()
  for(const item of value.resources){
    check(typeof item?.id==="string" && item.id && !ids.has(item.id) && Object.keys(item).length===2 &&
      typeof item.path==="string" && (paths.has(item.path) || item.path==="assets/"+paths.size),
      "manifest","Invalid resource ID or path.")
    ids.add(item.id)
    paths.add(item.path)
  }
  check(paths.size<=limits.originals,"limit","Too many image originals.")
  return {resources:value.resources as Resource[],paths}
}

function scene({content,assets}:Drawing){
  try {
    const json=JSON.parse(content)
    check(Array.isArray(json?.assets) && !json.assets.length && !assets.some(a=>a.id===json.id) &&
      (json.version!==1 || !assets.length),"scene","Invalid package asset table.")
    parseDocument(content,assets)
  } catch(error) {
    if(error instanceof PackageError) throw error
    throw new PackageError("scene","Invalid or unsupported Magenta document.")
  }
}

function preview(data?:Uint8Array){
  if(!data) return
  check(data.length<=limits.thumbnail,"limit","Thumbnail exceeds 1 MiB.")
  checkThumbnail(data)
}

async function read({blob}:Payload,{signal,onProgress}:PackageOptions={}):Promise<PackageDrawing>{
  try {
    const entries=await readArchive(blob,signal,onProgress)
    const decoder=new TextDecoder("utf-8",{fatal:true})
    const {paths,resources}=manifest(decoder.decode(entries.get("manifest.json")))
    const thumbnail=entries.get("thumbnail.png")
    preview(thumbnail)
    if(thumbnail && typeof createImageBitmap==="function"){
      try {
        const bitmap=await createImageBitmap(new Blob([new Uint8Array(thumbnail)],{type:"image/png"}))
        bitmap.close()
      } catch {
        throw new PackageError("image","Cannot decode PNG thumbnail.")
      }
      signal?.throwIfAborted()
    }
    check(entries.size===2+paths.size+Number(!!thumbnail),"manifest","Unexpected or missing package entry.")
    let total=0
    for(const path of paths){
      const bytes=entries.get(path)
      check(bytes,"manifest","Missing image original.")
      total+=pixels(bytes)
      check(total<=limits.totalPixels,"limit","Package exceeds the image pixel budget.")
    }
    const assets=resources.map(({id,path})=>binaryAsset(id,entries.get(path)!))
    const content=decoder.decode(entries.get("document.json"))
    scene({content,assets})
    signal?.throwIfAborted()
    return {content,assets,thumbnail}
  } catch(error) {
    signal?.throwIfAborted()
    if(error instanceof PackageError) throw error
    throw new PackageError("archive","Cannot decode Magenta package.")
  }
}

function prepare(file:PackageDrawing){
  const {content,thumbnail}=file
  check(content.length<=limits.scene,"limit","Scene too large.")
  const sceneSize=new Blob([content]).size
  let size=sceneSize+(thumbnail?.length ?? 0)
  check(sceneSize<=limits.scene && file.assets.length<=limits.resources,
    "limit","Scene or resource table too large.")
  preview(thumbnail)
  // A CRC is just a bucket key. Byte equality decides whether to share a path.
  const buckets=new Map<number,Uint8Array[]>()
  const seen=new Map<string|Uint8Array,Uint8Array>()
  let total=0
  const assets=file.assets.map(asset=>{
    const payload=assetPayload(asset)
    let data=seen.get(payload)
    if(!data){
      check(payload.length<=(typeof payload==="string" ? 4*Math.ceil(limits.original/3) : limits.original),
        "limit","Image original too large.")
      const bytes=typeof payload==="string" ? from64(payload) : payload
      check(bytes.length<=limits.original,"limit","Image original too large.")
      const key=crc32(bytes)
      const bucket=buckets.get(key) ?? []
      data=bucket.find(other=>other.length===bytes.length && other.every((v,i)=>bytes[i]===v))
      if(!data){
        data=bytes
        total+=pixels(bytes)
        size+=bytes.length
        check(total<=limits.totalPixels && size<=limits.expanded,"limit","Package exceeds resource limits.")
        bucket.push(bytes)
        buckets.set(key,bucket)
      }
      seen.set(payload,data)
    }
    return {id:asset.id,data}
  })
  const text=indexAssets(assets).manifest
  const length=new TextEncoder().encode(text).length
  check(length<=limits.manifest && size+length<=limits.expanded,"limit","Package exceeds metadata or size limits.")
  manifest(text)
  scene(file)
  return {content,assets,thumbnail,inputBytes:size+length}
}

async function writeTo(file:PackageDrawing,sink:{write(chunk:Uint8Array):Promise<void>},
  {signal,onProgress,onPacking}:PackageOptions={}){
  signal?.throwIfAborted()
  let prepared
  try { prepared=prepare(file) }
  catch(error){
    if(error instanceof PackageError) throw error
    throw new PackageError("image","Invalid encoded image data.")
  }
  let written=0,consumed=0
  const stats=await streamPackage(prepared,1,{async write(chunk){
    check(written+chunk.length<=limits.archive,"limit","Package exceeds 128 MiB.")
    await sink.write(chunk)
    written+=chunk.length
    onProgress?.(written)
  }},signal,onPacking ? bytes=>{consumed+=bytes;onPacking(consumed,prepared.inputBytes)} : undefined)
  signal?.throwIfAborted()
  return stats
}

const mime="application/vnd.magenta.package+zip"
async function write(name:string,file:PackageDrawing,options?:PackageOptions):Promise<Payload>{
  const chunks:Uint8Array<ArrayBuffer>[]=[]
  await writeTo(file,{async write(chunk){ chunks.push(chunk.slice()) }},options)
  const base=name.replace(/[\x00-\x1f\\/:*?"<>|]/g,"_").trim().slice(0,120) || "Untitled"
  return {name:base+".magentapack",blob:new Blob(chunks,{type:mime})}
}

// Async adapter. Callers own writeTo's sink and commit/abort it.
export const packageFormat={extensions:["magentapack"],mime,read,write,writeTo}
