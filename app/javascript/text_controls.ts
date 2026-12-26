import { axisValue, type Axis } from "./type_style"
import { Color, applyColorChange, type ColorChange } from "@agasyanc/palka/color"
import { ColorInput } from "@agasyanc/palka/ui"
import { syncColors } from "./appearance_controls"
import { ink } from "./appearance"
import { NumberInput, Select, Toggle, placePopover } from "@agasyanc/palka/ui"
import { applyNumberChange } from "@agasyanc/palka/number"
import type { StylePatch } from "./text_runs"
import type { Matrix, Point } from "@agasyanc/palka/geometry"
import type { Camera } from "@agasyanc/palka/camera"
import { runsOf, commonStyle, formatRange, replaceText, styleAt } from "./text_runs"
import type { CharacterStyle, TextObject } from "./document"
import { setTextSizing, textSizing, type TextSizing } from "./text"
import { blockCorners } from "./images"

export function textControls(camera: Camera, change: (t: TextObject, update: () => void) => void,
  done: () => void, refresh: () => void) {
  const panel = document.querySelector<HTMLElement>("#text-panel")!
  const input = document.querySelector<HTMLTextAreaElement>("#text-input")!
  const family = new Select<TextObject["family"]>({
    element: panel.querySelector("select")!, onChange: value => format({ family: value })
  })
  const sizing = new Select<TextSizing>({
    element: panel.querySelector("[name=sizing]")!, onChange: value => apply(t => setTextSizing(t, value))
  })
  const bold = new Toggle({ element: panel.querySelector("[data-bold]")!, controlled: true, onChange: toggleBold })
  let animated = false
  const italic = Array.from(panel.querySelectorAll<HTMLButtonElement>("[data-italic]"), element =>
    new Toggle({element,controlled:true,onChange:italic=>format({italic})}))[0]
  const features = Array.from(panel.querySelectorAll<HTMLButtonElement>("[data-feature]"),element=>{
    const key = element.dataset.feature as "kerning" | "ligatures"
    const toggle = new Toggle({element,controlled:true,onChange:enabled=>format({[key]:enabled})})
    return {key,toggle}
  })
  const vertical = Array.from(panel.querySelectorAll<HTMLSelectElement>("[name=vertical]"), element =>
    new Select<NonNullable<TextObject["vertical"]>>({element,onChange:vertical=>apply(t=>{ t.vertical=vertical })}))[0]
  const align = Array.from(panel.querySelectorAll<HTMLButtonElement>("[data-align]"), element =>
    new Toggle({ element, controlled: true, onChange: () => apply(t => {
      t.align = element.dataset.align as TextObject["align"]
    }) }))
  const numbers = Array.from(panel.querySelectorAll<HTMLInputElement>("input"), element => {
    const key = element.name as "size" | "leading" | "tracking" | Axis | "blockWidth" | "blockHeight"
    const { min, max, step } = element.dataset
    element.onfocus = () => element.select()
    const field = new NumberInput({
      element, step: Number(step), mixedLabel: "—",
      onCommit: change => {
        if (key==="blockWidth" || key==="blockHeight") {
          apply(t=>{
            const n = key==="blockWidth" ? t.width : t.height
            const value = Math.max(1,applyNumberChange(n,change) ?? n)
            t.column = key==="blockWidth" ? value : t.column ?? t.width
            if (key==="blockHeight") t.fixedHeight=value
          })
          return
        }
        format(style => {
          const before = key==="size" || key==="leading" || key==="tracking" ? style[key] : axisValue(style,key)
          const value = applyNumberChange(before,change) ?? before
          return { [key]: Math.min(Number(max), Math.max(Number(min), value)) }
        })
      }
    })
    return { key, field }
  })
  let current: TextObject | undefined
  let editing: TextObject | undefined

  const host = document.getElementById?.("text-color")
  let draft: TextObject | undefined
  function tint(patch: ColorChange) {
    return (style: CharacterStyle) => ({
      color: applyColorChange(new Color(style.color ?? ink),patch).toRgbaString()
    })
  }
  const color = host && new ColorInput({
    label: "Text color", hideLabel: true, alpha: true, value: new Color(ink),
    onPreview: patch => {
      const t = editing ?? current
      if (!t) return
      const [start,end] = range(t)
      draft = { ...t }
      formatRange(draft,start,end,tint(patch))
      refresh()
    },
    onCancel: () => { draft = undefined; refresh() },
    onCommit: patch => {
      draft = undefined
      format(tint(patch))
      if (editing) input.focus({ preventScroll: true })
    }
  })
  if (host && color) host.append(color.root)

  let pending: { at: number, style: CharacterStyle } | undefined
  function range(t: TextObject) {
    return editing === t ? [input.selectionStart,input.selectionEnd] : [0,t.text.length]
  }
  function formatting(t: TextObject) {
    const [start,end] = range(t)
    if (pending && (pending.at !== start || start !== end)) pending = undefined
    return pending?.style ?? commonStyle(t,start,end)
  }

  // Native textarea undo only knows the plain string. Keep styles and the
  // selection with each edit while the document records one editing session.
  function snapshot(t: TextObject) {
    return { item: { ...t }, start: input.selectionStart, end: input.selectionEnd, pending }
  }
  type Edit = ReturnType<typeof snapshot>
  const undo: Edit[] = [], redo: Edit[] = []
  let before: Edit | undefined
  function remember(state: Edit) {
    undo.push(state)
    if (undo.length > 100) undo.shift()
    redo.length = 0
  }
  function history(t: TextObject, backwards: boolean) {
    const state = (backwards ? undo : redo).pop()
    if (!state) return
    const destination = backwards ? redo : undo
    destination.push(snapshot(t))
    Object.assign(t,state.item,{ runs: state.item.runs })
    pending = state.pending
    input.value = t.text
    input.setSelectionRange(state.start,state.end)
    refresh()
  }
  input.onbeforeinput = e => {
    if (!editing) return
    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
      e.preventDefault()
      history(editing,e.inputType === "historyUndo")
      return
    }
    formatting(editing)
    before = snapshot(editing)
  }
  input.oninput = () => {
    const t = editing
    if (!t) return
    remember(before ?? snapshot(t))
    change(t, () => replaceText(t,input.value,input.selectionEnd,before?.start,pending?.style))
    pending = before = undefined
  }
  input.onselect = refresh
  input.onkeyup = refresh
  input.onkeydown = e => {
    if (e.isComposing || !editing) return
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      if (e.code === "KeyB") {
        e.preventDefault()
        toggleBold()
        return
      }
      if (e.code === "KeyZ" || e.code === "KeyY") {
        e.preventDefault()
        history(editing,e.code === "KeyZ" && !e.shiftKey)
        return
      }
    }
    if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
      e.preventDefault()
      done()
    }
  }
  panel.onkeydown = e => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === "KeyO" && !e.altKey) {
      if (e.target instanceof HTMLInputElement) e.target.blur()
      return
    }
    if (e.target instanceof HTMLInputElement && !e.isComposing && (e.key === "Enter" || e.key === "Escape")) {
      e.preventDefault()
      if (e.target instanceof HTMLInputElement) e.target.blur()
      if (editing) input.focus({ preventScroll: true })
      else (e.target as HTMLElement).blur()
    }
    e.stopPropagation()
  }
  panel.onpointerdown = e => {
    if ((e.target as Element).closest("button")) e.preventDefault()
  }
  function apply(update: (t: TextObject) => void) {
    const t = editing ?? current
    if (!t) return
    if (editing) remember(snapshot(t))
    change(t, () => update(t))
    if (document.activeElement === family.element || document.activeElement === sizing.element) {
      if (editing) input.focus({ preventScroll: true })
      else (document.activeElement as HTMLElement).blur()
    }
  }
  function format(patch: StylePatch) {
    const t = editing ?? current
    if (!t) return
    const [start,end] = range(t)
    if (editing && start === end && t.text) {
      const style = pending?.at === start ? pending.style : styleAt(t,Math.max(0,start-1))
      pending = { at: start, style: { ...style, ...(typeof patch === "function" ? patch(style) : patch) } }
      if (document.activeElement === family.element) input.focus({ preventScroll: true })
      refresh()
    } else apply(item => {
      if (animated && item.runs) {
        item.runs=item.runs.map(run=>({...run,...(typeof patch==="function"?patch(run):patch)}))
      } else formatRange(item,start,end,patch)
    })
  }
  function toggleBold() {
    const t = editing ?? current
    if (t) {
      const style = formatting(t)
      const active = style.weight !== undefined ? style.weight>=600 : !!style.bold
      format(s=>s.weight===undefined ? {bold:!active} : {bold:!active,weight:active?400:700})
    }
  }
  function show(t?: TextObject, matrix?: Matrix, boundaryHeight?: number, project?:(p:Point)=>Point) {
    animated = !!matrix
    if (t !== current) color?.cancel()
    current = t
    panel.hidden = !t
    if (!t) return
    const style = formatting(t)
    if (color && !color.editing) {
      const [start,end] = range(t)
      const styles = start === end ? [style] : runsOf(t).filter((run,i,runs) =>
        run.end > start && (!i || runs[i-1].end < end))
      syncColors(color,styles.map(s => new Color(s.color ?? ink)))
    }
    sizing.value = textSizing(t)
    if (vertical) vertical.value = t.vertical ?? "Top"
    if (italic) italic.pressed = !!style.italic
    for (const {key,toggle} of features) toggle.pressed = style[key] !== false
    family.element.value = style.family ?? ""
    bold.element.setAttribute("aria-pressed", style.weight!==undefined ? String(style.weight>=600) : style.bold === undefined ? "mixed" : String(style.bold))
    align.forEach(button => { button.pressed = button.element.dataset.align === t.align })
    numbers.forEach(({ key, field }) => {
      if (key==="opticalSize" || key==="fontWidth") {
        const label = field.element.closest("label")
        if (label) label.hidden = style.family !== (key==="fontWidth" ? "NotoSerif" : "Inter")
      }
      const value = key==="blockWidth" ? t.width : key==="blockHeight" ? t.height :
        key==="weight" || key==="opticalSize" || key==="fontWidth" ? axisValue(style as CharacterStyle,key) : style[key]
      field.sync(value === undefined ? "mixed" : Math.round(value * 100) / 100)
    })
    const points = blockCorners(t).map(({p}) => {
      const q = project?.(p) ?? matrix?.transformPoint(p) ?? p
      return camera.toScreen(q.x,q.y)
    })
    const pivot = project?.(t.center) ?? matrix?.transformPoint(t.center) ?? t.center
    const center = camera.toScreen(pivot.x,pivot.y)
    const top = Math.min(...points.map(p => p.y)), bottom = Math.max(...points.map(p => p.y))
    const position = placePopover({
      anchor: { x: center.x, y: top, width: 0, height: bottom - top },
      size: { width: panel.offsetWidth, height: panel.offsetHeight },
      boundary: { x: 0, y: 0, width: innerWidth, height: boundaryHeight ?? innerHeight },
      placement: "top", offset: animated ? 34 : 14, padding: 8
    })
    panel.style.left = position.x + "px"
    panel.style.top = position.y + "px"
    input.style.left = center.x + "px"
    input.style.top = bottom + "px"
  }
  function start(t: TextObject, index?: number) {
    editing = t
    current = t
    input.value = t.text
    input.focus({ preventScroll: true })
    input.setSelectionRange(index ?? 0,index ?? t.text.length)
    refresh()
  }
  function stop() {
    editing = current = before = pending = undefined
    undo.length = redo.length = 0
    input.blur()
  }
  return { show, start, stop, input, preview: (t: TextObject) => draft?.id === t.id ? draft : t }
}
