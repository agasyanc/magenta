import { faceName, variations, verticalOffset } from "./type_style"
import { Color } from "@agasyanc/palka/color"
import { registerFont } from "./outlines"
import type { Canvas, CanvasKit, Paragraph, ParagraphBuilder, TypefaceFontProvider } from "canvaskit-wasm"
import { Point } from "@agasyanc/palka/geometry"
import { newId, type TextObject, type CharacterStyle } from "./document"

export async function loadFonts(kit: CanvasKit, urls: string[]) {
  const fonts = kit.TypefaceFontProvider.Make()
  const names = ["Inter", "InterBold", "NotoSerif", "NotoSerifBold","InterVariable","InterItalicVariable","NotoSerifVariable","NotoSerifItalicVariable"]
  await Promise.all(urls.map(async (url, i) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error("Cannot load " + names[i])
    registerFont(fonts, await response.arrayBuffer(), names[i])
  }))
  return fonts
}

export function textBlock(origin: Point, column?: number): TextObject {
  return { type: "text", id: newId(), center: origin, rotation: 0, width: 1, height: 1,
    text: "", size: 32, leading: 120, tracking: 0, family: "Inter", bold: false, align: "Left", column }
}

export type TextSizing = "width" | "height" | "fixed"
export function textSizing(t: TextObject): TextSizing {
  return t.fixedHeight !== undefined ? "fixed" : t.column !== undefined ? "height" : "width"
}

export function setTextSizing(t: TextObject, mode: TextSizing) {
  t.column = mode === "width" ? undefined : t.column ?? t.width
  t.fixedHeight = mode === "fixed" ? t.fixedHeight ?? t.height : undefined
}

