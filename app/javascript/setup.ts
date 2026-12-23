import { Button, Checkbox, Input, Select, Toggle } from "@agasyanc/palka/ui"

type Mode = "personal" | "team"
type Options = {
  values: { mode: Mode, registration: string, guest_access: boolean, guest_storage: boolean }
  managed: string[]
  mail: boolean
}

export function bindSetup(root: HTMLElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!
  const input = (id: string) => find<HTMLInputElement>("#" + id)
  const forms = [...root.querySelectorAll("form")]
  const message = find('[role="alert"]')
  const token = input("token"), password = input("password"), confirm = input("confirm")
  const access = input("guest_access"), storage = input("guest_storage")
  const registration = find<HTMLSelectElement>("#registration")
  let mode: Mode = "personal", managed: string[] = [], busy = false

  const modes = (["personal", "team"] as const).map(value => {
    const element = find<HTMLButtonElement>("#" + value)
    const toggle = new Toggle({ element, controlled: true, onChange: () => { mode = value; refresh() } })
    return { value, element, toggle }
  })
  new Select({ element: registration })
  for (const element of root.querySelectorAll("input")) {
    if (element.type === "checkbox") new Checkbox({ element, onChange: refresh })
    else new Input({ element, label: element.parentElement!.textContent!.trim() })
  }

  function refresh() {
    for (const { value, element, toggle } of modes) {
      toggle.pressed = mode === value
      element.disabled = managed.includes("mode")
    }
    find("#policy").hidden = mode === "personal"
    find("#single").hidden = mode === "team"
    registration.disabled = managed.includes("registration")
    access.disabled = managed.includes("guest_access")
    storage.disabled = !access.checked || managed.includes("guest_storage")
    for (const note of root.querySelectorAll<HTMLElement>("[data-lock]"))
      note.hidden = !managed.includes(note.dataset.lock!)
  }

  function show(step: number) {
    forms.forEach((form, i) => { form.hidden = i !== step })
    find(".brand small").textContent = "Step " + (step + 1) + " of " + forms.length
    root.querySelectorAll("i").forEach((el, i) => el.classList.toggle("active", i <= step))
    message.textContent = ""
    root.scrollTop = 0
    forms[step].querySelector<HTMLElement>("input:enabled, button:enabled, select:enabled")?.focus()
  }

  async function post<T>(path: string, data: object): Promise<T> {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json",
        "X-CSRF-Token": document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')!.content },
      body: JSON.stringify({ token: token.value.trim(), ...data })
    })
    if (response.status === 403) {
      show(0)
      throw Error("Invalid or expired setup code. Check the code or generate a new one.")
    }
    if (response.status === 404 || response.status === 409) throw Error("Setup is closed. An owner already exists.")
    if (response.status === 429) throw Error("Too many attempts. Try again in three minutes.")
    if (!response.ok) throw Error((await response.json().catch(() => null))?.error || "Setup failed. Check your settings and try again.")
    return response.json()
  }

  async function next(step: number) {
    if (step === 0) {
      const options = await post<Options>("/setup/unlock", {})
      mode = options.values.mode
      managed = options.managed
      registration.value = options.values.registration
      access.checked = options.values.guest_access
      storage.checked = options.values.guest_storage
      find("#mail").textContent = options.mail ? "Verify your email before signing in." :
        "Email delivery is off. Save your recovery codes on the next step."
      refresh()
    } else if (step === 2) {
      if (password.value !== confirm.value) throw Error("Passwords do not match.")
      if (new TextEncoder().encode(password.value).length > 72) throw Error("Password exceeds 72 bytes.")
      const result = await post<{ codes: string[], verify: boolean }>("/setup", {
        mode, registration: registration.value, guest_access: access.checked, guest_storage: storage.checked,
        name: input("name").value, email: input("email").value, password: password.value
      })
      token.value = password.value = confirm.value = ""
      find("#codes").textContent = result.codes.join("\n")
      find("#verify").hidden = !result.verify
    } else if (step === 3) {
      location.replace("/")
      return
    }
    show(step + 1)
  }

  forms.forEach((form, step) => {
    for (const button of form.querySelectorAll<HTMLButtonElement>("button:not(.modes button)")) {
      new Button({ element: button })
      if (button.classList.contains("primary")) button.type = "submit"
      else if (button.id === "download") button.onclick = () => {
        const link = document.createElement("a")
        link.download = "magenta-recovery-codes.txt"
        link.href = URL.createObjectURL(new Blob([find("#codes").textContent! + "\n"], { type: "text/plain" }))
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      }
      else button.onclick = () => show(step - 1)
    }
    form.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.isComposing && event.target instanceof HTMLInputElement) {
        event.preventDefault()
        form.requestSubmit()
      }
    }, true)
    form.onsubmit = async event => {
      event.preventDefault()
      if (busy) return
      form.inert = busy = true
      message.textContent = ""
      try { await next(step) }
      catch (error) { message.textContent = error instanceof Error ? error.message : "Try again." }
      finally { form.inert = busy = false }
    }
  })
  show(0)
}
