import { Checkbox, Input } from "@agasyanc/palka/ui"
import { batchEntries, renderBatch } from "./export_batch"
import type { exportSession, Settings } from "./export_session"
import { exportName } from "./formats"

export function batchControls(session:ReturnType<typeof exportSession>,changed:()=>void) {
  const selection=session.areas.find(a=>a.target.kind==="selection")?.target
  const ids=new Set(selection?.kind==="selection" ? selection.ids : [])
  const frames=session.areas.filter(a=>a.target.kind==="frame")
  const selected=frames.some(a=>a.target.kind==="frame" && ids.has(a.target.id))
  const archive=new Input({label:"Archive name",unit:".zip",value:session.areas[0].name})
  const panel=document.createElement("div"),list=document.createElement("div")
  panel.className="export-batch"
  list.className="export-frames"
  const all=new Checkbox({label:"All frames",onChange:checked=>{
    for (const {box} of rows) box.checked=checked
    changed()
  }})
  const rows=frames.map(area=>{
    const checked=!selected || (area.target.kind==="frame" && ids.has(area.target.id))
    const box=new Checkbox({label:area.name,checked,onChange:changed})
    const names=document.createElement("small")
    const row=document.createElement("div")
    row.append(box.root,names)
    list.append(row)
    return {box,area,names}
  })
  const scales=document.createElement("div")
  scales.className="export-scales"
  const choices=[.5,1,2,3].map(scale=>{
    const box=new Checkbox({label:scale+"×",checked:scale===1,onChange:changed})
    scales.append(box.root)
    return {scale,box}
  })
  const progress=document.createElement("progress")
  const status=document.createElement("div")
  status.setAttribute("role","status")
  panel.append(all.root,list,progress,status)
  let entries:ReturnType<typeof batchEntries>=[]
  function refresh(format:Settings["format"]) {
    progress.hidden=true
    const checked=rows.filter(row=>row.box.checked)
    all.checked=checked.length===rows.length
    all.indeterminate=checked.length>0 && !all.checked
    const factors=choices.filter(c=>c.box.checked).map(c=>c.scale)
    const count=factors.length*checked.length
    entries=batchEntries(checked.map(row=>row.area),factors,format)
    for (const row of rows) row.names.textContent=""
    entries.forEach(({files},i)=>checked[i].names.textContent=files.map(f=>f.name).join(" · "))
    progress.max=count || 1
    status.textContent=!checked.length ? "Select at least one frame." : !count ? "Select at least one scale." :
      count>=65535 ? "Select fewer than 65,535 files." : count+(count===1?" file":" files")+" in ZIP"
    return count>0 && count<65535
  }
  async function render(settings:Omit<Settings,"scale">,signal:AbortSignal) {
    const name=exportName(archive.value.trim().replace(/\.zip$/i,"") || session.areas[0].name)+".zip"
    progress.hidden=false
    const previous=session.progress
    let completed=0,label=""
    session.progress=(stage,fraction)=>{
      if (signal.aborted) return
      if (fraction!==undefined) progress.value=completed+fraction
      status.textContent=label+" · "+stage
    }
    try {
      const blob=await renderBatch(session,entries,settings,signal,(done,file)=>{
        completed=progress.value=done
        label=status.textContent=done+" / "+progress.max+" · "+file
      })
      return {name,blob}
    } finally {session.progress=previous}
  }
  function destroy() {
    for (const {box} of [...rows,...choices]) box.destroy()
    all.destroy()
    archive.destroy()
  }
  return {panel,scales,archive:archive.root,status,progress,refresh,render,destroy}
}
