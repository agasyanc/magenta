import { assetPayload, imageData } from "./binary_asset"
export { imageData }
import { scaleText } from "./text_runs"
import type { Canvas, CanvasKit, Image as SkImage, Paint } from "canvaskit-wasm"
import type { ResizeSnap } from "./resize"
import { Point } from "@agasyanc/palka/geometry"
import { newId, type ImageAsset, type Block, type ImageObject } from "./document"
import { frame, frameHit, frameDrag, type Drag } from "./selection"

export function transferFiles(data: DataTransfer) {
  const files = Array.from(data.files ?? [])
  if (!files.length) {
    for (const item of Array.from(data.items ?? [])) {
      const file = item.kind === "file" && item.getAsFile()
      if (file) files.push(file)
    }
  }
  return files
}

export function imageFiles(data: DataTransfer) {
  return transferFiles(data).filter(f => /^image\/(png|jpeg|webp|gif)$/i.test(f.type) ||
    !f.type && /\.(png|jpe?g|webp|gif)$/i.test(f.name))
}

export async function encodeImage(file: Blob) {
  return imageData(new Uint8Array(await file.arrayBuffer()))
}

export function decodeBytes(data:string) {
  const native=Uint8Array as Uint8ArrayConstructor & {fromBase64?:(s:string)=>Uint8Array}
  if (native.fromBase64) return native.fromBase64(data)
  const binary=atob(data)
  const bytes=new Uint8Array(binary.length)
  for (let i=0;i<bytes.length;i++) bytes[i]=binary.charCodeAt(i)
  return bytes
}

export function imageCache(kit: CanvasKit, budget?:number) {
  // Identical payloads may have different IDs across documents.
  const decoded = new Map<string | Uint8Array, SkImage>()
  // A sequential exporter borrows one image at a time. Charge a minimum
  // per handle and allow one oversized original while it is being drawn.
  let used=0
  const cost=(image:SkImage)=>Math.max(65536,image.width()*image.height()*4)
  function remove(data:string|Uint8Array,image:SkImage) {
    if (budget!==undefined) used-=cost(image)
    decoded.delete(data)
    image.delete()
  }
  function get(asset: ImageAsset) {
    const data = assetPayload(asset)
    const cached = decoded.get(data)
    if (cached) {
      if (budget!==undefined) {
        decoded.delete(data)
        decoded.set(data,cached)
      }
      return cached
    }
    const image = kit.MakeImageFromEncoded(typeof data==="string" ? decodeBytes(data) : data)
    if (!image) throw new Error("Cannot decode image")
    if (budget!==undefined) {
      used+=cost(image)
      for (const [key,old] of decoded) {
        if (used<=budget) break
        remove(key,old)
      }
    }
    decoded.set(data, image)
    return image
  }
  function retain(assets: ImageAsset[]) {
    const live = new Set(assets.map(assetPayload))
    for (const [asset, image] of decoded) if (!live.has(asset)) {
      remove(asset,image)
    }
  }
  return { get, retain }
}

export function placement(asset: ImageAsset, bitmap: SkImage, center: Point, maxWidth: number, maxHeight: number): ImageObject {
  const scale = Math.min(1, maxWidth / bitmap.width(), maxHeight / bitmap.height())
  return { type: "image", id: newId(), assetId: asset.id, center, rotation: 0,
    width: bitmap.width() * scale, height: bitmap.height() * scale }
}

// The frame stays axis-aligned in image space, even after repeated rotations.
function corners(image: Block) {
  const w = image.width / 2, h = image.height / 2
  return [new Point(-w,-h), new Point(w,-h), new Point(w,h), new Point(-w,h)].map(p => ({ p }))
}

export function blockCorners(image: Block) {
  return corners(image).map(({ p }) => {
    const local = new Point(p.x + (image.shear ?? 0) * p.y, p.y)
    return { p: image.center.add(local.rotate(image.rotation)) }
  })
}

