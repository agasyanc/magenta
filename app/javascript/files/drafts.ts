import { newId } from "../document"
import type { Checkpoint } from "../editor"
import { compactDraft } from "../color_history"

// Random session IDs keep different imports, tabs and server copies independent.
// Listing recoverable documents should not load every embedded image.
export type Draft = {
  portable?:true, owner?:string, id:string, tab:string, stamp:string, name:string, server:boolean, updated:number
}
type Data = Pick<Checkpoint,"content" | "assets">

export class DraftStore {
  readonly tab = newId()
  owner?:string
  private connection?: Promise<IDBDatabase>

  private open() {
    this.connection ??= new Promise<IDBDatabase>((resolve,reject)=>{
      const request = indexedDB.open("magenta-recovery",1)
      request.onupgradeneeded = ()=>{
        request.result.createObjectStore("drafts",{keyPath:"id"})
        request.result.createObjectStore("documents")
      }
      request.onsuccess = ()=>{
        const db = request.result
        db.onversionchange = ()=>{db.close();this.connection=undefined}
        db.onclose = ()=>{this.connection=undefined}
        resolve(db)
      }
      request.onerror = ()=>reject(request.error)
      request.onblocked = ()=>reject(new Error("Draft storage blocked"))
    }).catch(error=>{this.connection=undefined;throw error})
    return this.connection
  }

  private async transaction<T>(mode:IDBTransactionMode,run:(meta:IDBObjectStore,docs:IDBObjectStore,done:(result:T)=>void)=>void) {
    const db = await this.open()
    return new Promise<T>((resolve,reject)=>{
      const tx = db.transaction(["drafts","documents"],mode)
      let result:T
      tx.oncomplete = ()=>resolve(result)
      tx.onabort = ()=>reject(tx.error ?? new Error("Draft changed or missing"))
      try {run(tx.objectStore("drafts"),tx.objectStore("documents"),value=>{result=value})}
      catch (error) {tx.abort();reject(error)}
    })
  }

  list() {
    return this.transaction<Draft[]>("readonly",(meta,_,done)=>{
      const request = meta.getAll()
      request.onsuccess = ()=>done(request.result.filter((draft:Draft)=>draft.owner===this.owner))
    })
  }

  read(draft:Draft) {
    return this.transaction<Data>("readonly",(meta,docs,done)=>{
      const check = meta.get(draft.id), data = docs.get(draft.id)
      data.onsuccess = ()=>{
        if (check.result?.owner!==this.owner || check.result?.stamp!==draft.stamp || !data.result) docs.transaction.abort()
        else done(data.result)
      }
    })
  }

  put(draft:Draft,{content,assets}:Data) {
    return this.transaction<void>("readwrite",(meta,docs)=>{
      meta.put({...draft,owner:this.owner})
      docs.put({content,assets},draft.id)
    })
  }

  remove(id:string,stamp?:string) {
    return this.transaction<void>("readwrite",(meta,docs)=>{
      const remove = ()=>{meta.delete(id);docs.delete(id)}
      if (!stamp) return remove()
      const check = meta.get(id)
      check.onsuccess = ()=>{
        if (check.result?.owner===this.owner && check.result?.stamp===stamp) remove()
        else meta.transaction.abort()
      }
    })
  }
}

type Session = {
  id:string, current:Checkpoint, saved?:Checkpoint, name:string, server:boolean,
  portable?:true, pending?:ReturnType<typeof setTimeout>, generation:number, written:boolean,
  draftAt?:number, savedAt?:number, queued?:boolean, failed?:boolean, recovery?:Draft
}
const same = (a:Checkpoint,b?:Checkpoint)=>a.version===b?.version || (a.content===b?.content && a.assets===b.assets)

export class DraftManager {
  private sessions = new WeakMap<object,Session>()
  private active!:Session
  constructor(readonly store:DraftStore,private update:(state:Session,dirty:boolean)=>void) {}

  private display(s:Session) {
    if (s===this.active) this.update(s,!same(s.current,s.saved))
  }

  change(state:Checkpoint) {
    const previous = this.active
    if (previous && previous.current.session!==state.session) {
      this.flush()
      const current=previous.current
      previous.current=compactDraft(current)
      if (previous.saved) previous.saved=previous.saved===current ? previous.current : compactDraft(previous.saved)
    }
    let s = this.sessions.get(state.session)
    if (!s) {
      s = {id:newId(),current:state,saved:state,name:state.name,server:false,generation:0,written:false}
      this.sessions.set(state.session,s)
    } else if (s!==previous && s.saved && Object.getOwnPropertyDescriptor(s.saved,"content")?.get) {
      // Rehydrate once before the active session starts comparing edits.
      s.saved={...s.saved}
    }
    this.active = s
    if (same(state,s.current)) {
      if (same(s.current,s.saved)) s.saved=state
      s.current=state
      return this.display(s)
    }
    s.current = state
    this.schedule(s)
  }

  opened(name:string,server:boolean,source?:Draft) {
    const s = this.active
    s.name=name
    if (server !== s.server) s.savedAt=undefined
    s.server=server
    if (!source) return this.display(s)
    // Keep the original until the restored local copy is durable.
    s.saved=undefined
    s.portable=source.portable
    s.recovery=source
    this.schedule(s)
  }

  isPackage() {return !!this.active.portable}
  markPackage(state=this.active.current) {
    const session=this.sessions.get(state.session)
    if(session) session.portable=true
  }
  checkpoint() {return this.active.current}
  currentId() {return this.active.id}
  dirty() {return !same(this.active.current,this.active.saved)}
  atRisk() {return this.dirty() && !this.active.draftAt}

  saved(state:Checkpoint,name:string,server:boolean,queued=false,received=false) {
    const s = this.sessions.get(state.session)
    if (!s) return
    s.saved=state
    s.name=name
    s.server=server
    s.queued=queued
    s.savedAt=received ? undefined : Date.now()
    this.schedule(s)
  }

  cancelQueued(session:object,serverName?:string) {
    const s = this.sessions.get(session)
    if (!s?.queued) return
    s.saved=undefined
    s.savedAt=undefined
    s.queued=false
    s.server=!!serverName
    s.name=serverName ?? s.current.name
    this.schedule(s)
  }

  private schedule(s:Session) {
    s.generation++
    s.draftAt=undefined
    this.display(s)
    // Write the first edit immediately. Coalesce subsequent changes without
    // indefinitely postponing a draft during continuous input.
    if (!s.written || same(s.current,s.saved)) void this.persist(s)
    else s.pending ??= setTimeout(()=>void this.persist(s),400)
  }

  flush() {
    if (this.active?.pending || this.active?.failed) void this.persist(this.active)
  }

  private async persist(s:Session) {
    clearTimeout(s.pending)
    s.pending=undefined
    const generation = s.generation
    const dirty = !same(s.current,s.saved)
    const updated = Date.now()
    try {
      if (dirty) {
        s.written=true
        await this.store.put({...(s.portable && !s.server ? {portable:true as const} : {}),id:s.id,tab:this.store.tab,name:s.name,server:s.server,
          stamp:newId(),updated},s.current)
      } else if (s.written) {
        await this.store.remove(s.id)
      }
      if (generation!==s.generation) return
      s.written=dirty
      s.draftAt=dirty ? updated : undefined
      s.failed=false
      if (s.recovery) {
        const original = s.recovery
        s.recovery=undefined
        await this.store.remove(original.id,original.stamp).catch(()=>{})
      }
    } catch {
      if (generation===s.generation) s.failed=true
    }
    this.display(s)
  }
}
