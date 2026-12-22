import { Button, Dialog, Input, MenuButton } from "@agasyanc/palka/ui"
import { notify } from "./notifications"
import type { createEditor } from "./editor"
import { Formats } from "./files/formats"
import { LocalStorageAdapter, ServerStorageAdapter, type ServerHandle } from "./files/storage"

type Editor = Pick<ReturnType<typeof createEditor>, "exportFile" | "openFile" | "fileSession" | "copyImage">

export function bindDocumentFiles(editor: Editor, formats = new Formats(),
  local = new LocalStorageAdapter(), server?: Pick<ServerStorageAdapter, "read" | "write" | "list">) {
  // Undo can return to an earlier open document. Never infer the write
  // destination from a document ID supplied by an imported file.
  const destinations = new WeakMap<object, ServerHandle>()
  const trigger = document.getElementById?.("files") as HTMLButtonElement | null
  const destination = () => destinations.get(editor.fileSession())
  let dialog: Dialog | undefined
  let busy = false

  async function run(task: () => Promise<void>) {
    if (busy) { notify("Another file operation is in progress."); return }
    busy = true
    try { await task() }
    catch (error) {
      notify(error instanceof Error ? error.message : "Could not complete the file operation.", "error")
    } finally { busy = false }
  }

  function download(extension = "magenta") {
    const file = editor.exportFile()
    if (!file) return
    const name = destination()?.name ?? file.name
    return run(async () => {
      const content = name === file.name ? file.content : JSON.stringify({ ...JSON.parse(file.content),name })
      await local.write(formats.write({ content,name },extension))
    })
  }

  function browse() {
    local.pick(formats.accept, file => run(async () => {
      const content = await formats.read(await local.read(file))
      editor.openFile(content)
      notify("Opened locally · " + file.name)
    }))
  }

  function saveServer(name: string, previous?: ServerHandle) {
    const file = editor.exportFile()
    if (!server || !file) return
    const session = editor.fileSession()
    return run(async () => {
      const content = JSON.stringify({ ...JSON.parse(file.content), name })
      const saved = await server.write(formats.write({ content, name }),previous)
      destinations.set(session,saved)
      dialog?.close()
      notify("Saved on server · " + saved.name)
    })
  }

  function save() {
    const handle = destination()
    return handle ? saveServer(handle.name,handle) : download()
  }

  function serverFiles() {
    if (!server || busy) return
    const modal = new Dialog({ title: "Server files" })
    dialog = modal
    modal.element.id = "server-files"
    modal.body.append(document.querySelector<HTMLTemplateElement>("#server-content")!.content.cloneNode(true))
    const list = modal.body.querySelector<HTMLElement>("[data-list]")!
    const form = modal.body.querySelector("form")!
    const name = form.querySelector("input")!
    new Input({ element: name, value: destination()?.name ?? editor.exportFile()?.name ?? "" })
    new Button({ element: form.querySelector("button")! })
    name.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault()
        form.requestSubmit()
      }
    }, { capture: true })
    form.onsubmit = e => {
      e.preventDefault()
      if (name.value.trim()) void saveServer(name.value.trim())
    }
    list.textContent = "Loading…"
    modal.open()
    name.focus()
    name.select()
    void run(async () => {
      const entries = await server.list().catch(error => {
        list.textContent = "Could not load server files."
        throw error
      })
      list.textContent = entries.length ? "" : "No files yet"
      for (const entry of entries) {
        const button = new Button({ label: entry.name, onClick: () => void openEntry() }).element
        const date = document.createElement("small")
        date.textContent = new Date(entry.updated_at).toLocaleString()
        button.append(date)
        const openEntry = () => run(async () => {
          const file = await server.read(entry)
          const content = await formats.read(file)
          if (!modal.isOpen) return
          editor.openFile(content)
          destinations.set(editor.fileSession(),file.current)
          modal.close()
          notify("Opened from server · " + file.current.name)
        })
        list.append(button)
      }
    })
  }

  if (trigger) {
    new Button({ element: trigger })
    new MenuButton(trigger, {
      label: "Files", placement: "bottom-start", offset: 6,
      items: () => {
        const handle = destination()
        return [
          { label: handle ? "Server · " + handle.name : "Local file", disabled: true },
          { label: "Open local file…", action: browse },
          { label: handle ? "Save to server" : "Save locally", action: save },
          { label: "Server files…", action: serverFiles, disabled: !server },
          { divider: true },
          { label: "Download .magenta copy", action: () => download() },
          { label: "Export SVG", action: () => download("svg") },
          { label: "Copy selection as PNG", action: () => void editor.copyImage() }
        ]
      }
    })
  }

  window.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.shiftKey || event.altKey ||
        !(event.ctrlKey || event.metaKey) || !["KeyO", "KeyS"].includes(event.code)) return
    event.preventDefault()
    if (event.repeat || dialog?.isOpen) return
    if (event.code === "KeyS") void save()
    else browse()
  })
}