type Layout = { paragraph: Paragraph, width: number, height: number, key: string }
export function textLayout(kit: CanvasKit, fonts: TypefaceFontProvider) {
  // Paragraphs are immutable after layout. Repeated labels can share the
  // same shaped glyphs, including when a group changes scale.
  type Entry=Layout & {users:number}
  const cache = new Map<string, Entry>()
  const shared = new Map<string, Entry>()
  // Shaping a batch of distinct labels often uses just a few base styles.
  // Builders are scratch space. Only immutable paragraphs survive a batch.
  let builders:Map<string,ParagraphBuilder>|undefined
  function batch<T>(work:()=>T) {
    if (builders) return work()
    builders=new Map()
    try {return work()} finally {
      for (const builder of builders.values()) builder.delete()
      builders=undefined
    }
  }
  function release(entry:Entry) {
    if (--entry.users) return
    shared.delete(entry.key)
    entry.paragraph.delete()
  }
  function paragraphLayout(t: TextObject) {
    const key = JSON.stringify([t.color,t.family,t.bold,t.size,t.leading,t.tracking,t.align,t.column,t.text,t.runs,t.weight,t.fontWidth,t.opticalSize,t.italic,t.kerning,t.ligatures])
    const old = cache.get(t.id)
    if (old?.key === key) return old
    const existing=shared.get(key)
    if (existing) {
      if (old) release(old)
      existing.users++
      cache.set(t.id,existing)
      return existing
    }
    function face(s: CharacterStyle) {
      return new kit.TextStyle({ fontFamilies: [faceName(s)], fontSize: s.size,
        fontFeatures: [{name:"kern",value:s.kerning===false ? 0 : 1},{name:"liga",value:s.ligatures===false ? 0 : 1}],
        fontVariations: faceName(s).endsWith("Variable") ? Object.entries(variations(s)).map(([axis,value])=>({axis,value})) : [],
        color: s.color ? kit.Color(...new Color(s.color).toArray()) : kit.Color(42,38,51), heightMultiplier: s.leading / 100, halfLeading: true,
        letterSpacing: s.tracking / 100 * s.size })
    }
    const styleKey=builders && JSON.stringify([t.color,t.family,t.bold,t.size,t.leading,t.tracking,t.align,
      t.weight,t.fontWidth,t.opticalSize,t.italic,t.kerning,t.ligatures])
    let builder=styleKey ? builders?.get(styleKey) : undefined
    let pooled=!!builder
    if (builder) builder.reset()
    else {
      const style=new kit.ParagraphStyle({
        textAlign:kit.TextAlign[t.align],disableHinting:true,textStyle:face(t)
      })
      builder=kit.ParagraphBuilder.MakeFromFontProvider(style,fonts)
      if (builders && styleKey && builders.size<32) {
        builders.set(styleKey,builder)
        pooled=true
      }
    }
    let paragraph:Paragraph
    try {
      if (t.runs) {
        let start = 0
        for (const run of t.runs) {
          builder.pushStyle(face(run))
          builder.addText(t.text.slice(start,run.end))
          builder.pop()
          start = run.end
        }
      } else builder.addText(t.text || "\u200b")
      paragraph=builder.build()
    } finally {if (!pooled) builder.delete()}
    paragraph.layout(t.column ?? 1e7)
    const width = t.column ?? Math.max(t.size * 0.6, Math.ceil(paragraph.getMaxIntrinsicWidth() + 0.1))
    if (!t.column) paragraph.layout(width)
    const height = Math.max(1, paragraph.getHeight())
    const result = { key, paragraph, width, height, users:1 }
    if (old) release(old)
    shared.set(key,result)
    cache.set(t.id, result)
    return result
  }

  // The frame can be taller or shorter than the paragraph. Preserve
  // natural line metrics and allow overflow to remain visible and editable.
  function layout(t: TextObject) {
    const natural = paragraphLayout(t)
    return t.fixedHeight === undefined ? natural : { ...natural, height: t.fixedHeight }
  }

  function reflow(t: TextObject, origin?: Point, stretch = new Point(1,1)) {
    const natural = layout(t)
    const width = natural.width * stretch.x, height = natural.height * stretch.y
    const delta = origin ? new Point(width/2,height/2) : new Point((width-t.width)/2,(height-t.height)/2)
    t.center = (origin ?? t.center).add(delta.rotate(t.rotation))
    t.width = width
    t.height = height
  }

  function indexAt(t: TextObject, point: Point) {
    const { paragraph, width, height } = layout(t)
    const p = point.subtract(t.center).rotate(-t.rotation)
    const x = p.x - (t.shear ?? 0)*p.y
    return Math.min(t.text.length, paragraph.getGlyphPositionAtCoordinate(
      (x/t.width+0.5)*width, ((t.flipY ? -p.y : p.y)/t.height+0.5)*height-verticalOffset(t,paragraph.getHeight())).pos)
  }

  function draw(ctx: Canvas, t: TextObject, zoom: number, input?: HTMLTextAreaElement) {
    const { paragraph, width, height } = layout(t)
    ctx.save()
    ctx.translate(t.center.x, t.center.y)
    ctx.rotate(t.rotation * 180/Math.PI,0,0)
    if (t.shear) ctx.concat([1,t.shear,0, 0,1,0, 0,0,1])
    ctx.scale(t.width/width, (t.flipY ? -1 : 1)*t.height/height)
    ctx.translate(-width/2,-height/2+verticalOffset(t,paragraph.getHeight()))
    if (input) {
      const start = input.selectionStart, end = input.selectionEnd
      const paint = new kit.Paint()
      if (start !== end) {
        paint.setColor(kit.Color(237,0,124,0.2))
        for (const { rect } of paragraph.getRectsForRange(start,end,kit.RectHeightStyle.Max,kit.RectWidthStyle.Tight)) {
          ctx.drawRect(rect, paint)
        }
      } else {
        const glyph = paragraph.getGlyphInfoAt(start)?.graphemeLayoutBounds
        const line = paragraph.getLineMetrics().at(-1)
        const x = glyph?.[0] ?? (line ? line.left+line.width : 0)
        const y = glyph?.[1] ?? (line ? line.baseline-line.ascent : 0)
        const h = glyph ? glyph[3]-glyph[1] : line?.height ?? height
        paint.setColor(kit.Color(237,0,124))
        paint.setStrokeWidth(1.5*width/t.width/zoom)
        ctx.drawLine(x,y,x,y+h,paint)
      }
      paint.delete()
    }
    ctx.drawParagraph(paragraph,0,0)
    ctx.restore()
  }

  function retain(ids: Set<string>) {
    for (const [id, entry] of cache) if (!ids.has(id)) {
      release(entry)
      cache.delete(id)
    }
  }
  return { layout, reflow, indexAt, draw, retain, batch }
}
