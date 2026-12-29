import type { LibrarySummary, Publication, PublishRequest } from "../workspace_styles"
import type { DrawingDelta } from "./delta"
import type { Pin } from "../comment_anchors"
export type Thread = { id:number, anchor:Pin, resolved:boolean, comments:{author:string,body:string,at:string}[] }
// A handle belongs to its adapter. Local File handles and Rails versions
// never enter the portable document.
export type Payload = { name: string, blob: Blob, projectId?:number }
export interface StorageAdapter<Handle> {
  read(handle: Handle): Promise<Payload>
  write(file: Payload, handle?: Handle): Promise<Handle | undefined>
}

export class LocalStorageAdapter implements StorageAdapter<File> {
  pick(accept: string, open: (file: File) => Promise<void>) {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = accept
    input.onchange = async () => {
      const file = input.files?.[0]
      if (file) await open(file)
    }
    input.click()
  }

  async read(file: File) { return { name: file.name, blob: file } }

  async write({ name, blob }: Payload) {
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = name
    try { link.click() }
    catch (error) {
      URL.revokeObjectURL(link.href)
      throw error
    }
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    return undefined
  }
}

export type ServerHandle = { role?:string, id: number, name: string, lock_version: number, updated_at: string }

export type Project = { standard?:boolean, role?:string, id:number, name:string }
export type RecentCard = ServerHandle & { opened_at:string, project:string|null, team:import("../teams").Team|null }
export type LibraryAccount = {
  teams:import("../teams").Team[]
  adapter:(team?:import("../teams").Team)=>ServerStorageAdapter
  select:(team?:import("../teams").Team)=>void
}
export type DocumentCard = ServerHandle & { movable?:boolean, project_id:number|null, favorite:boolean, trashed_at:string|null }
export type Library = { role?:string, files:DocumentCard[], projects:Project[], trash_days:number }
export type Organization = {operation:"favorite",favorite:boolean} | {operation:"move",project_id:number|null}
  | {operation:"rename",name:string} | {operation:"trash"|"restore"}

export type FileVersion = { number: number, label: string | null, name: string, created_at: string }

export class ServerError extends Error {
  constructor(readonly status:number,message:string) { super(message) }
  get retryable() {return this.status>=500 || [408,429].includes(this.status)}
}

export class ServerStorageAdapter implements StorageAdapter<ServerHandle> {
  constructor(private url: string, private token: string, readonly workspace?:string, readonly team?:import("../teams").TeamContext) {}

  private async request<T>(path: string, method = "GET", data?: object, requestId?:string, base=this.url,
    upload?:{blob:Blob,name:string,revision:number}): Promise<T> {
    const response = await fetch(base + path, {
      method, credentials: "same-origin", cache: "no-store",
      signal:AbortSignal.timeout(30000),
      headers: { Accept: "application/json", "Content-Type": upload ? "application/octet-stream" : "application/json", "X-CSRF-Token": this.token,
        ...(upload ? {"X-Magenta-Revision":String(upload.revision),"X-Magenta-Name":encodeURIComponent(upload.name)} : {}),
        ...(this.workspace ? {"X-Magenta-Workspace":this.workspace} : {}),
        ...(requestId ? {"Idempotency-Key":requestId} : {}) },
      body: upload ? upload.blob : data && JSON.stringify(data)
    })
    if (response.status === 409 && path==="/empty_trash") throw new ServerError(409,"Trash changed. Reopen the file manager and check the contents.")
    if (response.status === 409) throw new ServerError(response.status,"A newer version exists. Save a copy or reopen the server file.")
    if (response.status === 413) throw new ServerError(response.status,"The document exceeds the server limit of 32 MiB.")
    if (response.status === 401) {
      window.dispatchEvent(new Event("magenta:session-check"))
      throw new ServerError(401,"Session ended. Sign in again to sync.")
    }
    if (response.status === 403) throw new ServerError(response.status,this.team ? "Team access changed. Check your permissions." : "Workspace unavailable. Check cookies and reload.")
    if (response.status === 422 && path.startsWith("/projects")) throw new ServerError(422,"Choose a unique project name (up to 80 characters).")
    if (response.status === 404) throw new ServerError(404,"File or project unavailable. Reopen the file manager to refresh.")
    if (response.status === 204) return undefined as T
    if (!response.ok) throw new ServerError(response.status,"Server file request failed (" + response.status + ").")
    return response.json()
  }

