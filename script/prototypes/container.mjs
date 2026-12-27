// Experimental, for trusted benchmark fixtures only. No user-facing importer.
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate"

import { from64, indexAssets, packageMarker, packageVersion } from "../../app/javascript/files/package/stream.mjs"
export { from64, indexAssets }
const to64=bytes=>bytes.toBase64 ? bytes.toBase64() : Buffer.from(bytes).toString("base64")

export function pack(content,assets) {
  const {paths,manifest}=indexAssets(assets)
  const files={"document.json":strToU8(content)}
  for(const [data,path] of paths) files[path]=[from64(data),{level:0}]
  files["manifest.json"]=strToU8(manifest)
  return zipSync(files,{level:1,mtime:new Date(2000,0,1)})
}

export function unpack(bytes,decode=to64) {
  const files=unzipSync(bytes)
  const manifest=JSON.parse(strFromU8(files["manifest.json"]))
  if(manifest.format!==packageMarker || manifest.version!==packageVersion) throw Error("Unsupported package")
  const data=new Map(),ids=new Set()
  const assets=manifest.resources.map(({id,path})=>{
    if(typeof id!=="string" || !id || ids.has(id) || !/^assets\/\d+$/.test(path) || !files[path]?.length)
      throw Error("Invalid resource")
    ids.add(id)
    if(!data.has(path)) data.set(path,decode(files[path]))
    return {id,data:data.get(path)}
  })
  return {content:strFromU8(files["document.json"]),assets}
}
