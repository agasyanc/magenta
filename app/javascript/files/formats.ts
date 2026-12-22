import { childrenOf, framePath } from "../frames"
import { readColor } from "../appearance"
import { TextureExport, imageURI } from "../texture"
import { svgLayers } from "../appearance"
import type { CanvasKit, TypefaceFontProvider } from "canvaskit-wasm"
import { Point } from "@agasyanc/palka/geometry"
import { pruneImages, newDocument, newId, parseDocument, serializeDocument, vector, type MagentaDocument } from "../document"
import { imageCache, encodeImage, placement, blockCorners } from "../images"
import { parsePaste, pathData } from "../geometry"
import { shapeKnots } from "../knots"
import { bounds } from "../selection"
import { textBlock, textLayout } from "../text"
import { outlineText } from "../outlines"
import type { Payload } from "./storage"

export type DocumentFile = { name: string, content: string }
export interface FileFormat {
  extensions: string[]
  read(source: Payload): Promise<string>
  write?(file: DocumentFile): Blob
}

export const nativeFormat: FileFormat = {
  extensions: ["magenta"],
  read: file => file.blob.text(),
  write: file => new Blob([file.content], { type: "application/json" })
}

export class Formats {
  constructor(private formats: FileFormat[] = [nativeFormat]) {}

  get accept() { return this.formats.flatMap(f => f.extensions.map(ext => "." + ext)).join(",") }

  read(source: Payload) {
    const extension = source.name.split(".").pop()?.toLowerCase() ?? ""
    const format = this.formats.find(f => f.extensions.includes(extension))
    if (!format) throw new Error("Unsupported file format.")
    return format.read(source)
  }

  write(file: DocumentFile, extension = "magenta"): Payload {
    const format = this.formats.find(f => f.extensions.includes(extension))
    if (!format?.write) throw new Error("This format is import only.")
    const base = file.name.replace(/[\x00-\x1f\\/:*?"<>|]/g, "_").trim().slice(0,120) || "Untitled"
    return { name: base + "." + extension, blob: format.write(file) }
  }
}

const title = (name: string) => name.replace(/\.[^.]+$/, "") || "Untitled"
export function editorFormats(kit: CanvasKit, fonts: TypefaceFontProvider) {
  const svg: FileFormat = {
    extensions: ["svg"],
    async read({ name, blob }) {
      const doc = newDocument(title(name))
      const shapes = parsePaste(kit, await blob.text(), new Point(), doc.assets)
      if (!shapes.length) throw new Error("No supported SVG geometry found.")
      doc.objects = shapes.map(vector)
      pruneImages(doc)
      return serializeDocument(doc)
    },
    write: file => new Blob([svgMarkup(parseDocument(file.content),kit,fonts)], { type:"image/svg+xml" })
  }
  const raster: FileFormat = {
    extensions: ["png","jpg","jpeg","webp","gif"],
    async read({ name, blob }) {
      const bitmap = kit.MakeImageFromEncoded(await blob.arrayBuffer())
      if (!bitmap) throw new Error("Could not decode the image.")
      try {
        const doc = newDocument(title(name))
        const asset = { id:newId(), data:await encodeImage(blob) }
        doc.assets.push(asset)
        doc.objects.push(placement(asset,bitmap,new Point(),bitmap.width(),bitmap.height()))
        return serializeDocument(doc)
      } finally { bitmap.delete() }
    }
  }
  const plainText: FileFormat = {
    extensions: ["txt"],
    async read({ name, blob }) {
      const doc = newDocument(title(name))
      const item = textBlock(new Point(),640)
      item.text = (await blob.text()).replace(/\r\n?/g,"\n")
      const engine = textLayout(kit,fonts)
      try { engine.reflow(item) } finally { engine.retain(new Set()) }
      item.center = new Point()
      if (item.text) doc.objects.push(item)
      return serializeDocument(doc)
    }
  }
  return new Formats([nativeFormat,svg,raster,plainText])
}

export function svgMarkup(doc: MagentaDocument, kit: CanvasKit, fonts: TypefaceFontProvider) {
  const engine = textLayout(kit,fonts)
  const points: Point[] = []
  const markup: string[] = []
  const cache = imageCache(kit)
  const textures = new TextureExport(doc.assets,cache.get)
  let pad = 1
  try {
    const groups = childrenOf(doc.objects)
    let serial = 0
    function render(parent?:string,clipped=false) {
      for (const item of groups.get(parent) ?? []) {
        if (item.type==="frame") {
          const d=framePath(item), color=readColor(item.color)
          if (!clipped) points.push(...blockCorners(item).map(n=>n.p))
          markup.push(`<path d="${d}" fill="${color.toHexString()}" fill-opacity="${color.alpha}"/>`)
          const id="magenta-frame-"+serial++
          if (item.clip) markup.push(`<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><g clip-path="url(#${id})">`)
          render(item.id,clipped || item.clip)
          if (item.clip) markup.push("</g>")
          continue
        }
        if (item.type === "image") {
          const data = doc.assets.find(asset => asset.id === item.assetId)!.data
          const { center, width, height, rotation, shear, flipY } = item
          if (!clipped) points.push(...blockCorners(item).map(n => n.p))
          const transform = `translate(${center.x} ${center.y}) rotate(${rotation*180/Math.PI}) matrix(1 0 ${shear ?? 0} 1 0 0) scale(1 ${flipY ? -1 : 1})`
          markup.push(`<image transform="${transform}" x="${-width/2}" y="${-height/2}" width="${width}" height="${height}" preserveAspectRatio="none" href="${imageURI(data)}"/>`)
          continue
        }
        const shapes = item.type === "text" ? outlineText(item,engine.layout(item),fonts) : [item]
        for (const shape of shapes) {
          if (!clipped) for (const node of shapeKnots(shape)) points.push(node.p)
          markup.push(svgLayers(kit,shape,pathData(shape),textures,false,n => { if (!clipped) pad = Math.max(pad,n) }))
        }
      }
    }
    render()
  } finally { engine.retain(new Set()); cache.retain([]) }
  if (!points.length) throw new Error("There is nothing to export.")
  const rect = bounds(points)
  const view = [rect.x-pad,rect.y-pad,rect.width+2*pad,rect.height+2*pad].join(" ")
  return `<svg xmlns="http://www.w3.org/2000/svg" fill="#2a2633" viewBox="${view}">${textures.defs()}${markup.join("")}</svg>`
}
