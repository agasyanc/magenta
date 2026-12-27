import type { createEditor } from "../../editor"
import type { Payload } from "../storage"

export type PackageState=ReturnType<ReturnType<typeof createEditor>["packageCheckpoint"]>
export type PackageProgress={stage:string,bytes?:number,total?:number}
export function packageSession(worker:Worker,progress:(value:PackageProgress)=>void):{
  startup:Promise<unknown>
  encode(pixels:Uint8Array):Promise<Uint8Array>
  read(blob:Blob):Promise<{content:string,assets:{id:string,data:Uint8Array}[]}>
  save(doc:PackageState,handle:{name:string,rename:boolean,thumbnail?:Uint8Array},checkpoint:PackageState):Promise<{file:Payload}>
  close(reason?:Error):void
}
