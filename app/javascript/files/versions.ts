import { editable } from "../teams"
import { Button, Dialog, Input } from "@agasyanc/palka/ui"
import type { Formats } from "./formats"
import type { FileVersion, LocalStorageAdapter, ServerHandle, ServerStorageAdapter } from "./storage"

export function versionHistory(
  server: Pick<ServerStorageAdapter,"versions"|"version"|"labelVersion"|"restore">,
  handle: ServerHandle, formats: Formats, local: LocalStorageAdapter,
  run: (task: () => Promise<void>) => Promise<void>, clean: () => boolean,
  restored: (file: ServerHandle & { content: string }) => void
) {
  let url: string | undefined
  function release() {
    if (url) URL.revokeObjectURL(url)
    url = undefined
  }
  const modal = new Dialog({ title: "Version history", onClose: release })
  modal.element.id = "versions"
  const list = document.createElement("div")
  const detail = document.createElement("section")
  const status = document.createElement("small")
  const button = (label: string, task: () => Promise<void>) =>
    new Button({ label, onClick: () => void run(task) }).element
  let latest: number
  let more: HTMLElement | undefined

  async function load(before?: number) {
    const rows = await server.versions(handle.id,before)
    if (!modal.isOpen) return
    if (before === undefined) latest = rows[0]?.number
    const stale = latest !== handle.lock_version
    status.textContent = stale ? "A newer version exists. Reopen the server file to restore." :
      clean() ? handle.name : "Save and sync your changes before restoring."
    more?.remove()
    for (const row of rows) {
      const item = button("Version " + (row.number+1),async () => {
        const {content} = await server.version(handle.id,row.number)
        if (!modal.isOpen) return
        list.querySelector("[aria-pressed]")?.removeAttribute("aria-pressed")
        item.setAttribute("aria-pressed","true")
        show(row,content,rename)
      })
      const rename = () => {
        const date = new Date(row.created_at).toLocaleString()
        const text = document.createElement("small")
        text.textContent = date + (latest === row.number ? " · Current" : "")
        item.replaceChildren(row.label || "Version " + (row.number+1),text)
      }
      rename()
      list.append(item)
    }
    if (rows.length === 50) {
      more = button("Load older versions",() => load(rows[rows.length-1].number))
      list.append(more)
    }
  }

  function show(row: FileVersion, content: string, rename: () => void) {
    release()
    detail.replaceChildren()
    const file = { name: row.name, content }
    try {
      const image = new Image()
      image.alt = "Version preview"
      url = URL.createObjectURL(formats.write(file,"svg").blob)
      image.src = url
      detail.append(image)
    } catch {
      detail.append("Preview unavailable")
    }
    if (!editable(handle.role)) {
      detail.append(button("Download",async () => { await local.write(formats.write(file)) }))
      return
    }
    const input = document.createElement("input")
    input.maxLength = 120
    input.placeholder = "Version name"
    input.setAttribute("aria-label","Version name")
    new Input({ element: input, value: row.label ?? "" })
    detail.append(input,button("Save name",async () => {
      row.label = (await server.labelVersion(handle.id,row.number,input.value)).label
      rename()
    }),button("Download",async () => { await local.write(formats.write(file)) }))
    if (latest !== handle.lock_version || row.number === latest || !clean()) return
    const restore = button("Restore…",async () => {
      const prompt = document.createElement("div")
      prompt.textContent = "Restore this version? The current one will stay in history."
      restore.replaceWith(prompt,
        button("Confirm restore",async () => {
          // The live handle can advance while confirmation is open.
          if (handle.lock_version!==latest) throw new Error("The document changed. Reopen version history before restoring.")
          if (!clean()) throw new Error("Save and sync your changes before restoring.")
          restored(await server.restore(handle,row.number))
        }))
    })
    detail.append(restore)
  }

  list.className = "version-list"
  status.textContent = "Loading…"
  modal.body.append(status,list,detail)
  modal.open()
  void run(() => load())
  return modal
}
