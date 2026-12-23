import { newId } from "./document"
import type { TextObject, TextRun, CharacterStyle } from "./document"

const fields = ["family","bold","size","leading","tracking","color","weight","opticalSize","fontWidth","italic","kerning","ligatures"] as const

export function baseStyle(t: CharacterStyle): CharacterStyle {
  const { family, bold, size, leading, tracking, weight, opticalSize, fontWidth, italic, kerning, ligatures } = t
  return { family, bold, size, leading, tracking, color: t.color, weight, opticalSize, fontWidth, italic, kerning, ligatures }
}

// Ends are exclusive UTF-16 offsets shared by textarea and CanvasKit.
// Runs always cover the entire string and are replaced, never mutated.
export function runsOf(t: TextObject): TextRun[] {
  return t.runs ?? [{ ...baseStyle(t), end: t.text.length }]
}

export function styleAt(t: TextObject, index: number) {
  return baseStyle(t.runs?.find(run => run.end > index) ?? t.runs?.at(-1) ?? t)
}

export function commonStyle(t: TextObject, start: number, end: number): Partial<CharacterStyle> {
  if (start === end) return styleAt(t, Math.max(0,start-1))
  const result: Partial<CharacterStyle> = styleAt(t,start)
  for (const run of runsOf(t)) {
    if (run.end <= start) continue
    for (const field of fields) if (result[field] !== run[field]) delete result[field]
    if (run.end >= end) break
  }
  return result
}

function rewrite(t: TextObject, start: number, end: number, replacement: TextRun[]) {
  const runs: TextRun[] = []
  const used = new Set<string>()
  function add(style: CharacterStyle & {id?:string}, length: number) {
    if (length <= 0) return
    const last = runs.at(-1)
    if (last && fields.every(field => last[field] === style[field])) last.end += length
    else {
      const id = style.id && !used.has(style.id) ? style.id : newId()
      used.add(id)
      runs.push({ ...baseStyle(style), id, end: (last?.end ?? 0) + length })
    }
  }
  const old = runsOf(t)
  let from = 0
  for (const run of old) {
    add(run, Math.min(run.end,start)-from)
    from = run.end
  }
  from = 0
  for (const run of replacement) {
    add(run,run.end-from)
    from = run.end
  }
  from = 0
  for (const run of old) {
    add(run,run.end-Math.max(from,end))
    from = run.end
  }
  if (runs.length) Object.assign(t, baseStyle(runs[0]))
  t.runs = runs.length > 1 ? runs : undefined
}

export type StylePatch = Partial<CharacterStyle> | ((style: CharacterStyle) => Partial<CharacterStyle>)

export function formatRange(t: TextObject, start: number, end: number, patch: StylePatch) {
  const update = typeof patch === "function" ? patch : () => patch
  if (!t.text.length) { Object.assign(t,update(t)); return }
  if (start >= end) return
  const replacement: TextRun[] = []
  for (const run of runsOf(t)) {
    if (run.end <= start) continue
    replacement.push({ ...run, ...update(run), end: Math.min(end,run.end)-start })
    if (run.end >= end) break
  }
  rewrite(t,start,end,replacement)
}

// Bound the common prefix by the caret so typing into repeated letters
// inserts at the actual selection, not at the last matching character.
export function replaceText(t: TextObject, value: string, caret: number, before?: number, pending?: CharacterStyle) {
  const old = t.text
  let start = 0
  const limit = Math.min(before ?? old.length, caret, old.length, value.length)
  while (start < limit && old[start] === value[start]) start++
  if (start && /[\uD800-\uDBFF]/.test(old[start-1])) start--
  let end = old.length, tail = value.length
  while (end > start && tail > Math.max(start,caret) && old[end-1] === value[tail-1]) { end--; tail-- }
  const style = pending ?? styleAt(t, end > start ? start : Math.max(0,start-1))
  const id = end>start ? t.runs?.find(run=>run.end>start)?.id : undefined
  rewrite(t,start,end,[{ ...style, id, end: tail-start }])
  t.text = value
  if (!value) Object.assign(t,style)
}

export function scaleText(t: TextObject, size: number, runs: TextRun[] | undefined, factor: number) {
  t.size = Math.max(1,size * factor)
  t.runs = runs?.map(run => ({ ...run, size: Math.max(1,run.size * factor) }))
}
