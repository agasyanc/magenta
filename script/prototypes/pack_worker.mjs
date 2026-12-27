import { writePackage } from "./stream.mjs"

self.onmessage=async({data:{file,level,handle}})=>{
  try {
    self.postMessage(await writePackage(file,level,handle))
  } catch(error) {
    self.postMessage({error:String(error)})
  }
}