  discussions(file:number) {
    const path = "/" + file + "/discussions"
    return {
      list:()=>this.request<{writable:boolean,threads:Thread[]}>(path),
      create:(anchor:Pin,body:string)=>this.request<Thread>(path,"POST",{anchor,body}),
      reply:(id:number,body:string)=>this.request<Thread>(path+"/"+id+"/reply","POST",{body}),
      resolve:(id:number,resolved:boolean)=>this.request<Thread>(path+"/"+id,"PATCH",{resolved})
    }
  }

  list() { return this.request<ServerHandle[]>("") }

  recent() { return this.request<RecentCard[]>("/recent") }
  recordOpen(id:number) { return this.request<void>("/"+id+"/recent","POST") }
  forget(id:number) { return this.request<void>("/"+id+"/recent","DELETE") }

  styleLibraries() {
    const base=this.url.replace(/\/server_files$/, "/style_libraries")
    const get=<T>(path:string)=>this.request<T>(path,"GET",undefined,undefined,base)
    return {
      list:()=>get<LibrarySummary[]>(""),
      versions:(id:string,before?:number)=>get<LibrarySummary[]>("/"+encodeURIComponent(id)+"/versions"+(before?"?before="+before:"")),
      read:(id:string,number:number)=>get<Publication>("/"+encodeURIComponent(id)+"/versions/"+number),
      publish:(file:number,data:PublishRequest)=>this.request<Publication>("/"+file+"/style_library","POST",data)
    }
  }

  library() { return this.request<Library>("/library") }

  project(name:string,id?:number) {
    return this.request<Project>(id ? "/projects/"+id : "/projects",id ? "PATCH" : "POST",{name})
  }

  removeProject(id:number) { return this.request<void>("/projects/"+id,"DELETE") }

  organize(file:DocumentCard, change:Organization) {
    return this.request<DocumentCard>("/"+file.id+"/organize","PATCH",{
      ...change,lock_version:file.lock_version,trashed_at:file.trashed_at
    })
  }

  emptyTrash(files:DocumentCard[]) {
    return this.request<void>("/empty_trash","DELETE",{documents:files.map(({id,trashed_at})=>({id,trashed_at}))})
  }

  purge(file:DocumentCard) {
    return this.request<void>("/"+file.id,"DELETE",{trashed_at:file.trashed_at})
  }

  preview(id:number) { return this.request<{content:string,lock_version:number}>("/"+id+"/preview") }

  versions(id: number, before?: number) {
    return this.request<FileVersion[]>(`/${id}/versions` + (before === undefined ? "" : "?before=" + before))
  }

  version(id: number, number: number) {
    return this.request<FileVersion & { content: string }>(`/${id}/versions/${number}`)
  }

  labelVersion(id: number, number: number, label: string) {
    return this.request<FileVersion>(`/${id}/versions/${number}`, "PATCH", { label })
  }

  restore(handle: ServerHandle, number: number) {
    return this.request<ServerHandle & { content: string }>(
      `/${handle.id}/versions/${number}/restore`, "POST", { lock_version: handle.lock_version })
  }

  changes(handle:ServerHandle) {
    return this.request<ServerHandle & {content?:string,delta?:DrawingDelta,from_version?:number}>(
      "/"+handle.id+"?since="+handle.lock_version+"&delta=1&pages=1")
  }

  patchDrawing(handle:ServerHandle,delta:DrawingDelta) {
    return this.request<ServerHandle>("/"+handle.id,"PATCH",{lock_version:handle.lock_version,delta})
  }

  async read(handle: ServerHandle) {
    const { content, ...current } = await this.request<ServerHandle & { content: string }>("/" + handle.id)
    return { name: current.name + ".magenta", blob: new Blob([content], { type: "application/json" }), current }
  }

  async write({ name, blob, projectId }: Payload, handle?: ServerHandle, requestId?:string) {
    if (handle && blob.size>=256*1024) {
      return this.request<ServerHandle>("/"+handle.id,"PATCH",undefined,requestId,this.url,
        {blob,name:name.replace(/\.magenta$/i,""),revision:handle.lock_version})
    }
    return this.request<ServerHandle>(handle ? "/" + handle.id : "", handle ? "PATCH" : "POST", {
      name: name.replace(/\.magenta$/i,""), content: await blob.text(), lock_version: handle?.lock_version, project_id: handle ? undefined : projectId
    },requestId)
  }
}
