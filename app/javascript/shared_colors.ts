import { readColor } from "./appearance"
import { newId } from "./document"
import type { Style } from "./styles"

// Portable prototype. A source identifies a local file lineage, never a server grant.
export type ColorSource={documentId:string,styleId:string,snapshot:string}
export type PublishedColor={format:"magenta-color",version:1,source:ColorSource,name:string,light:string,dark:string}

export function sourceKey(source:ColorSource) {
  const {documentId,styleId,snapshot}=source
  if (typeof documentId!=="string" || !documentId || documentId.length>256 ||
      typeof styleId!=="string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(styleId) ||
      typeof snapshot!=="string" || !/^[a-f0-9]{32}$/.test(snapshot))
    throw Error("Invalid shared color source.")
  return JSON.stringify([documentId,styleId])
}

export function readPublication(value:unknown):PublishedColor {
  const color=value as PublishedColor
  if (color?.format!=="magenta-color" || color.version!==1 || !color.source ||
      typeof color.name!=="string" || !color.name.trim() || color.name.length>120 ||
      typeof color.light!=="string" || typeof color.dark!=="string")
    throw Error("Invalid shared color.")
  sourceKey(color.source)
  const {documentId,styleId,snapshot}=color.source
  return {format:"magenta-color",version:1,source:{documentId,styleId,snapshot},name:color.name.trim(),
    light:readColor(color.light).toRgbaString(),dark:readColor(color.dark).toRgbaString()}
}

export function publishColor(documentId:string,entry:Style) {
  if (entry.kind!=="color" || entry.source) throw Error("Choose a local color.")
  return readPublication({format:"magenta-color",version:1,
    source:{documentId,styleId:entry.id,snapshot:newId()},name:entry.name,light:entry.light,dark:entry.dark})
}

export function reviewColor(documentId:string,entries:Style[],color:PublishedColor) {
  if (documentId===color.source.documentId) throw Error("Choose a color from another document.")
  const key=sourceKey(color.source)
  const previous=entries.find((s):s is Style & {source:ColorSource}=>!!s.source && !("libraryId" in s.source) && sourceKey(s.source)===key)
  if (entries.some(s=>s!==previous && s.kind==="color" && s.name.trim()===color.name))
    throw Error("Rename the existing color first.")
  const unchanged=previous && previous.name===color.name && previous.light===color.light && previous.dark===color.dark
  return {previous,unchanged}
}
