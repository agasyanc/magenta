import { Checkbox, Input, Toggle } from "@agasyanc/palka/ui"

type Usage = {
  documents:number, current:number, versions:number, history:number, trashed:number, trash:number,
  originals:number, resources:number, total:number
}
type Space = Usage & { id:number, name:string, kind:string }
type Migration = {
  id:number, operation:string, status:string, processed:number, total:number, updated_at:string,
  counts:Record<string,number>, issues:string[]
}
type Overview = {
  retention:Retention, totals:Usage, workspaces:Space[], migration:Migration|null,
  disk:{database:number,wal:number,reusable:number,backups:number,pending:number}
}
type Item = {id:number,name:string|null,current:number,history:number,versions:number,resources:number,
  bytes:number,files:number,revisions:number}
type Action = ()=>void|Promise<void>
type Panel = {
  content:HTMLElement
  request:(path:string,data?:object)=>Promise<Response>
  button:(label:string,action:Action,cls?:string)=>HTMLButtonElement
  confirm:(title:string,detail:string,password:boolean,submit:(password:string)=>Promise<void>)=>void
  run:(action:Action)=>Promise<void>
  refresh:()=>Promise<void>
  poll:(action:Action)=>void
}

function el<K extends keyof HTMLElementTagNameMap>(tag:K, cls="", text="") {
  const part = document.createElement(tag)
  part.className = cls
  part.textContent = text
  return part
}

function size(value:number) {
  const units=["B","KiB","MiB","GiB","TiB"]
  let i=0
  while(value>=1024 && i<units.length-1) {value/=1024; i++}
  return value.toLocaleString(undefined,{maximumFractionDigits:2})+" "+units[i]
}

function summary(usage:Usage) {
  const card=el("section","ad-list st-summary")
  const total=el("div","st-total")
  total.append(el("strong","",size(usage.total)),el("span","ad-muted","Document storage"))
  const bar=el("div","st-bar")
  bar.setAttribute("aria-hidden","true")
  const legend=el("div","st-legend")
  const categories=[
    ["Documents",usage.documents,usage.current,"current"],["Past versions",usage.versions,usage.history,"history"],
    ["Trash",usage.trashed,usage.trash,"trash"],["Resources",usage.originals,usage.resources,"resources"]
  ] as const
  for (const [label,count,bytes,group] of categories) {
    const part=el("div","st-"+group)
    part.style.width=(usage.total ? 100*bytes/usage.total : 0)+"%"
    bar.append(part)
    const cell=el("div")
    const title=el("div","ad-muted")
    title.append(el("i","st-"+group),label+" · "+count.toLocaleString())
    cell.append(title,el("strong","",size(bytes)))
    legend.append(cell)
  }
  card.append(total,bar,legend,el("div","ad-muted","Trash includes its history. Each original counts once per workspace. Embedded originals stay in scene sizes until migrated."))
  return card
}

type Policy = { enabled:boolean, all_hours:number, hourly_days:number, daily_days:number }
type Cleanup = { versions:number, documents:number, scene_bytes:number, originals:number, original_bytes:number }
type Retention = Policy & { lock_version:number, last_run:(Cleanup & {at:string,source:string})|null }

function quantity(count:number,noun:string) {
  return count.toLocaleString()+" "+noun+(count===1?"":"s")
}

