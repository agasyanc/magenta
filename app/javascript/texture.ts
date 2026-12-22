import { Matrix, Point } from "@agasyanc/palka/geometry"
import { ImagePaint, PatternPaint, type Paint, type ImageFit, type PatternRepeat } from "@agasyanc/palka/paint"
import type { CanvasKit, Image } from "canvaskit-wasm"
import type { Frame } from "./gradients"
import type { ImageAsset } from "./document"

export type Texture = ImagePaint | PatternPaint
export type TextureKind = Texture["kind"]
export const isTexture = (paint: Paint): paint is Texture => paint instanceof ImagePaint || paint instanceof PatternPaint
export const dimensions = (image: Image) => ({width:image.width(),height:image.height()})
type Size = ReturnType<typeof dimensions>

export function texture(kind: TextureKind, asset: string, source: Size, frame: Frame) {
  if (kind === "image") return new ImagePaint({asset})
  const scale = Math.max(Math.min(frame.w/source.width,frame.h/source.height)/3,
    frame.scale/Math.max(source.width,source.height)/10)
  return new PatternPaint({asset,width:source.width*scale,height:source.height*scale})
}

export function encodeTexture(value: Texture) {
  const base = {asset:value.asset,transform:value.transform.toJSON()}
  return value.kind === "image" ? {...base,kind:value.kind,fit:value.fit} as const :
    {...base,kind:value.kind,repeat:value.repeat,width:value.width,height:value.height} as const
}

export function decodeTexture(value: ReturnType<typeof encodeTexture>) {
  const transform = Matrix.from(value.transform)
  const asset = value.asset
  if (value.kind === "image") return new ImagePaint({asset,transform,fit:value.fit})
  if (value.kind === "pattern") return new PatternPaint({asset,transform,width:value.width,height:value.height,repeat:value.repeat})
  throw new Error("Invalid texture")
}

export function resetTexture(value: Texture, mode?: ImageFit | PatternRepeat) {
  const transform = new Matrix()
  return value.kind === "image" ? value.with({transform,fit:(mode ?? value.fit) as ImageFit}) :
    value.with({transform,repeat:(mode ?? value.repeat) as PatternRepeat})
}

// Paint transforms live in document units relative to the shape center.
// Palka computes the source-pixel mapping for both the gizmo and the shader.
export function textureMatrix(paint: Texture, source: Size, frame: Frame) {
  const origin = Matrix.translation(frame.x+frame.w/2,frame.y+frame.h/2)
  const m = paint.matrix(source,{x:-frame.w/2,y:-frame.h/2,width:frame.w,height:frame.h})
  return origin.multiply(paint.kind === "pattern" ? m.translate(-source.width/2,-source.height/2) : m)
}

function repeat(value: Texture) {
  const mode = value.kind === "pattern" ? value.repeat : "no-repeat"
  return [mode === "repeat" || mode === "repeat-x",mode === "repeat" || mode === "repeat-y"]
}

export function textureShader(kit: CanvasKit, value: Texture, image: Image, frame: Frame) {
  const {a,b,c,d,tx,ty} = textureMatrix(value,dimensions(image),frame)
  const [x,y] = repeat(value).map(enabled => enabled ? kit.TileMode.Repeat : kit.TileMode.Decal)
  return image.makeShaderOptions(x,y,kit.FilterMode.Linear,kit.MipmapMode.None,[a,c,tx,b,d,ty,0,0,1])
}

export function imageURI(data: string) {
  const mime = data.startsWith("iVBOR") ? "png" : data.startsWith("/9j/") ? "jpeg" :
    data.startsWith("R0lG") ? "gif" : "webp"
  return "data:image/"+mime+";base64,"+data
}

let serial = 0
export class TextureExport {
  private sources = new Map<string,{id:string,source:Size}>()
  private definitions: string[] = []
  constructor(private assets: ImageAsset[],private get: (asset: ImageAsset) => Image) {}

  register(assetId: string) {
    const known = this.sources.get(assetId)
    if (known) return known
    const asset = this.assets.find(a => a.id === assetId)!
    const source = dimensions(this.get(asset))
    const id = "magenta-bitmap-"+ ++serial
    this.sources.set(assetId,{id,source})
    this.definitions.push(`<image id="${id}" data-magenta-asset="${encodeURIComponent(assetId)}" width="${source.width}" height="${source.height}" href="${imageURI(asset.data)}"/>`)
    return {id,source}
  }

  defs() { return this.definitions.length ? "<defs>"+this.definitions.join("")+"</defs>" : "" }

  pattern(value: Texture, frame: Frame, pad: number) {
    const {id,source} = this.register(value.asset)
    const matrix = textureMatrix(value,source,frame)
    const {a,b,c,d,tx,ty} = matrix
    const [rx,ry] = repeat(value)
    // Keep neighboring copies outside the path on axes with repetition disabled.
    const inv = matrix.inverted()
    const corners = [frame.x-pad,frame.x+frame.w+pad].flatMap(x =>
      [frame.y-pad,frame.y+frame.h+pad].map(y => inv.transformPoint(new Point(x,y))))
    const width = source.width + (rx ? 0 : Math.max(...corners.map(p => Math.abs(p.x)))+1)
    const height = source.height + (ry ? 0 : Math.max(...corners.map(p => Math.abs(p.y)))+1)
    const name = "magenta-pattern-"+ ++serial
    const def = `<defs><pattern id="${name}" patternUnits="userSpaceOnUse" width="${width}" height="${height}" patternTransform="matrix(${a} ${b} ${c} ${d} ${tx} ${ty})"><use href="#${id}"/></pattern></defs>`
    return {def,ref:"url(#"+name+")"}
  }
}
