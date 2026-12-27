import { encodePreview } from "./files/package/preview"
import { assetPayload,binaryAsset } from "./binary_asset"
import { packageFormat } from "./files/package"
import { attachMirror } from "./files/package/mirror.mjs"

function report(stage,total){
  let last=-Infinity
  return (bytes,expected=total)=>{
    const time=performance.now()
    if(time-last<50 && bytes!==expected) return
    last=time
    self.postMessage({progress:{stage,bytes,total:expected}})
  }
}

async function read(blob) {
  const {content,assets}=await packageFormat.read({name:"",blob},{onProgress:report("Reading",blob.size)})
  const originals=assets.map(asset=>({id:asset.id,data:assetPayload(asset)}))
  return {drawing:{content,assets:originals},transfer:[...new Set(originals.map(a=>a.data.buffer))]}
}

async function write({content,assets},level,{name,rename,thumbnail}) {
  self.postMessage({progress:{stage:"Checking document"}})
  if(rename) content=JSON.stringify({...JSON.parse(content),name})
  const drawing={content,thumbnail,assets:assets.map(a=>binaryAsset(a.id,a.data))}
  const file=await packageFormat.write(name,drawing,{onPacking:report("Packing")})
  return {file}
}

attachMirror(self,write,read,encodePreview)