function retentionPanel(panel:Panel,saved:Retention) {
  const {request,button,confirm}=panel
  const path="/admin/storage/retention"
  const {lock_version,last_run,...policy}=saved
  const card=el("section","ad-list st-retention")
  const header=el("div","ad-heading")
  const intro=el("div","ad-info")
  intro.append(el("strong","","Version retention"),el("div","ad-muted",saved.enabled ?
    "Automatic cleanup on · Daily across all workspaces" : "Automatic cleanup off · Manual cleanup available"))
  const body=el("div","st-policy")
  body.hidden=true
  const toggle=button("Manage retention",()=>{
    body.hidden=!body.hidden
    toggle.setAttribute("aria-expanded",String(!body.hidden))
    toggle.textContent=body.hidden?"Manage retention":"Close settings"
  })
  toggle.setAttribute("aria-expanded","false")
  header.append(intro,toggle)
  card.append(header)
  if (last_run) card.append(el("div","ad-muted","Last "+last_run.source+" cleanup · "+new Date(last_run.at).toLocaleString()+
    " · "+quantity(last_run.versions,"version")+" removed · "+size(last_run.scene_bytes)+" in scenes · "+size(last_run.original_bytes)+" in unlinked originals"))
  card.append(body)

  const preview=el("div","st-preview")
  preview.setAttribute("aria-live","polite")
  const actions=el("div","ad-actions")
  const message=el("div","st-error")
  const automatic=el("label","st-auto")
  const checkbox=el("input")
  checkbox.type="checkbox"
  new Checkbox({element:checkbox,label:"Automatic cleanup",checked:policy.enabled,onChange:checked=>{
    policy.enabled=checked
    update()
  }})
  automatic.append(checkbox,"Automatic cleanup every 24 hours")
  const fields=el("div","st-fields")
  for (const [key,label,max] of [
    ["all_hours","Keep all for (hours)",87600],["hourly_days","Hourly through day",36500],["daily_days","Daily through day",36500]
  ] as const) {
    const wrap=el("label","",label)
    const input=el("input")
    input.type="number"
    new Input({element:input,label,value:String(policy[key])})
    input.min="1"
    input.max=String(max)
    input.step="1"
    input.oninput=()=>{ policy[key]=input.valueAsNumber; update() }
    wrap.append(input)
    fields.append(wrap)
  }
  let revision=0
  function update() {
    revision++
    preview.replaceChildren()
    const {all_hours,hourly_days,daily_days}=policy
    const invalid=![all_hours,hourly_days,daily_days].every(v=>Number.isInteger(v)&&v>0) ||
      all_hours>87600 || daily_days>36500 || all_hours>=hourly_days*24 || hourly_days>=daily_days
    message.textContent=invalid ? "Use positive whole numbers and increasing windows. Maximum 87,600 hours and 36,500 days." : ""
    calculate.disabled=invalid
  }

  const calculate=button("Preview cleanup",async()=>{
    const draft={...policy}
    const snapshot=revision
    const plan:Cleanup & {token:string}=await (await request(path+"/preview",{policy:draft,lock_version})).json()
    if(snapshot!==revision) return
    const changed=(Object.keys(draft) as (keyof Policy)[]).some(key=>draft[key]!==saved[key])
    const result=el("div","st-result")
    result.append(el("strong","",quantity(plan.versions,"version")+" across "+quantity(plan.documents,"document")),
      el("div","ad-muted",size(plan.scene_bytes + plan.original_bytes)+" estimated savings · "+size(plan.scene_bytes)+" in SQLite scenes · "+quantity(plan.originals,"unused original")+" ("+size(plan.original_bytes)+") eligible after 24 hours."),
      el("div","ad-muted","SQLite reuses freed pages. Disk space may stay allocated until compaction. Shared originals still in use are excluded."))
    const payload={policy:draft,lock_version,token:plan.token}
    if (changed) {
      result.append(button("Save policy",()=>confirm("Save policy",draft.enabled ?
        "Enable daily cleanup for all workspaces. The first run may remove "+quantity(plan.versions,"version")+". Future runs use the same rules. Keep a verified backup." :
        "Save these windows with automatic cleanup off. No versions will be removed.",
        true,async password=>{await request(path,{...payload,operation:"save",password})}),"ad-primary"))
    } else if(plan.versions) {
      result.append(button("Clean up now",()=>confirm("Delete versions","Permanently remove "+quantity(plan.versions,"version")+" across "+quantity(plan.documents,"document")+". This cannot be undone. Keep a verified backup.",
        true,async password=>{await request(path,{...payload,operation:"clean",password})}),"ad-danger"))
    } else result.append(el("strong","","Nothing to clean up"))
    preview.replaceChildren(result)
  },"ad-primary")
  actions.append(calculate)
  if(saved.enabled) actions.append(button("Disable automatic cleanup",()=>confirm("Disable automatic cleanup",
    "Keep all future revisions. Previously removed versions will stay deleted.",true,
    async password=>{await request(path,{operation:"disable",lock_version,password})})))
  body.append(automatic,fields,el("div","ad-muted","Retain the latest revision per UTC hour, then per day, then per week starting Monday. Current versions, named versions and all documents in trash are protected."),
    message,actions,preview)
  return card
}

