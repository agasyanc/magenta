import { Effect, effects, svgEffects } from "./effects"
import { EditorStroke, strokePadding, strokeSettings, svgStroke } from "./strokes"
import { isTexture, encodeTexture, decodeTexture, type TextureExport } from "./texture"
import type { CanvasKit } from "canvaskit-wasm"
import type { Paint } from "@agasyanc/palka/paint"
import { decodeGradient, encodeGradient, gradientFrame, isRamp, svgGradient } from "./gradients"
import { Appearance, Fill, Stroke, type AppearanceItem } from "@agasyanc/palka/appearance"
import { SolidPaint } from "@agasyanc/palka/paint"
import { Color } from "@agasyanc/palka/color"
import type { Shape } from "./geometry"

export const ink = "#2a2633"
export const modes = ["normal", "multiply", "screen", "overlay", "darken", "lighten", "difference"] as const
export type Layer = Fill | Stroke

export function layers(stack: Appearance) {
  if (!(stack.items.at(-1) instanceof Effect)) return stack.items as readonly Layer[]
  return stack.items.filter((item):item is Layer => item instanceof Fill || item instanceof Stroke)
}

// Match from the front so the top stroke stays editable even if only
// some selected objects have additional strokes underneath it.
export function sharedLayers(stacks: Appearance[]) {
  if (stacks.length && stacks.every(stack=>stack===stacks[0])) {
    const rows=layers(stacks[0]).map(({kind},i)=>({kind,indices:Array<number>(stacks.length).fill(i)}))
    return {mixed:false,rows:rows.reverse()}
  }
  const keys = stacks.map(stack => {
    const counts = { fill: 0, stroke: 0 }
    return layers(stack).slice().reverse().map(({kind}) => kind + counts[kind]++).reverse()
  })
  const first = keys[0] ?? []
  const mixed = keys.some(key => key.join() !== first.join())
  const rows = first.map((key,i) => ({
    kind: layers(stacks[0])[i].kind,
    indices: keys.map(order => mixed ? order.indexOf(key) : i)
  })).filter(row => !row.indices.includes(-1)).reverse()
  return { mixed, rows }
}

export function colorOf(item: AppearanceItem) {
  const paint = (item as Layer).paint
  if (isTexture(paint)) return new Color(ink)
  if (isRamp(paint)) return paint.stops[0].color
  if (!(paint instanceof SolidPaint)) throw new Error("Unsupported paint")
  return paint.color
}

export function stroke(id: string, paint: string | Color | Paint, width: number) {
  return new EditorStroke({ id, paint, width, cap: "round", join: "round" })
}

// Older files and new paths use the pen/brush defaults until explicitly styled.
const defaultFill = new Appearance([new Fill({ id: "fill", paint: ink })])
const defaultStroke = new Appearance([stroke("stroke", ink, 2)])
const brushPaint = new WeakMap<Shape, Appearance>()

export function appearance(shape: Shape) {
  if (shape.appearance) return shape.appearance
  if (shape.fill) return defaultFill
  if (!shape.width) return defaultStroke
  const cached = brushPaint.get(shape)
  if (cached && (cached.items[0] as Stroke).width === shape.width) return cached
  const stack = new Appearance([stroke("stroke", ink, shape.width)])
  brushPaint.set(shape,stack)
  return stack
}

export function encodeAppearance(stack: Appearance,encodeStops?:Parameters<typeof encodeGradient>[1]) {
  const paints = layers(stack).map(item => ({
    id: item.id, kind: item.kind, visible: item.visible,
    ...(isTexture(item.paint) ? {texture:encodeTexture(item.paint),opacity:item.opacity} : isRamp(item.paint) ? {gradient: encodeGradient(item.paint,encodeStops)} : {color:colorOf(item).toRgbaString()}),
    ...(item.opacity===1 ? {} : {opacity:item.opacity}),
    blendMode: item.blendMode, ...(item instanceof Stroke ? strokeSettings(item) : {})
  }))
  return [...paints,...effects(stack).map(({id,kind,type,x,y,blur,color,visible}) =>
    ({id,kind,type,x,y,blur,color:color.toRgbaString(),visible}))]
}

export function readColor(value: string) {
  const color = new Color(value)
  if (![color.r,color.g,color.b].every(v => Number.isInteger(v) && v >= 0 && v <= 255) ||
      !(color.alpha >= 0 && color.alpha <= 1)) throw new Error("Invalid color")
  return color
}

