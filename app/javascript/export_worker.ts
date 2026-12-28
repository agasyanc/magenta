import CanvasKitInit from "canvaskit-wasm"
import { Color } from "@agasyanc/palka/color"
import { binaryAsset } from "./binary_asset"
import { parseDocument, viewPage } from "./document"
import { loadFonts } from "./text"
import { exportEngine } from "./files/export_engine"
import type { Command, Reply } from "./files/export_session"

const reply=(data:Reply)=>postMessage(data)
async function open({runtime,snapshot}:Extract<Command,{kind:"open"}>) {
  reply({stage:"Loading renderer…"})
  const loading=CanvasKitInit({locateFile:()=>runtime.wasm})
  const assets=snapshot.assets.map(({id,data})=>typeof data==="string"?{id,data}:binaryAsset(id,data))
  const doc=viewPage(parseDocument(snapshot.content,assets),snapshot.pageId)
  const kit=await loading
  kit.setDecodeCacheLimitBytes(8*1024*1024)
  const text=(doc.book?.pages ?? [doc]).some(page=>page.objects.some(item=>item.type==="text"))
  const fonts=await loadFonts(kit,text ? runtime.fonts : [])
  return exportEngine(kit,fonts,doc,snapshot.time,snapshot.view,(stage,fraction)=>reply({stage,fraction}))
}

let engine:ReturnType<typeof open>
let plan:ReturnType<Awaited<typeof engine>["prepare"]>|undefined
self.onmessage=async({data}:MessageEvent<Command>)=>{
  try {
    if (data.kind==="open") {
      engine=open(data)
      return
    }
    const renderer=await engine
    if (data.kind==="release") {
      plan=undefined
      renderer.releaseFrame()
    } else if (data.kind==="prepare") {
      plan=undefined
      plan=renderer.prepare(data.target)
      reply({result:plan.box.to_xywh})
    } else {
      if (!plan) throw Error("Missing export target.")
      const rgba=data.options.background
      const background=rgba && new Color(rgba[0],rgba[1],rgba[2],rgba[3])
      reply({result:await plan.render({...data.options,background})})
    }
  } catch (error) {
    reply({error:error instanceof Error ? error.message : "Export failed."})
  }
}
