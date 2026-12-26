import { Button, Dialog, Input } from "@agasyanc/palka/ui"
import type { createEditor } from "./editor"
import type { PageAction } from "./pages"

export function bindPages(editor:ReturnType<typeof createEditor>) {
  const button = (label:string,onClick:()=>void)=>new Button({label,onClick}).element
  const trigger = button("Pages",open)
  trigger.id = "pages"
  trigger.setAttribute("aria-label","Pages")
  const caption = document.createElement("span")
  trigger.replaceChildren(caption)
  document.querySelector(".save-state")!.prepend(trigger)
  let revision = -1
  let render:(()=>void)|undefined

  function open() {
    const dialog = new Dialog({title:"Pages",onClose:()=>{render=undefined}})
    dialog.element.id = "page-list"
    const list = document.createElement("section")
    dialog.body.append(list)
    const apply = (action:PageAction,id:string,name?:string)=>{
      editor.pageAction(action,id,name)
      if (action==="open" || action==="add" || action==="duplicate") dialog.close()
      else draw()
    }
    function edit(id:string,name:string,remove=false) {
      const field = document.createElement("input")
      field.maxLength = 120
      field.setAttribute("aria-label","Page name")
      const save = ()=>{
        if (!remove && !field.value.trim()) return
        apply(remove ? "delete" : "rename",id,field.value)
      }
      if (remove) {
        const warning = document.createElement("div")
        warning.textContent = "Delete “"+name+"” and all its objects?"
        list.replaceChildren(warning)
      } else {
        const input = new Input({element:field,value:name})
        list.replaceChildren(input.element)
        field.addEventListener("keydown",event=>{
          if (event.key==="Enter" && !event.isComposing) {event.preventDefault();save()}
        },true)
        field.focus()
        field.select()
      }
      dialog.footer.replaceChildren(button("Cancel",draw),button(remove ? "Delete page" : "Save",save))
    }
    function draw() {
      const pages = editor.pages()
      const current = editor.pageId()
      list.replaceChildren()
      pages.forEach(({id,name},index)=>{
        const row = document.createElement("div")
        row.className = "page-row"
        const title = button(name,()=>apply("open",id))
        title.title = name
        title.setAttribute("aria-current",String(id===current))
        row.append(title)
        const move = (action:"up"|"down",disabled:boolean)=>{
          const node = button(action==="up" ? "↑" : "↓",()=>apply(action,id))
          node.disabled = disabled
          node.setAttribute("aria-label","Move "+name+" "+action)
          return node
        }
        const del = button("Delete",()=>edit(id,name,true))
        del.disabled = pages.length===1
        row.append(move("up",!index),move("down",index===pages.length-1),
          button("Rename",()=>edit(id,name)),button("Duplicate",()=>apply("duplicate",id)),del)
        list.append(row)
      })
      dialog.footer.replaceChildren(button("+ New page",()=>apply("add",current)))
    }
    let previous = ""
    render = ()=>{
      const key = JSON.stringify([editor.pageId(),editor.pages()])
      if (previous!==key) {previous=key;draw()}
    }
    render()
    dialog.open()
    list.querySelector('[aria-current=true]')?.scrollIntoView({block:"nearest"})
  }
  return ()=>{
    if (revision===editor.animation.revision()) return
    revision = editor.animation.revision()
    const pages = editor.pages()
    const current = pages.find(page=>page.id===editor.pageId())!
    caption.textContent = current.name
    trigger.title = current.name+" · "+pages.length+" pages"
    render?.()
  }
}