export async function storagePanel(panel:Panel) {
  const {content,request,button,confirm,refresh,poll,run}=panel
  const info:Overview=await (await request("/admin/storage")).json()
  const url="/admin/storage/migration"
  const migration=el("section","ad-list st-migration")
  const explorer=el("section","st-explorer")

  function controls(job:Migration|null) {
    const active=job && ["running","queued"].includes(job.status)
    const paused=job?.status==="paused"
    const actions=el("div","ad-actions")
    const action=(operation:string,title:string,detail:string,primary=false)=>{
      actions.append(button(title,()=>confirm(title,detail,true,async password=>{
        await request(url,{operation,password,id:job?.id})
      }),primary?"ad-primary":""))
    }
    if (active) {
      action("pause","Pause","The current revision may finish. Resume later from the saved checkpoint.")
      poll(async()=>{
        const next:Migration|null=(await (await request(url)).json()).migration
        if (next && ["queued","running"].includes(next.status)) controls(next)
        else await refresh()
      })
    } else if (paused) {
      action("resume","Resume","Continue processing the remaining revisions.",true)
      action("stop","Stop","End this run. Already converted revisions remain available.")
    } else {
      action("check","Check storage","Inspect embedded images and verify stored originals across all workspaces. Documents stay unchanged.")
      action("migrate","Migrate resources","Keep a verified backup before continuing. Move embedded originals from every workspace, including history and trash. Each revision is verified before commit.",true)
    }
    const header=el("div","ad-heading")
    header.append(el("strong","","Resource migration"),actions)
    migration.replaceChildren(header)
    if (!job) {
      migration.append(el("div","ad-muted","Check for embedded images before migrating. You can leave this page while the worker runs."))
      return
    }
    const state=job.status==="issues"?"Completed with issues":job.status[0].toUpperCase()+job.status.slice(1)
    const label=(job.operation==="check"?"Check":"Migration")+" · "+state
    const text=el("div","st-line")
    text.append(el("strong","",label),el("span","ad-muted",job.processed+" / "+job.total+" revisions"))
    const stats=el("div","ad-muted")
    const counts=job.counts
    stats.textContent=[job.operation==="check" ? (counts.pending||0)+" to migrate" : (counts.converted||0)+" converted",
      job.operation==="check" ? (counts.verified||0)+" verified" : "",(counts.without_assets||0)+" without images",
      (counts.failed||0)+" issues",new Date(job.updated_at).toLocaleString()].filter(Boolean).join(" · ")
    migration.append(text)
    if (active || paused) {
      const meter=el("progress")
      meter.max=Math.max(1,job.total)
      meter.value=job.processed
      meter.setAttribute("aria-label",label)
      migration.append(meter)
    }
    migration.append(stats)
    if (job.status==="queued") migration.append(el("div","ad-muted","Waiting for the worker. If it is offline, start it or pause and resume this run."))
    if (job.status==="failed") migration.append(el("div","st-error","Worker failed. Check the server logs and retry. Converted revisions are preserved."))
    for (const issue of job.issues) migration.append(el("div","st-error",issue))
  }

  function spaces() {
    const top=el("div","ad-heading")
    const input=el("input")
    input.type="search"
    new Input({element:input,label:"Search workspaces"})
    input.placeholder="Search workspaces"
    top.append(el("h2","","Workspaces · "+info.workspaces.length),input)
    const list=el("div","ad-list")
    function paint() {
      list.replaceChildren()
      for (const space of info.workspaces) {
        if (!(space.name+" "+space.kind+" #"+space.id).toLowerCase().includes(input.value.toLowerCase().trim())) continue
        const line=el("div","ad-row")
        const detail=el("div","ad-info")
        detail.append(el("strong","",space.name),el("div","ad-muted",space.kind+" #"+space.id+" · "+space.documents+" active · "+space.trashed+" in trash · "+space.originals+" resources"))
        const view=button("View",()=>details(space))
        view.setAttribute("aria-label","View "+space.name+" #"+space.id)
        line.append(detail,el("strong","",size(space.total)),view)
        list.append(line)
      }
      if (!list.childElementCount) list.append(el("div","ad-empty","No workspaces found"))
    }
    input.oninput=paint
    explorer.replaceChildren(top,list)
    paint()
  }

  async function history(space:Space,item:Item,back:Action,offset=0) {
    type Version = { number:number, label:string|null, head:boolean, date:string, bytes:number, resources:number }
    const result:{items:Version[],more:boolean,page_size:number}=await (await request(
      "/admin/storage/"+space.id+"/history?file_id="+item.id+"&offset="+offset)).json()
    const heading=el("div","ad-heading")
    heading.append(el("h2","",item.name||"Document #"+item.id),button("Back to workspace",back))
    const list=el("div","ad-list")
    for (const version of result.items) {
      const row=el("div","ad-row")
      const detail=el("div","ad-info")
      const title="Version "+version.number+(version.head?" · Current":"")+(version.label?" · "+version.label:"")
      detail.append(el("strong","",title),el("div","ad-muted",new Date(version.date).toLocaleString()+" · "+size(version.resources)+" linked"))
      row.append(detail,el("strong","",size(version.bytes)))
      list.append(row)
    }
    const pages=el("div","ad-actions")
    if(offset) pages.append(button("Previous",()=>history(space,item,back,offset-result.page_size)))
    if(result.more) pages.append(button("Next",()=>history(space,item,back,offset+result.page_size)))
    explorer.replaceChildren(heading,el("div","ad-muted","Revision sizes exclude linked resources."),list,pages)
  }

  async function details(space:Space,section="Documents",offset=0) {
    const result:{items:Item[],more:boolean,page_size:number}=await (await request("/admin/storage/"+space.id+"/"+section.toLowerCase()+"?offset="+offset)).json()
    const heading=el("div","ad-heading")
    heading.append(el("h2","",space.name+" #"+space.id),button("All workspaces",spaces))
    const tabs=el("div","ad-actions")
    for (const label of ["Documents","Trash","Resources"]) {
      const toggle=new Toggle({label,controlled:true,onChange:()=>void run(()=>details(space,label))})
      toggle.pressed=label===section
      tabs.append(toggle.element)
    }
    const list=el("div","ad-list")
    for (const item of result.items) {
      const row=el("div","ad-row")
      const detail=el("div","ad-info")
      const resource=section==="Resources"
      detail.append(el("strong","",resource?"Original #"+item.id:item.name||"Document #"+item.id),
        el("div","ad-muted",resource ? item.files+" documents · "+item.revisions+" versions" :
          size(item.current)+" current · "+size(item.history)+" in "+item.versions+" past versions · "+size(item.resources)+" linked"))
      row.append(detail,el("strong","",size(resource?item.bytes:item.current+item.history)))
      if (!resource) row.append(button("History",()=>history(space,item,()=>details(space,section,offset))))
      list.append(row)
    }
    if (!result.items.length) list.append(el("div","ad-empty","No entries"))
    const pages=el("div","ad-actions")
    if(offset) pages.append(button("Previous",()=>details(space,section,offset-result.page_size)))
    if(result.more) pages.append(button("Next",()=>details(space,section,offset+result.page_size)))
    explorer.replaceChildren(heading,summary(space),tabs)
    if(section!=="Resources") explorer.append(el("div","ad-muted","Scene totals exclude linked originals, which may be shared. Private titles are hidden."))
    explorer.append(list,pages)
  }

  controls(info.migration)
  spaces()
  const disk=info.disk
  content.append(summary(info.totals),el("div","ad-muted st-disk","SQLite "+size(disk.database)+" ("+size(disk.reusable)+" reusable) · WAL "+size(disk.wal)+" · Backups "+size(disk.backups)+(disk.pending?" · "+size(disk.pending)+" of originals pending release":"")),retentionPanel(panel,info.retention),migration,explorer)
}
