import { AppearanceItem, Stroke, type Appearance } from "@agasyanc/palka/appearance"
import { Color } from "@agasyanc/palka/color"
import type { Canvas, CanvasKit, ImageFilter, Path } from "canvaskit-wasm"

export const effectNames = { shadow:"Drop shadow", inner:"Inner shadow", blur:"Layer blur" }
export type EffectKind = keyof typeof effectNames
type Settings = { type:EffectKind, x:number, y:number, blur:number, color:Color, visible:boolean }

export class Effect extends AppearanceItem {
  readonly kind = "effect"
  readonly type: EffectKind
  readonly x: number
  readonly y: number
  readonly blur: number
  readonly color: Color

  constructor({id,visible,type="shadow",x=0,y=4,blur=8,color=new Color("rgba(0,0,0,0.25)")}:Partial<Settings> & {id:string}) {
    super({id,visible})
    if (!Object.hasOwn(effectNames,type) || typeof type !== "string" || ![x,y,blur].every(Number.isFinite) || blur<0)
      throw new Error("Invalid effect")
    this.type = type
    this.x = x
    this.y = y
    this.blur = blur
    this.color = color
    Object.freeze(this)
  }

  with(patch:Partial<Settings>) { return new Effect({...this,...patch}) }
}

export function effects(stack:Appearance) {
  return stack.items.filter((item):item is Effect => item instanceof Effect)
}

function filter(kit:CanvasKit, effect:Effect):ImageFilter {
  const {type,x,y,blur,color} = effect
  const sigma = blur/2
  const f = kit.ImageFilter
  if (type === "blur") return f.MakeBlur(sigma,sigma,kit.TileMode.Decal,null)
  const tint = kit.Color(...color.toArray())
  if (type === "shadow") return f.MakeDropShadow(x,y,sigma,sigma,tint,null)

  // Tint the inverse of the shifted alpha, then preserve the original silhouette.
  const offset = f.MakeOffset(x,y,null)
  const soft = sigma ? f.MakeBlur(sigma,sigma,kit.TileMode.Decal,offset) : offset
  const inverse = kit.ColorFilter.MakeBlend(tint,kit.BlendMode.SrcOut)
  const shadow = f.MakeColorFilter(inverse,soft)
  const result = f.MakeBlend(kit.BlendMode.SrcATop,null,shadow)
  shadow.delete()
  inverse.delete()
  if (soft !== offset) soft.delete()
  offset.delete()
  return result
}

// The bottom effect sees the combined paint layers. Each next effect sees the previous result.
export function beginEffects(kit:CanvasKit,canvas:Canvas,stack:Appearance,path?:Path) {
  let chain:ImageFilter|null = null
  for (const effect of stack.items) {
    if (!(effect instanceof Effect)) continue
    if (!effect.visible || (effect.type === "blur" && !effect.blur)) continue
    const next = filter(kit,effect)
    if (!chain) chain = next
    else {
      const combined = kit.ImageFilter.MakeCompose(next,chain)
      next.delete()
      chain.delete()
      chain = combined
    }
  }
  if (!chain) return
  const paint = new kit.Paint()
  paint.setImageFilter(chain)
  // A saveLayer bounds hint alone need not constrain the GPU filter.
  // Limit the output clip to the complete stroke and filter footprint.
  // Use the ordinary clip for profiled strokes and projected canvases.
  canvas.save()
  if (path) {
    const [a,c,,b,d]=canvas.getTotalMatrix()
    if (!b && !c && a && d) {
      const pixel=1/Math.min(Math.abs(a),Math.abs(d))
      let stroke=0,pad=2*pixel
      for (const layer of stack.items) if (layer.visible) {
        if (layer instanceof Stroke) stroke=Math.max(stroke,layer.width*Math.max(2,layer.miterLimit))
        if (layer instanceof Effect) pad+=2*layer.blur+Math.max(Math.abs(layer.x),Math.abs(layer.y))+2*pixel
      }
      pad+=stroke
      const [l,t,r,bottom]=path.getBounds()
      canvas.clipRect(kit.LTRBRect(l-pad,t-pad,r+pad,bottom+pad),kit.ClipOp.Intersect,false)
    }
  }
  canvas.saveLayer(paint)
  paint.delete()
  chain.delete()
  return ()=>{
    canvas.restore() // composite the filtered layer
    canvas.restore() // restore the previous clip
  }
}

export function svgEffects(stack:Appearance,markup:string,bounds:Float32Array,padding:number,includePadding?:(n:number)=>void) {
  let input = "SourceGraphic", body = ""
  for (const [i,e] of effects(stack).entries()) {
    if (!e.visible || (e.type === "blur" && !e.blur)) continue
    const output = "effect"+i
    const sigma = e.blur/2
    padding += Math.ceil(3*sigma) + (e.type === "blur" ? 0 : Math.max(Math.abs(e.x),Math.abs(e.y)))
    if (e.type === "blur") {
      body += `<feGaussianBlur in="${input}" stdDeviation="${sigma}" result="${output}"/>`
    } else {
      body += `<feOffset in="${input}" dx="${e.x}" dy="${e.y}" result="offset"/>`
      if (sigma) body += `<feGaussianBlur in="offset" stdDeviation="${sigma}" result="offset"/>`
      body += `<feFlood flood-color="${e.color.toHexString()}" flood-opacity="${e.color.alpha}" result="color"/>`
      const inner = e.type === "inner"
      body += `<feComposite in="color" in2="offset" operator="${inner?"out":"in"}" result="shadow"/>`
      body += inner ? `<feComposite in="shadow" in2="${input}" operator="atop" result="${output}"/>` :
        `<feComposite in="${input}" in2="shadow" operator="over" result="${output}"/>`
    }
    input = output
  }
  includePadding?.(padding)
  if (!body) return markup
  const [x,y,right,bottom] = bounds
  const id = "magenta-fx-"+crypto.randomUUID()
  const region = `x="${x-padding}" y="${y-padding}" width="${right-x+2*padding}" height="${bottom-y+2*padding}"`
  return `<defs><filter id="${id}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" ${region}>${body}</filter></defs><g filter="url(#${id})">${markup}</g>`
}
