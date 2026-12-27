import { Button, Dialog } from "@agasyanc/palka/ui"
import { binaryAsset } from "../binary_asset"
import type { createEditor } from "../editor"
import { packageSession, type PackageProgress } from "./package/session.mjs"
import type { LocalStorageAdapter } from "./storage"

type Editor=Pick<ReturnType<typeof createEditor>,"openPackage"|"packageThumbnail" | "packageCheckpoint">
type Session=ReturnType<typeof packageSession>

export const isPackage=(name:string)=>/\.magentapack$/i.test(name)

export function packageFiles(url:string,editor:Editor,local:LocalStorageAdapter){
  let worker:Session|undefined
  let controller:AbortController|undefined
  let progress:((details:PackageProgress)=>void)|undefined
  // Load with the editor so local operations still work after going offline.
  // Keep the compiled module available for a fresh worker after cancellation.
  const source=fetch(url).then(async response=>{
    if(!response.ok) throw Error("Cannot load package worker.")
    return URL.createObjectURL(new Blob([await response.blob()],{type:"text/javascript"}))
  }).catch(()=>url)

  function reset(){
    worker?.close(new DOMException("Package operation cancelled.","AbortError"))
    worker=undefined
  }
  function cancel(){ controller?.abort();reset() }
  window.addEventListener("pagehide",event=>{
    if(event.persisted) return
    cancel()
    void source.then(src=>{if(src!==url) URL.revokeObjectURL(src)})
  })

  async function operation(title:string,name:string,task:(session:Session,signal:AbortSignal,
    update:(text:string,fraction?:number)=>void)=>Promise<void>){
    const current=new AbortController()
    controller=current
    const {signal}=current
    const dialog=new Dialog({title,backdropClose:false,onClose:()=>current.abort()})
    dialog.element.id="package-operation"
    const file=document.createElement("strong")
    file.textContent=name
    const bar=document.createElement("progress")
    bar.setAttribute("aria-label",title)
    const status=document.createElement("span")
    status.setAttribute("role","status")
    dialog.body.append(file,bar,status)
    const button=new Button({label:"Cancel",onClick:()=>current.abort()})
    dialog.footer.append(button.element)
    const update=(text:string,fraction?:number)=>{
      status.textContent=text
      if(fraction===undefined) bar.removeAttribute("value")
      else bar.value=Math.min(1,fraction)
    }
    progress=({stage,bytes,total})=>{
      const size=bytes===undefined ? "" : " · "+(bytes/1048576).toFixed(2)+" MiB"
      update(stage+size,total && bytes!==undefined ? bytes/total : undefined)
    }
    update("Preparing…")
    const stop=()=>{reset();dialog.close()}
    signal.addEventListener("abort",stop,{once:true})
    dialog.element.addEventListener("cancel",e=>{e.preventDefault();current.abort()})
    dialog.open()
    try {
      const src=await Promise.race([source,new Promise<never>((_,reject)=>{
        signal.addEventListener("abort",()=>reject(signal.reason),{once:true})
      })])
      signal.throwIfAborted()
      worker??=packageSession(new Worker(src,{type:"module"}),event=>progress?.(event))
      await worker.startup
      signal.throwIfAborted()
      await task(worker,signal,update)
      return !signal.aborted
    } catch(error) {
      reset()
      if(!signal.aborted) throw error
    } finally {
      signal.removeEventListener("abort",stop)
      controller=progress=undefined
      dialog.destroy()
    }
  }

  function open(file:File,opened:()=>void){
    const before=editor.packageCheckpoint()
    return operation("Open package",file.name,async(session,signal,update)=>{
      update("Reading package…")
      const {content,assets}=await session.read(file)
      signal.throwIfAborted()
      const current=editor.packageCheckpoint()
      if(current.session!==before.session || current.version!==before.version)
        throw Error("The document changed. Open the package again.")
      update("Preparing images…")
      await editor.openPackage({content,assets:assets.map(a=>binaryAsset(a.id,a.data))},signal,
        (done,total)=>update("Decoding images · "+(Math.floor(done)+1)+" of "+total,done/total))
    }).then(done=>{if(done) opened()})
  }

  function write(primary:boolean,title:string|undefined,saved:()=>void){
    const snapshot=editor.packageCheckpoint()
    const name=title ?? snapshot.name
    return operation(primary ? "Save package" : "Export package",name,async(session,signal,update)=>{
      const thumbnail=await editor.packageThumbnail(snapshot,signal,update,session.encode)
      update("Preparing changes…")
      const {file}=await session.save(snapshot,{name,rename:name!==snapshot.name,thumbnail},snapshot)
      signal.throwIfAborted()
      await local.write(file)
    }).then(done=>{if(done) saved()})
  }
  return {open,write,cancel}
}
