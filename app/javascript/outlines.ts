import { faceName, variations, verticalOffset } from "./type_style"
import { Appearance, Fill } from "@agasyanc/palka/appearance"
import { parse, type Font, type PathCommand } from "opentype.js"
import type { Paragraph, TypefaceFontProvider } from "canvaskit-wasm"
import { Point } from "@agasyanc/palka/geometry"
import { vector, type TextObject, type VectorObject } from "./document"
import { type Anchor, type Contour, closeContour, inferSmooth } from "./geometry"
import { runsOf } from "./text_runs"

type Source = { bytes: ArrayBuffer, font?: Font }
const sources = new WeakMap<TypefaceFontProvider, Map<string,Source>>()

// Keep the bytes registered with Skia. Parse a face only on its first conversion.
export function registerFont(provider: TypefaceFontProvider, bytes: ArrayBuffer, name: string) {
  provider.registerFont(bytes,name)
  if (!sources.has(provider)) sources.set(provider,new Map())
  sources.get(provider)!.set(name,{bytes})
}

function glyphPaths(commands: PathCommand[], project: (x: number,y: number) => Point,editable:boolean) {
  const paths: Contour[] = []
  let nodes: Anchor[] = []
  for (const cmd of commands) {
    if (cmd.type === "Z") {
      closeContour(paths.at(-1)!)
      continue
    }
    const p = project(cmd.x,cmd.y)
    if (cmd.type === "M") {
      nodes = [{p}]
      paths.push({ nodes, closed:false })
    } else if (cmd.type === "L") {
      // TrueType may repeat the on-curve endpoint immediately after a quad.
      if (!nodes.at(-1)!.p.equals(p)) nodes.push({p})
    } else {
      const prev = nodes.at(-1)!
      const first = project(cmd.x1,cmd.y1)
      const second = cmd.type === "C" ? project(cmd.x2,cmd.y2) : first
      // Exact degree elevation for TrueType quadratic segments.
      const factor = cmd.type === "Q" ? 2/3 : 1
      prev.right = first.subtract(prev.p).multiply(factor)
      nodes.push({ p, left: second.subtract(p).multiply(factor) })
    }
  }
  for (const path of paths) if (!path.closed) closeContour(path)
  if (editable) inferSmooth(paths)
  return paths.filter(path => path.nodes.length > 1)
}

export function outlineText(t: TextObject, layout: { paragraph: Paragraph, width: number, height: number },
  provider: TypefaceFontProvider,editable=true): VectorObject[] {
  const result: VectorObject[] = []
  const faces = sources.get(provider)
  // Shaped glyph clusters use UTF-8 byte offsets, text runs use UTF-16.
  const encoder = new TextEncoder()
  let start = 0, bytes = 0
  const spans = runsOf(t).map(style => {
    bytes += encoder.encode(t.text.slice(start,style.end)).length
    start = style.end
    return { end: bytes, color: style.color, name: faceName(style), variation:variations(style) }
  })
  const sx = t.width / layout.width, sy = t.height / layout.height * (t.flipY ? -1 : 1)
  const offset = verticalOffset(t,layout.paragraph.getHeight())
  function project(x: number, y: number) {
    const dy = (y+offset-layout.height/2)*sy
    const dx = (x-layout.width/2)*sx + (t.shear ?? 0)*dy
    return t.center.add(new Point(dx,dy).rotate(t.rotation))
  }
  const lines = layout.paragraph.getShapedLines()
  try {
    for (const line of lines) for (const run of line.runs) {
      if (!run.glyphs.length) continue
      const span = spans.find(s => s.end > run.offsets[0]) ?? spans.at(-1)!
      const source = faces?.get(span.name)
      if (!source) throw new Error("Missing outline font")
      const font = source.font ??= parse(source.bytes,{lowMemory:true})
      for (let i=0; i<run.glyphs.length; i++) {
        const glyph = font.glyphs.get(run.glyphs[i])
        const options = {variation:span.variation}
        const path = glyph.getPath(run.positions[2*i],run.positions[2*i+1],run.size,options as Parameters<typeof glyph.getPath>[3],font)
        const paths = glyphPaths(path.commands,project,editable)
        const color = (spans.find(s => s.end > run.offsets[i]) ?? span).color
        const appearance = color ? new Appearance([new Fill({ id: "fill", paint: color })]) : undefined
        // Transient export paths never enter the document or animation tracks.
        // Leave the thousands of individual anchors anonymous.
        if (paths.length) result.push(editable ? vector({paths,fill:true,appearance}) :
          {type:"vector",id:t.id+"-glyph-"+result.length,paths,fill:true,appearance})
      }
    }
  } finally {
    for (const line of lines) for (const run of line.runs) run.typeface?.delete()
  }
  return result
}
