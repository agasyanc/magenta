// Boundary for editable artwork. File handles, editor sessions and
// history stay with the caller. Native document and package opens remain separate.
import type { Point, Rectangle } from "@agasyanc/palka/geometry"
import type { FrameObject, ImageAsset, Scene, VectorObject } from "../document"
import type { Payload } from "./storage"

export type ImportSource =
  | { kind: "file", file: Pick<Payload, "name" | "blob"> }
  | { kind: "clipboard", mime: "image/svg+xml" | "text/plain", text: string }

export type ImportTarget =
  | { kind: "open" }
  | { kind: "place", pageId: string, parentId?: string, center: Point }

export type ImportWarning = {
  code: "unsupported" | "approximation" | "missing-reference" | "font-substitution"
  feature: string
  count: number
  firstElementId?: string
}

export type ImportPlan = {
  name: string
  // Detached objects with fresh IDs in source coordinates. Roots
  // have no parentId. The editor consumes the plan once.
  objects: Scene["objects"]
  assets: ImageAsset[]
  viewport?: Rectangle
  rootFrame?: FrameObject
  anchorBounds: Rectangle
  warnings: ImportWarning[]
}

export type ImportResult =
  | { status: "ready", plan: ImportPlan }
  | { status: "unsupported" | "cancelled" }
  | { status: "failed", code: "malformed" | "limit" | "cycle" | "empty" | "asset", message: string }

export type ImportProgress=(stage:"read"|"xml"|"resolve"|"convert"|"validate"|"frame",done:number,total?:number)=>void

export type ImportMetrics={clipCount?:number,clipResolveMs?:number,clipGroupMs?:number,replayed?:number,warmups:number,warmMs:number,maxWarmMs:number,prefetched:number,batches:number,overlapped:number,waitWorkerMs:number,xmlMs:number,xmlChunks:number,maxXmlSliceMs:number}

export interface ImportAdapter {
  prepare(source: ImportSource, options: {
    signal: AbortSignal
    limits: Readonly<{
      inputBytes: number
      depth: number
      expandedElements: number
      pathCommands: number
      originalBytes: number
      decodedPixels: number
    }>
    progress?: ImportProgress
    // Optional detached rendering work. Coordinates are still SVG-local.
    stageVector?:(item:VectorObject,viewport:Rectangle)=>void
    metrics?:ImportMetrics
  }): Promise<ImportResult>
}
