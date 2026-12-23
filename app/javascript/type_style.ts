import type { CharacterStyle, TextObject } from "./document"

export const axes = {
  weight: {tag:"wght",min:100,max:900},
  opticalSize: {tag:"opsz",min:14,max:32},
  fontWidth: {tag:"wdth",min:62.5,max:100}
}
export type Axis = keyof typeof axes

export function axisValue(style:CharacterStyle, key:Axis) {
  return style[key] ?? (key==="weight" ? style.bold ? 700 : 400 : key==="fontWidth" ? 100 : 14)
}

export function faceName(style:CharacterStyle) {
  if (style.italic || style.weight !== undefined || style.fontWidth !== undefined || style.opticalSize !== undefined)
    return style.family + (style.italic ? "Italic" : "") + "Variable"
  return style.family + (style.bold ? "Bold" : "")
}

export function variations(style:CharacterStyle) {
  const other = style.family==="Inter" ? "opticalSize" : "fontWidth"
  return {wght:axisValue(style,"weight"),[axes[other].tag]:axisValue(style,other)}
}

export function verticalOffset(t:TextObject, height:number) {
  return ((t.fixedHeight ?? height)-height) * (t.vertical==="Bottom" ? 1 : t.vertical==="Middle" ? .5 : 0)
}
