import { Color } from "@agasyanc/palka/color"
import { applyNumberChange, type NumberChange } from "@agasyanc/palka/number"
import { Button, ColorInput, Dialog, Input, NumberInput, Select, Slider } from "@agasyanc/palka/ui"
import { batchControls } from "./export_batch_controls"
import { exportName } from "./formats"
import { extensions, type ExportFormat, type exportSession } from "./export_session"
import type { LocalStorageAdapter } from "./storage"

type Session=ReturnType<typeof exportSession>

export function exportDialog(session:Session,local:LocalStorageAdapter,closed:()=>void) {
  let batch:ReturnType<typeof batchControls>|undefined
  let running:AbortController|undefined
  let disposed=false
  let index=session.initial,scale=1,customName=false
  let format:ExportFormat="PNG",generation=0
  const qualities={JPEG:90,WebP:85}
  let prepared:Awaited<ReturnType<Session["prepare"]>>|undefined
  let lastPNG:{key:string,blob:Blob}|undefined
  let url:string|undefined,output:Blob|undefined,timer:number|undefined
  function reset() {
    session.interrupt()
    exact.element.hidden=progress.hidden=stop.element.hidden=true
    generation++
    clearTimeout(timer)
    download.disabled=true
    output=undefined
    preview.removeAttribute("src")
    if (url) URL.revokeObjectURL(url)
    url=undefined
  }
  const modal=new Dialog({title:"Export",onClose(){
    disposed=true
    running?.abort()
    batch?.destroy()
    lastPNG=undefined
    prepared=undefined
    reset()
    for (const control of [area,formatPicker,quality,filename,multiplier,width,height,background,color,opaque,...presets,stop,exact,cancel,download]) control.destroy()
    // Chromium can retain a detached image through its viewport listener.
    // Disconnect it from the dialog and release the dialog's own handlers.
    preview.remove()
    modal.destroy()
    session.dispose()
    closed()
  }})
  modal.element.id="artwork-export"
  const preview=document.createElement("img")
  preview.alt="PNG preview"
  const stage=document.createElement("div")
  stage.className="export-stage"
  const status=document.createElement("span")
  status.setAttribute("role","status")
  const details=document.createElement("figcaption")
  const figure=document.createElement("figure")
  const progress=document.createElement("progress")
  progress.hidden=true
  progress.setAttribute("aria-label","Export progress")
  const stop=new Button({label:"Stop preview",onClick:()=>{
    if (stop.element.textContent==="Retry") {area.element.focus();return prepare()}
    reset()
    message("Preview cancelled.")
    stop.element.textContent="Retry"
    stop.element.hidden=false
  }})
  stop.element.classList.add("export-stop")
  stop.element.hidden=true
  stage.append(preview,status,progress,stop.element)
  session.progress=(stage,fraction)=>{
    if (disposed || running || area.value==="batch") return
    message(stage)
    stop.element.textContent="Stop preview"
    stop.element.hidden=progress.hidden=false
    if (fraction===undefined) progress.removeAttribute("value")
    else progress.value=fraction
  }
  const exact=new Button({label:"View SVG",onClick:async()=>{
    if (!output || format!=="SVG") return
    const current=generation
    const src=URL.createObjectURL(output)
    const previous=url
    area.element.focus()
    url=src
    exact.element.hidden=true
    preview.src=src
    try {
      await preview.decode()
      if (previous) URL.revokeObjectURL(previous)
      if (current!==generation) return
      preview.alt="SVG preview"
      details.textContent=details.textContent?.replace(" · Scene preview","") ?? ""
    } catch {
      if (current===generation && previous) {
        preview.src=url=previous
        details.textContent="SVG preview unavailable · Showing scene"
      } else if (previous) URL.revokeObjectURL(previous)
      URL.revokeObjectURL(src)
    }
  }})
  exact.element.hidden=true
  exact.element.classList.add("export-exact")
  const caption=document.createElement("div")
  caption.className="export-caption"
  caption.append(details,exact.element)
  figure.append(stage,caption)
  const controls=document.createElement("section")
  const options=session.areas.map(({label},i)=>({label,value:String(i)}))
  if (session.areas.some(a=>a.target.kind==="frame")) options.splice(1,0,{label:"Multiple frames…",value:"batch"})
  const area=new Select<string>({label:"Export area",value:String(index),
    options,
    onChange:value=>{
      index=Number(value)
      if (value==="batch" && !batch) {
        batch=batchControls(session,()=>update())
        figure.after(batch.panel)
        filename.root.after(batch.archive)
        scales.after(batch.scales)
      }
      if (index>=0 && !customName) filename.sync(session.areas[index].name)
      prepare()
    }})
  const formatPicker=new Select<ExportFormat>({label:"Format",value:format,
    options:(Object.keys(extensions) as ExportFormat[]).map(value=>({value,label:value})),
    onChange:value=>{
      if (value==="JPEG") opaque.sync(new Color(color.value.r,color.value.g,color.value.b))
      if (format==="JPEG") color.sync(new Color(opaque.value.r,opaque.value.g,opaque.value.b,color.value.alpha))
      format=value
      filename.root.querySelector(".palka-unit")!.textContent="."+extensions[format]
      download.element.textContent="Download "+(area.value==="batch"?"ZIP":format)
      quality.root.hidden=format!=="JPEG" && format!=="WebP"
      if (format==="JPEG" || format==="WebP") quality.sync(qualities[format])
      background.element.options[0].textContent=format==="JPEG" ? "White" : "Transparent"
      showBackground()
      update()
    }})
  const quality=new Slider({label:"Quality",min:1,max:100,step:1,value:90,showValue:true,format:n=>n+"%",
    onPreview:()=>update(180),onCancel:()=>update(),onCommit:value=>{
      if (format==="JPEG" || format==="WebP") qualities[format]=value
      update()
    }})
  quality.root.hidden=true
  const filename=new Input({label:"File name",unit:".png",value:session.areas[index].name,
    onCommit:()=>{customName=!!filename.value.trim();filename.sync(baseName())}})
  function baseName() {
    return exportName(filename.value.trim().replace(/\.(png|jpe?g|webp|svg)$/i,"") || session.areas[index].name)
  }
  function change(axis:"scale"|"width"|"height",change:NumberChange) {
    if (!prepared) return
    const unit=axis==="scale" ? 1 : prepared.box[axis]
    const value=applyNumberChange(axis==="scale" ? scale : Math.round(unit*scale),change)
    const next=value===null || value<=0 ? scale : axis==="scale" ? value : Math.max(1,Math.round(value))/unit
    if (Number.isFinite(next) && next>0) scale=next
    update()
  }
  const multiplier=new NumberInput({label:"Scale",unit:"×",step:.25,onCommit:c=>change("scale",c)})
  const width=new NumberInput({label:"Width",unit:"px",onCommit:c=>change("width",c)})
  const height=new NumberInput({label:"Height",unit:"px",onCommit:c=>change("height",c)})
  const presets=[1,2,3].map(n=>new Button({label:n+"×",onClick:()=>{scale=n;update()}}))
  const sizes=document.createElement("div")
  sizes.className="export-size"
  sizes.append(width.root,height.root)
  const scales=document.createElement("div")
  scales.className="export-scale"
  scales.append(multiplier.root,...presets.map(b=>b.element))
  const background=new Select<string>({label:"Background",value:"transparent",
    options:[{label:"Transparent",value:"transparent"},{label:"Color",value:"color"}],
    onChange:()=>{showBackground();update()}})
  const color=new ColorInput({label:"Background color",hideLabel:true,value:new Color("#ffffff"),alpha:true,
    onPreview:()=>update(200),onCommit:()=>update(),onCancel:()=>update()})
  const opaque=new ColorInput({label:"JPEG background color",hideLabel:true,value:new Color("#ffffff"),
    onPreview:()=>update(200),onCommit:()=>update(),onCancel:()=>update()})
  opaque.root.classList.add("export-opaque")
  function showBackground() {
    color.root.hidden=background.value!=="color" || format==="JPEG"
    opaque.root.hidden=background.value!=="color" || format!=="JPEG"
  }
  showBackground()
  function settings() {
    const fill=format==="JPEG" ? opaque : color
    return {format,quality:quality.value,background:background.value==="color" ? fill.value : undefined}
  }
  async function saveBatch(ui:ReturnType<typeof batchControls>) {
    const controller=running=new AbortController()
    controller.signal.addEventListener("abort",()=>session.interrupt(),{once:true})
    controls.inert=download.disabled=true
    ui.panel.inert=true
    cancel.element.textContent="Stop export"
    try {
      const file=await ui.render(settings(),controller.signal)
      controller.signal.throwIfAborted()
      await local.write(file)
      modal.close()
    } catch (error) {
      if (!disposed) ui.status.textContent=controller.signal.aborted ? "Export cancelled." :
        error instanceof Error ? error.message : "Export failed."
    } finally {
      running=undefined
      if (!disposed) {
        session.releaseFrame()
        ui.progress.hidden=true
        controls.inert=ui.panel.inert=download.disabled=false
        cancel.element.textContent="Cancel"
      }
    }
  }
  const cancel=new Button({label:"Cancel",onClick:()=>running ? running.abort() : modal.close()})
  const download=new Button({label:"Download PNG",disabled:true,onClick:async()=>{
    if (batch && area.value==="batch") return saveBatch(batch)
    if (!output) return
    download.disabled=true
    try {
      await local.write({name:baseName()+"."+extensions[format],blob:output})
      modal.close()
    } catch {
      details.textContent="Download failed. Try again."
      download.disabled=false
    }
  }})
  download.element.classList.add("primary")
  function message(text:string,error=false) {
    status.textContent=text
    status.classList.toggle("error",error)
  }
  function update(delay=60) {
    if (!prepared && area.value!=="batch") return
    reset()
    details.textContent=""
    if (batch && area.value==="batch") {
      download.disabled=!batch.refresh(format)
      return
    }
    if (!prepared) return
    multiplier.sync(Number(scale.toPrecision(6)))
    for (const [i,b] of presets.entries()) b.element.setAttribute("aria-pressed",String(scale===i+1))
    try {
      const size=prepared.size(scale,format)
      width.sync(size.width)
      height.sync(size.height)
      const dimensions=size.width+" × "+size.height+" px"
      details.textContent=dimensions
      message("Rendering preview…")
      const plan=prepared
      const current=generation
      timer=window.setTimeout(async()=>{
        try {
          const options={...settings(),scale}
          const blob=await plan.render(options)
          if (current!==generation) return
          // Large SVG filter trees can stall browser layout for seconds.
          // Keep the actual SVG for download and make exact decoding opt-in.
          const key=JSON.stringify([scale,options.background?.toArray()])
          if (format==="PNG" && blob.size<=4*1024*1024) lastPNG={key,blob}
          let fast=format==="SVG" && (blob.size>2*1024*1024 || size.width*size.height>16_777_216)
          let display=blob
          if (fast) {
            const density=Math.min(scale,1024/Math.max(plan.box.width,plan.box.height))
            try {
              display=lastPNG?.key===key ? lastPNG.blob : await plan.render({...options,format:"PNG",scale:density})
            } catch {
              // Failure to allocate a thumbnail must not discard a valid SVG.
              fast=false
            }
            if (current!==generation) return
          }
          message("Decoding preview…")
          preview.alt=fast ? "Scene preview" : format+" preview"
          const src=url=URL.createObjectURL(display)
          preview.style.setProperty("--ratio",String(size.width/size.height))
          preview.src=src
          await preview.decode()
          if (current!==generation) return
          stop.element.hidden=progress.hidden=true
          output=blob
          download.disabled=false
          message("")
          const bytes=blob.size<1048576 ? Math.ceil(blob.size/1024)+" KB" : (blob.size/1048576).toFixed(1)+" MB"
          exact.element.hidden=!fast
          details.textContent=dimensions+" · "+bytes+(session.time===undefined?"":" · "+session.time.toFixed(2)+" s")+
            (fast?" · Scene preview":"")
        } catch (error) {
          if (current!==generation) return
          reset()
          message(error instanceof Error ? error.message : "Could not render "+format+".",true)
        }
      },delay)
    } catch {
      width.sync(Math.ceil(prepared.box.width*scale))
      height.sync(Math.ceil(prepared.box.height*scale))
      message(format==="SVG" ? "Choose a smaller SVG size." : "Choose a smaller size. The limit is 8,192 px per side and 16,777,216 pixels in total.",true)
    }
  }
  function prepare() {
    lastPNG=undefined
    reset()
    prepared=undefined
    details.textContent=""
    const multiple=area.value==="batch"
    figure.hidden=scales.hidden=sizes.hidden=filename.root.hidden=multiple
    if (batch) batch.panel.hidden=batch.scales.hidden=batch.archive.hidden=!multiple
    download.element.textContent="Download "+(multiple?"ZIP":format)
    if (multiple) {
      session.releaseFrame()
      return update()
    }
    message("Preparing artwork…")
    for (const field of [multiplier,width,height,...presets]) field.disabled=true
    const current=generation
    timer=window.setTimeout(async()=>{
      try {
        const plan=await session.prepare(session.areas[index])
        if (current!==generation) return
        prepared=plan
        for (const field of [multiplier,width,height,...presets]) field.disabled=false
        update(0)
      } catch (error) {
        if (current!==generation) return
        stop.element.hidden=progress.hidden=true
        width.sync(null)
        height.sync(null)
        message(error instanceof Error ? error.message : "Unable to prepare artwork.",true)
      }
    },20)
  }
  const file=document.createElement("div")
  file.className="export-file"
  file.append(filename.root,formatPicker.root)
  controls.append(area.root,file,quality.root,scales,sizes,background.root,color.root,opaque.root)
  modal.body.append(figure,controls)
  modal.footer.append(cancel.element,download.element)
  modal.open()
  prepare()
  return modal
}
