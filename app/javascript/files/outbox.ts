import { newId } from "../document"
import { ServerError, type ServerHandle, type Payload, type ServerStorageAdapter } from "./storage"

export type Intent = {request:string,file:Payload}
export type Pending = Intent & {
  workspace:string, id:string, previous?:ServerHandle, attempted?:boolean,
  next?:Intent, issue?:string, creation?:string
}
export const latest = (row:Pending)=>row.next ?? row

// Once sent, the exact request may already have committed on the server.
// Keep it immutable until acknowledged and coalesce later saves behind it.
export function enqueue(row:Pending|undefined,job:Pending):Pending {
  if (!row) return job
  if (!row.previous && row.file.projectId) job = {...job,file:{...job.file,projectId:row.file.projectId}}
  if (row.attempted) return {...row,next:{file:job.file,request:job.request}}
  return {...job,previous:row.previous,issue:row.issue,creation:row.creation}
}

type Change = (row?:Pending)=>Pending|undefined
export class Outbox {
  private connection?:Promise<IDBDatabase>
  constructor(private workspace:string) {}

  private open() {
    this.connection ??= new Promise<IDBDatabase>((resolve,reject)=>{
      const request = indexedDB.open("magenta-sync",1)
      request.onupgradeneeded = ()=>{
        request.result.createObjectStore("outbox",{keyPath:["workspace","id"]}).createIndex("workspace","workspace")
      }
      request.onsuccess = ()=>{
        const db = request.result
        db.onversionchange = ()=>{db.close();this.connection=undefined}
        db.onclose = ()=>{this.connection=undefined}
        resolve(db)
      }
      request.onerror = ()=>reject(request.error)
      request.onblocked = ()=>reject(new Error("Sync storage blocked"))
    }).catch(error=>{this.connection=undefined;throw error})
    return this.connection
  }

  async list() {
    const db = await this.open()
    return new Promise<Pending[]>((resolve,reject)=>{
      const request = db.transaction("outbox").objectStore("outbox").index("workspace").getAll(this.workspace)
      request.onsuccess = ()=>resolve(request.result)
      request.onerror = ()=>reject(request.error)
    })
  }

  async change(id:string,update:Change) {
    const db = await this.open()
    return new Promise<Pending|undefined>((resolve,reject)=>{
      const tx = db.transaction("outbox","readwrite")
      const store = tx.objectStore("outbox")
      const key = [this.workspace,id]
      const request = store.get(key)
      let next:Pending|undefined
      request.onsuccess = ()=>{
        next = update(request.result)
        if (next===request.result) return
        if (next) store.put(next)
        else store.delete(key)
      }
      tx.oncomplete = ()=>resolve(next)
      tx.onabort = ()=>reject(tx.error ?? new Error("Unable to update sync queue"))
    })
  }
}

export type Result = {id:string,request:string,saved?:ServerHandle,replacement?:string,denied?:number}
type Store = Pick<Outbox,"change"|"list">
export class SyncQueue {
  constructor(private db:Store, private server:Pick<ServerStorageAdapter,"write">,
    private result:(event:Result)=>void) {}

  // Re-read inside the transaction. A different tab can have processed this
  // request or added a newer save while the network was in flight.
  async send(id:string) {
    const job = await this.db.change(id,row=>row && !row.issue ? {...row,attempted:true} : row)
    if (!job || job.issue) return
    let saved:ServerHandle
    try {
      const token = job.previous ? job.request : job.creation ?? job.id
      saved = await this.server.write(job.file,job.previous,token)
      if (!Number.isInteger(saved?.id) || !Number.isInteger(saved.lock_version) ||
        typeof saved.name!=="string" || (job.previous && saved.id!==job.previous.id))
        throw new Error("Missing server confirmation")
    } catch (error) {
      if (error instanceof ServerError && !error.retryable) {
        const blocked = await this.db.change(id,row=>row?.request===job.request ? {...row,issue:error.message} : row)
        if (blocked?.request===job.request && job.previous && [403,404].includes(error.status)) {
          this.result({id,request:latest(blocked).request,denied:job.previous.id})
        }
      } else throw error
      return
    }
    const next = await this.db.change(id,row=>{
      if (row?.request!==job.request) return row
      if (row.next) return {workspace:row.workspace,id,previous:saved,...row.next}
    })
    this.result({id,request:job.request,saved})
    if (next && !next.issue) await this.send(id)
  }

  async pump() {
    let failure:unknown
    for (const row of await this.db.list()) {
      if (row.issue) continue
      try { await this.send(row.id) }
      catch (error) { failure=error }
    }
    if (failure) throw failure
  }

  async resolve(job:Pending,action:"discard"|"copy"|"retry") {
    const request = latest(job).request
    let matched = false
    const next = await this.db.change(job.id,row=>{
      if (!row || latest(row).request!==request || row.request!==job.request) return row
      matched = true
      if (action==="retry") return {...row,issue:undefined}
      if (action==="copy") return {workspace:row.workspace,id:row.id,file:{...latest(row).file,projectId:undefined},request:newId(),creation:newId()}
    })
    if (!matched) throw new Error("The queue changed. Reopen it to see the latest save.")
    if (!next) this.result({id:job.id,request})
    else if (action==="copy") this.result({id:job.id,request,replacement:next.request})
    return next
  }
}
