import { Toast } from "@agasyanc/palka/ui"

export function notify(message: string, type: "info" | "error" = "info") {
  const host = document.getElementById?.("notifications")
  if (!host) return
  const toast = new Toast({ message, type, duration: type === "error" ? 8000 : 4000 })
  toast.mount(document.querySelector("dialog[open] .palka-dialog-footer") ?? host)
}