// Transform the same four world points as the vector selection. Resolve
// the result against the original orientation on every pointer sample.
export function groupBlocks(images: Set<Block>) {
  const entries = [...images].map(item => ({
    item, points: blockCorners(item), flipped: !!item.flipY,
    text: item.type === "text" ? { size: item.size, runs: item.runs, column: item.column, fixedHeight: item.fixedHeight, height: item.height } : undefined
  }))
  return {
    points: entries.flatMap(entry => entry.points),
    apply() {
      for (const { item, points, flipped, text } of entries) {
        const [a,b,c,d] = points.map(n => n.p)
        const edge = b.subtract(a)
        const angle = edge.angle()
        const side = d.subtract(a).rotate(-angle)
        item.center = a.add(c).multiply(0.5)
        item.rotation = angle
        item.width = Math.max(0.01, edge.length())
        item.height = Math.max(0.01, Math.abs(side.y))
        if (item.type === "text" && text) {
          const factor = item.height / text.height
          scaleText(item,text.size,text.runs,factor)
          item.column = text.column && text.column * factor
          item.fixedHeight = text.fixedHeight && text.fixedHeight * factor
        }
        item.flipY = flipped !== (side.y < 0) || undefined
        item.shear = Math.abs(side.x) > 1e-8 ? side.x / (side.y < 0 ? -item.height : item.height) : undefined
      }
    }
  }
}

export function blockHit(image: Block, p: Point, zoom: number, selected: boolean) {
  const local = p.subtract(image.center).rotate(-image.rotation)
  local.x -= (image.shear ?? 0) * local.y
  if (selected && (Math.min(image.width, image.height) * zoom >= 12 || local.length() * zoom > 3)) {
    const frame = corners(image)
    const grip = frameHit(frame, local, zoom)
    if (image.type !== "text" || grip?.type === "rotate" || grip?.type === "corner") return grip
    // Include both sides of the border, at any zoom.
    const x = Math.abs(local.x) - image.width/2, y = Math.abs(local.y) - image.height/2
    if (Math.max(x,y) <= 5/zoom && Math.max(x,y) >= -5/zoom) {
      const px = x >= y ? Math.sign(local.x)*image.width/2 : local.x
      const py = y > x ? Math.sign(local.y)*image.height/2 : local.y
      return frameHit(frame,new Point(px,py),zoom)
    }
    return grip
  }
  if (Math.abs(local.x) <= image.width / 2 && Math.abs(local.y) <= image.height / 2) {
    return { type: "body", axis: "center" } as const
  }
}

export function blockDrag(image: Block, start: Point, zoom: number, snap?: ResizeSnap): Drag {
  const { center, rotation, flipY } = image
  const points = corners(image)
  const local = (p: Point) => p.subtract(center).rotate(-rotation)
  const transform = frameDrag(points, local(start), zoom, false, snap)!
  return (p, keys) => {
    transform(local(p), keys)
    const [a,b,c,d] = points.map(n => n.p)
    const edge = b.subtract(a)
    image.center = center.add(a.add(c).multiply(0.5).rotate(rotation))
    // A negative determinant reverses one axis. Keep the frame dimensions
    // positive and express the reflection in the rotated coordinate system.
    const vertical = d.subtract(a)
    const reversed = edge.x * vertical.y < edge.y * vertical.x
    image.flipY = reversed !== !!flipY || undefined
    image.rotation = rotation + edge.angle()
    image.width = Math.max(0.01, edge.length())
    image.height = Math.max(0.01, d.distance(a))
  }
}

export function drawImage(kit: CanvasKit, ctx: Canvas, image: Block, bitmap: SkImage) {
  ctx.save()
  ctx.translate(image.center.x, image.center.y)
  ctx.rotate(image.rotation * 180 / Math.PI, 0, 0)
  if (image.shear) ctx.concat([1,image.shear,0, 0,1,0, 0,0,1])
  if (image.flipY) ctx.scale(1, -1)
  ctx.drawImageRectOptions(bitmap, kit.XYWHRect(0,0,bitmap.width(),bitmap.height()),
    kit.XYWHRect(-image.width/2,-image.height/2,image.width,image.height), kit.FilterMode.Linear, kit.MipmapMode.None)
  ctx.restore()
}

export function drawBlockFrame(kit: CanvasKit, ctx: Canvas, image: Block, zoom: number, paint: Paint) {
  ctx.save()
  ctx.translate(image.center.x, image.center.y)
  ctx.rotate(image.rotation * 180 / Math.PI, 0, 0)
  const gizmo = frame(corners(image), zoom)
  const { x, y, width, height } = gizmo.bounds
  ctx.drawRect(kit.XYWHRect(x, y, width, height), paint)
  for (const { position: p } of [...gizmo.corners,...gizmo.sides]) {
    const rect = kit.XYWHRect(p.x - 3/zoom,p.y - 3/zoom,6/zoom,6/zoom)
    paint.setStyle(kit.PaintStyle.Fill)
    paint.setColor(kit.WHITE)
    ctx.drawRect(rect,paint)
    paint.setStyle(kit.PaintStyle.Stroke)
    paint.setColor(kit.Color(228,0,115))
    ctx.drawRect(rect,paint)
  }
  ctx.restore()
}
