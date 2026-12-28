import { Button, Dialog } from "@agasyanc/palka/ui"
import type { ImportProgress, ImportWarning } from "./import_plan"

export function reviewImport(warnings:ImportWarning[],signal:AbortSignal){
  return new Promise<boolean>(resolve=>{
    let accepted=false
    const cancel=()=>modal.close()
    const modal=new Dialog({title:"Partial SVG import",onClose(){
      signal.removeEventListener("abort",cancel)
      modal.destroy()
      resolve(accepted)
    }})
    modal.body.append("Some SVG features could not be preserved.")
    const list=document.createElement("ul")
    for(const warning of warnings){
      const row=document.createElement("li")
      row.textContent=warning.feature+" × "+warning.count
      list.append(row)
    }
    modal.body.append(list)
    modal.footer.append(new Button({label:"Cancel",onClick:cancel}).element,
      new Button({label:"Import supported layers",onClick:()=>{accepted=true;modal.close()}}).element)
    signal.addEventListener("abort",cancel,{once:true})
    modal.open()
  })
}

// Keep quick pastes unobtrusive. The modal owns no document state.
export function importProgress(controller:AbortController,name:string){
  let modal:Dialog|undefined
  let bar:HTMLProgressElement,status:HTMLSpanElement
  let label="Reading SVG…",fraction:number|undefined
  function paint(){
    if(!modal) return
    status.textContent=label
    if(fraction===undefined) bar.removeAttribute("value")
    else bar.value=fraction
  }
  const timer=setTimeout(()=>{
    if(controller.signal.aborted) return
    const cancel=()=>controller.abort()
    modal=new Dialog({title:"Import SVG",backdropClose:false,onClose:()=>{if(modal) cancel()}})
    modal.element.id="svg-import-progress"
    const file=document.createElement("strong")
    file.textContent=name
    bar=document.createElement("progress")
    bar.setAttribute("aria-label","Import SVG")
    status=document.createElement("span")
    status.setAttribute("role","status")
    modal.body.append(file,bar,status)
    modal.footer.append(new Button({label:"Cancel",onClick:cancel}).element)
    paint()
    modal.open()
  },90)
  function close(){
    clearTimeout(timer)
    const current=modal
    modal=undefined
    current?.destroy()
  }
  controller.signal.addEventListener("abort",close,{once:true})
  const progress:ImportProgress=(stage,done,total)=>{
    label=stage==="read" ? "Reading SVG…" : stage==="xml" ? "Parsing SVG · "+done.toLocaleString()+" elements" :
      stage==="resolve" ? "Resolving references…" :
      stage==="validate" ? "Checking artwork…" :
      (stage==="frame" ? "Preparing first frame · " : "Preparing geometry · ")+done.toLocaleString()+" elements"
    fraction=stage==="validate" ? 1 : total ? done/total : undefined
    paint()
  }
  return {progress,close}
}
