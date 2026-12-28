import type { Color } from "@agasyanc/palka/color"
import { planExport, type ExportPlan, type ExportRequest } from "../export_plan"
import { copyTransforms, maxMultiplicity } from "../vector_effects"
import { artworkPainter } from "../artwork_painter"
import { pathCache } from "../render_cache"
import { bakeEnvelope } from "../surface_envelope"
import { booleanResult } from "../path_operations"
import { extent, framePath } from "../frames"
import { readColor } from "../appearance"
import { TextureExport, imageURI } from "../texture"
import { svgLayers } from "../appearance"
import type { CanvasKit, TypefaceFontProvider } from "canvaskit-wasm"
import { Point } from "@agasyanc/palka/geometry"
import { viewPage, newDocument, newId, parseDocument, serializeDocument, type MagentaDocument } from "../document"
import { imageCache, encodeImage, placement, blockCorners } from "../images"
import { svgDocument, svgImportAdapter, svgLimits } from "./svg_import"
import { pathData } from "../geometry"
import { bounds } from "../selection"
import { textBlock, textLayout } from "../text"
import { outlineText } from "../outlines"
import type { Payload } from "./storage"

export type DocumentFile = { pageId?:string, name: string, content: string }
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

export function exportName(name:string) {
  return name.replace(/[\x00-\x1f\\/:*?"<>|]/g, "_").trim().slice(0,120) || "Untitled"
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
    const base = exportName(file.name)
    return { name: base + "." + extension, blob: format.write(file) }
  }
}

const title = (name: string) => name.replace(/\.[^.]+$/, "") || "Untitled"
export function editorFormats(kit: CanvasKit, fonts: TypefaceFontProvider) {
  const svg: FileFormat = {
    extensions: ["svg"],
    async read({ name, blob }) {
      const result=await svgImportAdapter(kit,fonts).prepare({kind:"file",file:{name,blob}},
        {signal:new AbortController().signal,limits:svgLimits})
      if(result.status!=="ready") throw new Error(result.status==="failed" ? result.message : "Cannot import SVG.")
      return serializeDocument(svgDocument(result.plan))
    },
    write: file => {
      const doc = parseDocument(file.content)
      const page = file.pageId ?? doc.book?.pages.find(p=>p.objects.length)?.id
      return new Blob([svgMarkup(page ? viewPage(doc,page) : doc,kit,fonts)], { type:"image/svg+xml" })
    }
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

export function svgMarkup(doc: MagentaDocument, kit: CanvasKit, fonts: TypefaceFontProvider,request:ExportRequest={target:{kind:"page"}},
  output?:{plan:ExportPlan,width:number,height:number,background?:Color}) {
  const engine = textLayout(kit,fonts)
  const markup: string[] = []
  const cache = imageCache(kit,8*1024*1024)
  const textures = new TextureExport(doc.assets,cache.get)
  const paths=pathCache(kit)
  const paint=new kit.Paint()
  paint.setAntiAlias(true)
  try {
    const plan=output?.plan ?? planExport(kit,doc,request,engine,fonts)
    const {groups,placements,transform,box}=plan
    const matrix=(m:typeof transform)=>[m.a,m.b,m.c,m.d,m.tx,m.ty].join(" ")
    const background=output?.background
    if (background) markup.push(`<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="${background.toHexString()}" fill-opacity="${background.alpha}"/>`)
    if (!transform.is_identity()) markup.push(`<g transform="matrix(${matrix(transform)})">`)
    const assets=new Map(doc.assets.map(a=>[a.id,a]))
    const draw=artworkPainter(kit,assets,groups,cache,engine,paths,paint,
      group=>booleanResult(kit,group,groups),placements)
    let serial = 0,multiplicity=1
    function render(parent?:string,only?:string,skip?:string) {
      for (const item of groups.get(parent) ?? []) {
        if (item.id===skip || only && item.id!==only) continue
        const placement=placements.get(item)
        if (placement) markup.push(`<g transform="matrix(${matrix(placement.matrix)})" opacity="${placement.opacity}">`)
        if(item.compositeOpacity!==undefined) markup.push(`<g opacity="${item.compositeOpacity}">`)
        writeItem(item)
        if(item.compositeOpacity!==undefined) markup.push("</g>")
        if (placement) markup.push("</g>")
      }
    }
    function writeItem(item:MagentaDocument["objects"][number]) {
      if (item.type==="group") {
        if (item.vectorEffect?.kind==="surfaceEnvelope") {
          const group=item
          const image=bakeEnvelope(kit,group,ctx=>draw(ctx,group))
          if (!image) return
          const {center,width,height,data}=image
          const x=center.x-width/2,y=center.y-height/2
          markup.push(`<image x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="none" href="${imageURI(data)}"/>`)
          return
        }
        if (item.vectorEffect) {
          const id="magenta-copies-"+serial++
          const matrices=copyTransforms(item,(groups.get(item.id) ?? []).flatMap(extent))
          const previous=multiplicity
          multiplicity*=matrices.length+1
          markup.push('<defs><g id="'+id+'">')
          render(item.id)
          markup.push("</g></defs>")
          if (multiplicity<=maxMultiplicity) for (const m of matrices) {
            const matrix=[m.a,m.b,m.c,m.d,m.tx,m.ty].join(" ")
            markup.push('<use href="#'+id+'" transform="matrix('+matrix+')"/>')
          }
          multiplicity=previous
          markup.push('<use href="#'+id+'"/>')
          return
        }
        const mask=item.maskId && groups.get(item.id)?.find(child=>child.id===item.maskId && !child.hidden)
        if (mask) {
          const id="magenta-mask-"+serial++
          const filter=id+"-inverse"
          markup.push("<defs>")
          if (item.maskInverted) {
            // Cover the whole group even when the source has tiny bounds.
            const box=bounds(blockCorners(item).map(n=>n.p))
            markup.push(`<filter id="${filter}" filterUnits="userSpaceOnUse" x="${box.x-box.width}" y="${box.y-box.height}" width="${3*box.width}" height="${3*box.height}"><feComponentTransfer><feFuncA type="table" tableValues="1 0"/></feComponentTransfer></filter>`)
          }
          markup.push(`<mask id="${id}" style="mask-type:alpha">`)
          if (item.maskInverted) markup.push(`<g filter="url(#${filter})">`)
          render(item.id,mask.id)
          if (item.maskInverted) markup.push("</g>")
          markup.push(`</mask></defs><g mask="url(#${id})">`)
        } else markup.push("<g>")
        render(item.id,undefined,mask ? mask.id : undefined)
        markup.push("</g>")
        return
      }
      if (item.type==="frame") {
        const d=framePath(item), color=readColor(item.color)
        markup.push(`<path d="${d}" fill="${color.toHexString()}" fill-opacity="${color.alpha}"/>`)
        const id="magenta-frame-"+serial++
        if (item.clip) markup.push(`<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><g clip-path="url(#${id})">`)
        render(item.id)
        if (item.clip) markup.push("</g>")
        return
      }
      if (item.type === "image") {
        const data = assets.get(item.assetId)!.data
        const { center, width, height, rotation, shear, flipY } = item
        const transform = `translate(${center.x} ${center.y}) rotate(${rotation*180/Math.PI}) matrix(1 0 ${shear ?? 0} 1 0 0) scale(1 ${flipY ? -1 : 1})`
        markup.push(`<image transform="${transform}" x="${-width/2}" y="${-height/2}" width="${width}" height="${height}" preserveAspectRatio="none" href="${imageURI(data)}"/>`)
        return
      }
      const shapes = item.type === "text" ? plan.outlines.get(item) ?? outlineText(item,engine.layout(item),fonts,false) : [item]
      for (const shape of shapes) markup.push(svgLayers(kit,shape,pathData(shape),textures))
    }
    render()
    if (!transform.is_identity()) markup.push("</g>")
    const dimensions=output ? ` width="${output.width}" height="${output.height}"` : ""
    return `<svg xmlns="http://www.w3.org/2000/svg"${dimensions} fill="#2a2633" viewBox="${box.to_xywh.join(" ")}">${textures.defs()}${markup.join("")}</svg>`
  } finally { paint.delete(); paths.retain([]); engine.retain(new Set()); cache.retain([]) }
}