export function decodeAppearance(data: unknown): Appearance {
  if (!Array.isArray(data)) throw new Error("Invalid appearance")
  let hasEffects = false
  return new Appearance(data.map(item => {
    if (item?.kind === "effect") {
      hasEffects = true
      const {id,type,x,y,blur,color,visible} = item
      if (typeof id !== "string" || typeof visible !== "boolean" || typeof color !== "string" ||
          (type !== "shadow" && type !== "inner" && type !== "blur") || ![x,y,blur].every(Number.isFinite)) throw new Error("Invalid effect")
      return new Effect({id,type,x,y,blur,visible,color:readColor(color)})
    }
    if (hasEffects) throw new Error("Paint layers must precede effects")
    if (!item || typeof item.id !== "string" || typeof item.visible !== "boolean" ||
        (item.texture === undefined && item.gradient === undefined && typeof item.color !== "string") || !modes.includes(item.blendMode)) throw new Error("Invalid layer")
    const { id, visible, blendMode } = item
    const paint = item.texture !== undefined ? decodeTexture(item.texture) : item.gradient === undefined ? readColor(item.color) : decodeGradient(item.gradient,readColor)
    const opacity = item.opacity ?? 1
    if (item.kind === "fill") return new Fill({ id, paint, visible, blendMode, opacity })
    if (item.kind === "stroke" && item.width > 0) {
      const { width, cap = "round", join = "round", miterLimit, dash, dashOffset, position } = item
      return new EditorStroke({id,paint,width,visible,blendMode,opacity,cap,join,miterLimit,dash,dashOffset},position)
    }
    throw new Error("Invalid layer")
  }))
}

export function svgLayers(kit: CanvasKit, shape: Shape, d: string, textures: TextureExport, clipboard = false, includePadding?: (n:number) => void) {
  const stack = appearance(shape)
  if (clipboard) for (const {paint} of layers(stack)) if (isTexture(paint)) textures.register(paint.asset)
  const open = !shape.fill && !shape.width ? ' data-magenta-open="true"' : ""
  const data = shape.appearance ? encodeURIComponent(JSON.stringify({
    layers: encodeAppearance(stack), fill: !!shape.fill, width: shape.width,
    compositeOpacity:clipboard ? shape.compositeOpacity : undefined
  })) : ""
  const rule = shape.evenOdd ? "evenodd" : "nonzero"
  const visible = layers(stack).filter(layer => layer.visible)
  if (clipboard && !visible.length) return `<path fill="none" fill-rule="${rule}" data-magenta-appearance="${data}" d="${d}"/>`
  let pad = 0
  const markup = visible.map((layer,index) => {
    const width = layer instanceof Stroke ? layer.width : 0
    const padding = layer instanceof Stroke ? strokePadding(kit,layer,shape,d) : 0
    pad = Math.max(pad,padding)
    const gradient = isTexture(layer.paint) ? textures.pattern(layer.paint,gradientFrame(shape,width || 1),padding) :
      isRamp(layer.paint) ? svgGradient(kit,layer.paint,gradientFrame(shape,width || 1),padding) : undefined
    const rgb = gradient?.ref ?? colorOf(layer).toHexString()
    const def = gradient?.def ?? ""
    const meta = !data ? "" : index ? ' data-magenta-layer="true"' : ' data-magenta-appearance="' + data + '"'
    const blend = layer.blendMode === "normal" ? "" : ` style="mix-blend-mode:${layer.blendMode}"`
    const attrs = `opacity="${gradient ? layer.opacity : colorOf(layer).alpha*layer.opacity}"${blend}`
    if (!clipboard && layer instanceof Stroke && shape.paths.length === 1 && shape.paths[0].nodes.length === 1) {
      const {x,y} = shape.paths[0].nodes[0].p
      if (layer.cap === "butt") return ""
      if (layer.cap === "square") return def + `<rect x="${x-width/2}" y="${y-width/2}" width="${width}" height="${width}" fill="${rgb}" ${attrs}/>`
      return def + `<circle cx="${x}" cy="${y}" r="${width/2}" fill="${rgb}" ${attrs}/>`
    }
    const style = layer instanceof Stroke ? svgStroke(kit,layer,shape,d,rgb,padding) : {attrs:`fill="${rgb}"`,def:"",geometry:d}
    const original = style.geometry === d ? "" : ` data-magenta-path="${d}"`
    return def + style.def + `<path ${style.attrs} ${attrs}${meta}${original}${open} fill-rule="${style.fillRule ?? rule}" d="${style.geometry}"/>`
  }).join("")
  if (effects(stack).some(e=>e.visible)) {
    const path = kit.Path.MakeFromSVGString(d)
    if (path) {
      const bounds = path.computeTightBounds()
      path.delete()
      return svgEffects(stack,markup,bounds,pad,includePadding)
    }
  }
  includePadding?.(pad)
  return markup
}
