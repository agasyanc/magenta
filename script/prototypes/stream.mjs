import { streamPackage } from "../../app/javascript/files/package/stream.mjs"
export { streamPackage }

export async function writePackage(file,level,handle){
  const writer=await handle.createWritable()
  try {
    const stats=await streamPackage(file,level,writer)
    await writer.close()
    return stats
  } catch(error) {
    await writer.abort().catch(()=>{})
    throw error
  }
}
