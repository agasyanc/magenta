// A handle belongs to its adapter. Local File handles and Rails versions
// never enter the portable document.
export type Payload = { name: string, blob: Blob }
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
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    return undefined
  }
}

export type ServerHandle = { id: number, name: string, lock_version: number, updated_at: string }

export class ServerStorageAdapter implements StorageAdapter<ServerHandle> {
  constructor(private url: string, private token: string) {}

  private async request<T>(path: string, method = "GET", data?: object): Promise<T> {
    const response = await fetch(this.url + path, {
      method, credentials: "same-origin", cache: "no-store",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": this.token },
      body: data && JSON.stringify(data)
    })
    if (response.status === 409) throw new Error("A newer version exists. Save a copy or reopen the server file.")
    if (response.status === 413) throw new Error("The document exceeds the server limit of 32 MiB.")
    if (response.status === 403) throw new Error("This browser needs a workspace cookie. Enable cookies and reload.")
    if (!response.ok) throw new Error("Server file request failed (" + response.status + ").")
    return response.json()
  }

  list() { return this.request<ServerHandle[]>("") }

  async read(handle: ServerHandle) {
    const { content, ...current } = await this.request<ServerHandle & { content: string }>("/" + handle.id)
    return { name: current.name + ".magenta", blob: new Blob([content], { type: "application/json" }), current }
  }

  async write({ name, blob }: Payload, handle?: ServerHandle) {
    return this.request<ServerHandle>(handle ? "/" + handle.id : "", handle ? "PATCH" : "POST", {
      name: name.replace(/\.magenta$/i,""), content: await blob.text(), lock_version: handle?.lock_version
    })
  }
}
