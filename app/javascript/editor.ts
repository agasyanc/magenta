import { pathCache, sceneIndex, around } from "./render_cache"
import { drawMarkers } from "./markers"
import { shareAssets, trimHistory } from "./history"
import { textResizeDelta, type ResizeSnap } from "./resize"
import { inspectDistances } from "./distances"
import { drawMeasures } from "./spacing"
import { movementSnap, type Guides } from "./movement"
import { mergeDrawing, type Drawing } from "./files/merge"
import { commentScene } from "./comment_anchors"
import { reconcileMotion } from "./motion"
import { layoutFrame } from "./animated_text"
import { animatedAppearance } from "./animated_appearance"
import { autoKeyController, recordChanges } from "./auto_key"
import { initialRemap, normalPlayback, readPlayback, type Clip, type FramePlayback, defaultTimeline, readTimeline, frameTimes, timelineScopes, type TimelineView, type Timeline } from "./timing"
import { svgMarkup } from "./files/formats"
import { frameControls } from "./frame_controls"
import { adopt, frameSelection, unpackFrames, followFrames, childrenOf, drawContainer, extent, frameAt, makeFrame, orderFrames, reparent, subtree, visibleAt, type Item } from "./frames"
import type { FrameObject } from "./document"
import { selectionPNG } from "./copy_image"
import { textChanges, initialPose, propertyAt, animationProperties, pruneTracks, sampleObject, validateTracks, type AnimationKey, type AnimationTrack } from "./animation"
import { beginEffects } from "./effects"
import { drawStroke } from "./strokes"
import { TextureEditor } from "./texture_editor"
import { TextureExport, textureShader, isTexture, dimensions, texture, type TextureKind } from "./texture"
import { GradientEditor } from "./gradient_editor"
import { gradientFrame, isRamp, shader, switchPaint } from "./gradients"
import { Appearance, Fill, Stroke } from "@agasyanc/palka/appearance"
import { appearanceControls } from "./appearance_controls"
import { appearance, colorOf, layers, stroke, svgLayers } from "./appearance"
import { Toggle } from "@agasyanc/palka/ui"
import { notify } from "./notifications"
import { outlineText } from "./outlines"
import { scaleText } from "./text_runs"
import { connect, breakEdge, removePoints } from "./contours"
import { curvePull, toggleSmooth } from "./curves"
import { shapeKnots, knots, edgeKnots, markerAt, translation, selectedParts, handle, Handle, owner } from "./knots"
import { corners, roundDrag } from "./corners"
import { setTextSizing, textBlock, textLayout } from "./text"
import { textControls } from "./text_controls"
import type { Canvas, CanvasKit, Paint, TypefaceFontProvider } from "canvaskit-wasm"
import { AutoPanController, type Camera } from "@agasyanc/palka/camera"
import { Matrix, Point, Rectangle, snapDirection } from "@agasyanc/palka/geometry"
import { PenTool } from "@agasyanc/palka/path"
import { box, brush, nodes, parsePaste, pathData, insertAt, segmentAt, reverse, transformNodes, type Anchor, type Shape } from "./geometry"
import { binding, type Tool } from "./keys"
import { bounds, extrude, frame, frameHit, frameDrag, references, type Drag, type Modifiers } from "./selection"
import { identifyParts, pruneImages, newDocument, vector, duplicateVector, parseDocument, serializeDocument, newId, snapshotContent, type Block, type TextObject, type ImageAsset, type VectorObject } from "./document"
import { groupBlocks, blockCorners, imageCache, imageFiles, encodeImage, placement, blockHit, blockDrag, drawImage, drawBlockFrame } from "./images"

export type Checkpoint = { session: object, version:object, assets: ImageAsset[], content: string, name:string }
type Snapshot = Omit<Checkpoint,"name"> & {blocks:string[], active?:string, selected:string[], expected?:Drawing}

export function createEditor(kit: CanvasKit, camera: Camera, canvas: HTMLCanvasElement, refresh: () => void, fonts?: TypefaceFontProvider) {
  let revision = 0
  let previewing = false
  let timelineView:TimelineView | undefined
  let clipDraft:Clip | undefined
  let curveDraft: Item | undefined
  let doc = newDocument()
  let session = {}
  // History rehydrates typed objects, which can reorder serialized fields.
  // Keep the checkpoint identity through undo, redo and cancelled gestures.
  let version = {}
  let observer: ((state:Checkpoint)=>void) | undefined
  function publish(content?:string, identity = {}) {
    version = identity
    spatial=undefined
    snapVersion=undefined
    paths.retain(doc.objects)
    observer?.({session,version,name:doc.name,content:content ?? snapshotContent(doc),assets:doc.assets})
  }
  function watchDocument(listener:(state:Checkpoint)=>void) {
    observer = listener
    publish()
  }
  function vectors(): VectorObject[] {
    return doc.objects.filter(s => s.type === "vector")
  }
  const paths=pathCache(kit)
  let spatial:ReturnType<typeof sceneIndex>|undefined
  let snapVersion:object|undefined
  function index() { return spatial ??= sceneIndex(doc.objects) }
  function nearby(p:Point) {
    return index().query(around(p,8/camera.zoom))
  }
  function drawingReferences() {
    if (snapVersion!==version) {
      resolver=references(vectors())
      snapVersion=version
    }
  }
  const cache = imageCache(kit)
  const blocks = new Set<Block>()
  let active: VectorObject | undefined
  let diameter = 100
  let primary = false, shift = false
  let last: Point | undefined
  let press = new Point()
  let live: Modifiers = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }
  const autoPan = new AutoPanController({
    bounds: () => ({ width: canvas.clientWidth, height: canvas.clientHeight }),
    pan(delta, cursor) {
      if (!drag) return
      camera.panBy(delta)
      last = camera.toWorld(cursor.x, cursor.y)
      drag(last, live)
      refresh()
    }
  })
  let marquee: Rectangle | undefined
  let guides:Guides = {}
  let resolver = references(vectors())
  const sizeLabel = document.querySelector("output")!
  let tool: Tool = "move"
  let hand = false
  let preview: Point | undefined
  let drag: Drag | undefined
  let finish: (() => void) | undefined
  let pointer: number | undefined
  let before: Snapshot
  const selected = new Set<Anchor>()
  const undo: Snapshot[] = [], redo: Snapshot[] = []
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-tool]"), element =>
    new Toggle({ element, controlled: true, onChange: () => {
      cancel()
      endText()
      choose(element.dataset.tool as Tool)
      canvas.focus()
    } }))
  let hovered: Anchor | undefined
  const paint = new kit.Paint()
  let plainFill:Paint|undefined
  paint.setAntiAlias(true)
  paint.setStrokeCap(kit.StrokeCap.Round)
  paint.setStrokeJoin(kit.StrokeJoin.Round)
  const ink = kit.Color(42, 38, 51), pink = kit.Color(228, 0, 115)
  const world = (e: PointerEvent) => camera.toWorld(e.clientX, e.clientY)

  const gradient = new GradientEditor(refresh)
  const bitmap = new TextureEditor(id => cache.get(doc.assets.find(asset => asset.id === id)!),refresh)

  const paintKeys = animatedAppearance(gradient,bitmap,camera,canvas,refresh,(id,tracks,asset)=>{
    animation.replaceMany(new Map([[id,tracks]]),asset)
  })

  async function setTexture(shapes: VectorObject[], ids: string[], kind: TextureKind, source: File | string) {
    const current = doc
    const stacks = shapes.map(appearance)
    const at = autoKey.selection()?.time
    try {
      const data = typeof source === "string" ? doc.assets.find(asset => asset.id === source)?.data : await encodeImage(source)
      if (!data || doc !== current || pointer !== undefined || editing || at !== autoKey.selection()?.time ||
          shapes.some((shape,i) => !(previewing ? paintKeys.owns(shape) : doc.objects.includes(shape)) || appearance(shape) !== stacks[i])) return
      const asset = doc.assets.find(a => a.data === data) ?? {id:newId(),data}
      const size = dimensions(cache.get(asset))
      const next = shapes.map((shape,i) => {
        const layer = layers(stacks[i]).find(item => item.id === ids[i])!
        const frame = gradientFrame(shape,layer instanceof Stroke ? layer.width : 1)
        const paint = isTexture(layer.paint) && layer.paint.kind === kind ?
          layer.paint.with({asset:asset.id}) : texture(kind,asset.id,size,frame)
        return stacks[i].update(layer.id,{paint})
      })
      if (previewing) {
        paintKeys.change(()=>{shapes[0].appearance=next[0]},asset)
        gradient.close()
        bitmap.select(shapes[0],ids[0])
        return
      }
      const original = save()
      if (!doc.assets.includes(asset)) doc.assets = [...doc.assets,asset]
      shapes.forEach((shape,i) => { shape.appearance = next[i] })
      commit(original)
      gradient.close()
      choose("move")
      if (shapes.length === 1) bitmap.select(shapes[0],ids[0])
      refresh()
    } catch {
      cache.retain(doc.assets)
      notify("Could not read the texture. Try PNG, JPEG, WebP or GIF.", "error")
    }
  }
  const frames = frameControls(camera,update=>{
    if (pointer!==undefined) return
    const previous=save()
    update()
    commit(previous)
    refresh()
  },refresh)
  const panel = document.getElementById?.("appearance")
  const inspector = panel && appearanceControls(panel, update => {
    if (previewing) return paintKeys.change(update)
    if (pointer !== undefined) return
    const original = save()
    update()
    commit(original)
    refresh()
  },refresh,gradient,() => { if (!previewing) choose("move") },bitmap,setTexture,() => doc.assets)

  const typography = fonts && textLayout(kit, fonts)
  let restoreFrame: (() => void) | undefined
  let editing: { item: TextObject, before: Snapshot } | undefined
  let animatedText:TextObject | undefined
  const controls = fonts && textControls(camera, (item, change) => {
    if (previewing) {
      const current = autoKey.selection()
      if (current?.id!==item.id || item!==animatedText) return
      const before = {...item}
      change()
      typography!.reflow(item)
      const changes = textChanges(before,item)
      if (changes.length) {
        animation.replace(item.id,recordChanges(animation.tracks(item.id),current.time,changes))
        current.select(item.id,changes[0].path)
      }
      refresh()
      return
    }
    const original = editing ? undefined : save()
    const layout = typography!.layout(item)
    const stretch = new Point(item.width / layout.width, item.height / layout.height)
    change()
    typography!.reflow(item, undefined, stretch)
    if (original) commit(original)
    else publish()
    refresh()
  }, endText, refresh)

  function beginText(item: TextObject, original: Snapshot, index?: number) {
    select()
    blocks.add(item)
    choose("move")
    editing = { item, before: original }
    controls!.start(item,index)
    canvas.style.cursor = "text"
  }

  function endText() {
    if (!editing) return
    const { item, before } = editing
    editing = undefined
    controls!.stop()
    if (!item.text.length) {
      doc.objects = doc.objects.filter(obj => obj !== item)
      blocks.delete(item)
    }
    commit(before)
    canvas.focus({ preventScroll: true })
    updateCursor()
  }

  function convertText() {
    if (pointer !== undefined || !fonts || !typography) return
    const replacements = new Map<TextObject,VectorObject[]>()
    try {
      for (const item of blocks) {
        if (item.type !== "text" || !item.text.trim()) continue
        const glyphs = outlineText(item,typography.layout(item),fonts)
        for (const glyph of glyphs) glyph.parentId=item.parentId
        if (glyphs.length) replacements.set(item,glyphs)
      }
    } catch (error) {
      console.error(error)
      notify("Could not convert text to outlines. The original text is unchanged.", "error")
      return
    }
    if (!replacements.size) return
    endText()
    const previous = save()
    doc.objects = doc.objects.flatMap<Block | VectorObject>(item =>
      item.type === "text" ? replacements.get(item) ?? [item] : [item])
    // No selection frame should intercept the first anchor drag.
    select()
    choose("move")
    commit(previous)
  }

  function simplifySelection() {
    const included = subtree(doc.objects,blocks)
    const parents = new Set([...included].map(item=>item.id))
    for (const item of included) {
      if (!item.parentId || !parents.has(item.parentId)) continue
      if (item.type==="vector") {
        for (const n of shapeKnots(item)) selected.delete(n)
        if (active===item) active=undefined
      } else blocks.delete(item)
    }
  }

  function createFrame(start:Point) {
    select()
    const frame = makeFrame(doc.objects,start.add(new Point(50,50)),100,100)
    doc.objects.push(frame)
    blocks.add(frame)
    drag = (p,event)=>{
      if (start.distance(p)*camera.zoom<=4) return
      const rect = bounds(box(start,magnet(p,event),false,event.shiftKey,event.altKey).nodes.map(n=>n.p))
      frame.center=rect.center
      frame.width=Math.max(1,rect.width)
      frame.height=Math.max(1,rect.height)
    }
    finish=()=>{
      adopt(doc.objects,frame)
      choose("move")
    }
  }

  function wrapFrame() {
    simplifySelection()
    const roots:Item[] = [...blocks,...pickedShapes()]
    if (!roots.length) return
    const rect=bounds(roots.flatMap(extent))
    const frame=makeFrame(doc.objects,rect.center,Math.max(1,rect.width),Math.max(1,rect.height))
    if (roots.every(item=>item.parentId===roots[0].parentId)) frame.parentId=roots[0].parentId
    const top=Math.max(...roots.map(item=>doc.objects.indexOf(item)))
    doc.objects.splice(top,0,frame)
    for (const item of roots) item.parentId=frame.id
    select()
    blocks.add(frame)
    choose("move")
  }

  function unframe() {
    simplifySelection()
    const removed = new Map([...blocks].filter((item):item is FrameObject=>item.type==="frame").map(f=>[f.id,f]))
    if (!removed.size) return
    select()
    doc.objects=doc.objects.filter(item=>!removed.has(item.id))
    for (const item of doc.objects) {
      const parent = item.parentId && removed.get(item.parentId)
      if (!parent) continue
      item.parentId=parent.parentId
      if (item.type==="vector") {
        active ??= item
        shapeKnots(item).forEach(n=>selected.add(n))
      } else blocks.add(item)
    }
  }

  function createText(start: Point) {
    select()
    const item = textBlock(start)
    item.parentId=frameAt(doc.objects,start)?.id
    doc.objects.push(item)
    blocks.add(item)
    typography!.reflow(item,start)
    drag = p => {
      const width = Math.abs(p.x-start.x), height = Math.abs(p.y-start.y)
      const horizontal = width * camera.zoom > 4
      const vertical = height * camera.zoom > 4
      item.column = horizontal ? width : vertical ? item.size : undefined
      item.fixedHeight = vertical ? height : undefined
      typography!.reflow(item, new Point(horizontal ? Math.min(start.x,p.x) : start.x,
        vertical ? Math.min(start.y,p.y) : start.y))
    }
    finish = () => beginText(item, before)
  }

  function select(shape?: VectorObject) {
    blocks.clear()
    active = shape
    hovered = undefined
    selected.clear()
    refresh()
  }
  function choose(next: Tool) {
    if (next !== "move") { gradient.close(); bitmap.close() }
    preview = undefined
    tool = next
    guides = {}
    buttons.forEach(b => { b.pressed = b.element.dataset.tool === tool })
    updateCursor()
    refresh()
  }
  function updateCursor() {
    sizeLabel.hidden = tool !== "brush"
    sizeLabel.value = String(diameter)
    canvas.style.cursor = hand || tool === "hand" ? primary ? shift ? "zoom-out" : "zoom-in" : "grab" : tool === "move" ? "default" : tool === "text" ? "text" : "crosshair"
    refresh()
  }
  choose("move")

  function pointKeys() {
    const index = new Map<Anchor,string>()
    for (const item of vectors()) for (const [i,n] of shapeKnots(item).entries()) {
      index.set(n,JSON.stringify([item.id,owner(n).id ?? i,n instanceof Handle ? n.side : "point"]))
    }
    return index
  }
  function save():Snapshot {
    const index = selected.size ? pointKeys() : new Map<Anchor,string>()
    return { session, version, content: snapshotContent(doc), assets: doc.assets, blocks: [...blocks].map(item => item.id), active: active?.id,
      selected: [...selected].map(n => index.get(n)).filter(i => i !== undefined) }
  }
  function commit(snapshot: Snapshot) {
    doc.objects=orderFrames(doc.objects)
    for (const item of doc.objects) {
      identifyParts(item)
      pruneTracks(item)
    }
    pruneImages(doc)
    cache.retain(doc.assets)
    const content = snapshotContent(doc)
    if (snapshot.content === content && snapshot.assets === doc.assets && session === snapshot.session) {
      if (version!==snapshot.version) publish(content,snapshot.version)
      return
    }
    revision++
    if (session===snapshot.session) snapshot.expected = {content,assets:doc.assets}
    undo.push(snapshot)
    redo.length = 0
    trimHistory(undo,redo)
    publish(content)
  }
  function restore(state: Snapshot) {
    const next = parseDocument(state.content,state.assets)
    try {
      for (const asset of next.assets) cache.get(asset)
    } catch (error) {
      cache.retain(doc.assets)
      throw error
    }
    revision++
    session = state.session
    doc = next
    cache.retain(doc.assets)
    select(vectors().find(s => s.id === state.active))
    for (const item of doc.objects) if (item.type !== "vector" && state.blocks.includes(item.id)) blocks.add(item)
    if (state.selected.length) {
      const keys = new Set(state.selected)
      for (const [n,key] of pointKeys()) if (keys.has(key)) selected.add(n)
    }
    preview = marquee = undefined
    guides = {}
    publish(state.content,state.version)
  }
  function cancel() {
    if (pointer === undefined) return
    autoPan.stop()
    pointer = drag = finish = undefined
    guides = {}
    if (restoreFrame) { restoreFrame(); restoreFrame = undefined; refresh() }
    else if (!editing) restore(before)
  }
  function pickedShapesFromPoints() {
    return vectors().filter(s => shapeKnots(s).some(n => selected.has(n)))
  }
  function pickedShapes() {
    return selected.size ? pickedShapesFromPoints() : active ? [active] : []
  }
  function parts() {
    return selected.size ? selectedParts(vectors(), selected) : pickedShapes()
  }
  function duplicate() {
    const originals = new Map(parts().map(s => [s.id, s]))
    const included = subtree(doc.objects,blocks)
    const copies:Item[] = []
    const ids = new Map<string,string>()
    const descendants = new Set<Item>()
    for (const item of doc.objects) {
      const parent = item.parentId && ids.get(item.parentId)
      const part = item.type==="vector" ? (included.has(item) ? item : originals.get(item.id)) : undefined
      if (!part && !included.has(item)) continue
      const copy = item.type==="vector" ? duplicateVector(part!) : {...item,id:newId()}
      if (parent) { copy.parentId=parent; descendants.add(copy) }
      ids.set(item.id,copy.id)
      copies.push(copy)
    }
    if (!copies.length) return
    doc.objects.push(...copies)
    select()
    for (const copy of copies) {
      if (descendants.has(copy)) continue
      if (copy.type !== "vector") blocks.add(copy)
      else {
        active = copy
        shapeKnots(copy).forEach(n => selected.add(n))
      }
    }
  }
  async function insertImages(files: File[], center: Point) {
    const current = doc
    try {
      const encoded = await Promise.all(files.map(encodeImage))
      if (previewing || current !== doc || pointer !== undefined || editing) return
      const assets = [...doc.assets]
      const z = camera.zoom
      const added = encoded.map((data, i) => {
        let asset = assets.find(a => a.data === data)
        if (!asset) { asset = { id: newId(), data }; assets.push(asset) }
        const offset = i * 24 / z
        return placement(asset, cache.get(asset), center.add(new Point(offset,offset)),
          canvas.clientWidth * 0.8 / z, canvas.clientHeight * 0.8 / z)
      })
      const snapshot = save()
      doc.assets = assets
      for (const item of added) item.parentId=frameAt(doc.objects,item.center)?.id
      doc.objects.push(...added)
      select()
      blocks.add(added.at(-1)!)
      choose("move")
      commit(snapshot)
    } catch {
      cache.retain(doc.assets)
      notify("Could not read the image. Try PNG, JPEG, WebP or GIF.", "error")
    }
  }
  canvas.addEventListener("dragover", e => {
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"
  })
  canvas.addEventListener("drop", e => {
    e.preventDefault()
    if (previewing || pointer !== undefined || !e.dataTransfer) return
    endText()
    const files = imageFiles(e.dataTransfer)
    if (files.length) void insertImages(files, camera.toWorld(e.clientX, e.clientY))
  })
  window.addEventListener("paste", e => {
    if (previewing || comments.enabled) return
    if (editing || pointer !== undefined || !e.clipboardData || (e.target instanceof HTMLElement && e.target.matches("input,textarea,select"))) return
    const native=e.clipboardData.getData("application/x-magenta-frames")
    if (native?.startsWith('{"format":"magenta"') && native.length<=48_000_000) {
      e.preventDefault()
      const center=camera.toWorld(canvas.clientWidth/2,canvas.clientHeight/2)
      try {
        const {items,roots,assets}=unpackFrames(native,doc,center)
        for (const asset of assets.slice(doc.assets.length)) cache.get(asset)
        const previous=save()
        doc.assets=assets
        doc.objects.push(...items)
        select()
        for (const item of roots) {
          if (item.type==="vector") {
            active ??= item
            shapeKnots(item).forEach(n=>selected.add(n))
          } else blocks.add(item)
        }
        choose("move")
        commit(previous)
      } catch {
        cache.retain(doc.assets)
        notify("Cannot paste this frame.","error")
      }
      return
    }
    const files = imageFiles(e.clipboardData)
    if (files.length && !e.clipboardData.getData("image/svg+xml")) {
      e.preventDefault()
      void insertImages(files, camera.toWorld(canvas.clientWidth / 2, canvas.clientHeight / 2))
      return
    }
    const text = (e.clipboardData.getData("image/svg+xml") || e.clipboardData.getData("text/plain")).trim()
    if (!text || text.length > (text.includes("data-magenta-asset") ? 48_000_000 : 2_000_000)) return
    const center = camera.toWorld(canvas.clientWidth / 2, canvas.clientHeight / 2)
    let added: VectorObject[]
    const assets = [...doc.assets]
    try {
      added = parsePaste(kit,text,center,assets).map(vector)
      if (!added.length) return
      for (const asset of assets.slice(doc.assets.length)) cache.get(asset)
    } catch { cache.retain(doc.assets); return }
    e.preventDefault()
    const snapshot = save()
    if (assets.length > doc.assets.length) doc.assets = assets
    reparent(doc.objects,added)
    doc.objects = doc.objects.concat(added)
    commit(snapshot)
    select(added.at(-1))
    added.flatMap(shapeKnots).forEach(n => selected.add(n))
    choose("move")
  })
  async function copyImage() {
    if (pointer!==undefined || editing) return
    const shapes = new Set(pickedShapes())
    const included = subtree(doc.objects,[...shapes,...blocks])
    const items = doc.objects.filter(item=>included.has(item))
    if (!items.length) { notify("Select objects to copy as PNG."); return }
    if (!navigator.clipboard?.write || typeof ClipboardItem==="undefined") {
      notify("Copy as PNG requires clipboard access over HTTPS or localhost.", "error")
      return
    }
    try {
      const assets = new Map(doc.assets.map(asset=>[asset.id,asset]))
      const children = childrenOf(items)
      const ids = new Set(items.map(item=>item.id))
      function paintItem(ctx:Canvas,item:Item) {
        drawItem(ctx,item,assets,false,()=>children.get(item.id)?.forEach(child=>paintItem(ctx,child)))
      }
      const png = selectionPNG(kit,items,(ctx,item)=>{
        if (!item.parentId || !ids.has(item.parentId)) paintItem(ctx,item)
      },typography)
      if (!png) { notify("Nothing visible to copy."); return }
      await navigator.clipboard.write([new ClipboardItem({"image/png":png})])
      notify("Copied as PNG")
    } catch (error) {
      notify(error instanceof DOMException && error.name==="NotAllowedError" ?
        "Allow clipboard access to copy as PNG." : "Could not copy the selection as PNG.", "error")
    }
  }

  function copy(e: ClipboardEvent) {
    if (previewing || comments.enabled) return
    if (!e.clipboardData || pointer !== undefined || editing) return
    if (e.target instanceof HTMLElement && e.target.closest("dialog, input, textarea, select")) return
    if ([...blocks].some(item=>item.type==="frame")) {
      const selection=frameSelection(doc,[...blocks,...pickedShapes()])
      const content=serializeDocument(selection)
      e.preventDefault()
      e.clipboardData.setData("text/plain",fonts ? svgMarkup(selection,kit,fonts) : content)
      e.clipboardData.setData("application/x-magenta-frames",content)
      if (e.type==="cut") {
        const previous=save()
        const removed=new Set(selection.objects.map(item=>item.id))
        doc.objects=doc.objects.filter(item=>!removed.has(item.id))
        select()
        commit(previous)
      }
      return
    }
    if (!active) return
    e.preventDefault()
    const textures = new TextureExport(doc.assets,cache.get)
    const markup = parts().flatMap(s => {
      // Skia coalesces consecutive move commands. Keep isolated anchors
      // separate while preserving the fill rule for compound contours.
      const paths = s.paths.filter(path => path.nodes.length > 1)
      const groups = s.paths.filter(path => path.nodes.length === 1).map(path => [path])
      if (paths.length) groups.unshift(paths)
      return groups.map(paths => svgLayers(kit,s,pathData({ paths }),textures,true))
    })
    e.clipboardData.setData("text/plain", `<svg xmlns="http://www.w3.org/2000/svg">${textures.defs()}${markup.join("")}</svg>`)
    if (e.type === "cut") {
      const snapshot = save()
      edit(active, { action: "delete" })
      commit(snapshot)
    }
  }
  window.addEventListener("copy", copy)
  window.addEventListener("cut", copy)

  function endpoint() {
    if (tool !== "pen" || !active || selected.size !== 1) return
    const [node] = selected
    const path = active.paths.find(p => !p.closed && (p.nodes[0] === node || p.nodes.at(-1) === node))
    if (path) return { node, path, prepend: path.nodes.length > 1 && path.nodes[0] === node }
  }

  function reverseSelected(path: Shape["paths"][number]) {
    const handles = knots(path).filter((n): n is Handle => n instanceof Handle && selected.has(n))
    reverse(path,vectors().find(s=>s.paths.includes(path)))
    handles.forEach(n => selected.delete(n))
    handles.forEach(n => selected.add(handle(n.owner, n.side === "left" ? "right" : "left")))
  }

  function edit(shape: Shape, cmd: NonNullable<ReturnType<typeof binding>>) {
    const all = vectors().flatMap(shapeKnots)
    const targets = selected.size ? [...selected] : shapeKnots(shape)
    const paths = vectors().flatMap(s => s.paths).filter(path => knots(path).some(n => selected.size ? selected.has(n) : shape.paths.includes(path)))
    const owners = pickedShapes()
    const end = endpoint()
    switch (cmd.action) {
      case "cycle": {
        blocks.clear()
        const index = all.indexOf([...selected][0])
        selected.clear()
        selected.add(all[(index < 0 ? (cmd.step > 0 ? 0 : all.length - 1) : index + cmd.step + all.length) % all.length])
        active = pickedShapes()[0]
        break
      }
      case "nudge":
        translation(targets, vectors())(new Point(cmd.x, cmd.y))
        break
      case "transform":
        transformSelection(targets, cmd.code, cmd.backwards)
        if (cmd.code === "KeyR") break
        for (const path of paths) {
          if (path.closed && !owners.some(s => s.width && s.paths.includes(path)) && path.nodes.every(n => targets.includes(n))) reverseSelected(path)
        }
        break
      case "reverse": paths.forEach(reverseSelected); break
      case "stroke":
        for (const owner of owners) {
          if (owner.appearance) {
            const stack = owner.appearance
            const lastWidth = owner.lastWidth ?? 10
            owner.appearance = new Appearance(stack.items.map(layer => {
              if (!(layer instanceof Stroke || layer instanceof Fill)) return layer
              if (layer instanceof Stroke) {
                owner.lastWidth = layer.width
                return new Fill({ id: layer.id, paint: layer.paint, visible: layer.visible, blendMode: layer.blendMode, opacity: layer.opacity })
              }
              return stroke(layer.id,layer.paint,lastWidth)
                .with({ visible: layer.visible, blendMode: layer.blendMode, opacity: layer.opacity })
            }))
            continue
          }
          if (owner.width) {
            owner.lastWidth = owner.width
            owner.width = undefined
            owner.fill = owner.paths.some(path => path.closed)
          } else {
            owner.fill = false
            owner.width = owner.lastWidth ?? 10
          }
        }
        break
      case "size":
        for (const owner of owners) {
          if (owner.appearance) {
            const top = layers(owner.appearance).slice().reverse().find(item => item instanceof Stroke && item.visible)
            if (top instanceof Stroke) owner.appearance = owner.appearance.update(top.id,{width: Math.max(1,top.width+cmd.delta)})
          } else if (!owner.fill) owner.width = Math.max(1, (owner.width ?? 2) + cmd.delta)
        }
        break
      case "join":
      case "merge":
        if (connect(vectors(), selected, cmd.action === "merge", camera.zoom)) {
          doc.objects = doc.objects.filter(s => s.type !== "vector" || s.paths.length)
          active = pickedShapesFromPoints()[0]
        } else if (cmd.action === "join" && tool === "move") {
          for (const path of paths) if (path.nodes.length > 1) path.closed = !path.closed
        }
        for (const s of owners) if (!s.width) s.fill = s.paths.some(p => p.closed)
        break
      case "break":
        if (owners.length === 1 && breakEdge(owners[0], selected)) owners[0].fill = owners[0].paths.some(p => p.closed)
        break
      case "delete":
        for (const path of paths) removePoints(path, new Set(targets))
        for (const s of vectors()) s.paths = s.paths.filter(path => path.nodes.length)
        doc.objects = doc.objects.filter(s => s.type !== "vector" || s.paths.length)
        selected.clear()
        if (end?.path.nodes.length) selected.add(end.prepend ? end.path.nodes[0] : end.path.nodes.at(-1)!)
        if (!shape.paths.length || !selected.size) select()
        break
    }
  }

  function transformSelection(points: Anchor[], code: string, backwards: boolean) {
    const follow=followFrames(doc.objects,blocks)
    const group = groupBlocks(blocks)
    transformNodes([...points, ...group.points], code, backwards)
    group.apply()
    follow()
  }

  function deleteBlocks() {
    const removed = subtree(doc.objects,blocks)
    doc.objects = doc.objects.filter(s=>!removed.has(s))
    blocks.clear()
  }

  function singleBlock() {
    if (blocks.size !== 1 || selected.size) return
    const [item] = blocks
    return item.shear ? undefined : item
  }

  function pickBlock(p: Point, inspect=false) {
    const z = camera.zoom
    const image = !inspect && singleBlock()
    if (image) {
      const grip = blockHit(image, p, z, true)
      if (grip && grip.type !== "body") return { item: image, grip }
    }
    const visible = visibleAt(nearby(p),p)
    const hasFrames = visible.some(item=>item.type==="frame")
    for (let i=visible.length-1;i>=0;i--) {
      const item=visible[i]
      if (item.type==="frame") {
        const delta=p.subtract(blockCorners(item)[0].p).multiply(z)
        if (delta.y>=-22 && delta.y<0 && delta.x>=0 && delta.x<=(frames?.labelWidth(item) ?? 60))
          return {item,grip:{type:"body",axis:"center"} as const}
      }
      if (item.type !== "vector") {
        const grip = blockHit(item, p, z, false)
        if (grip) return { item, grip }
      } else {
        if (markerAt(shapeKnots(item), p, 4/z) || item.paths.some(path => segmentAt(path,p,4/z))) return inspect ? {vector:item} : undefined
        if ((inspect || hasFrames) && kit.Path && layers(appearance(item)).some(l=>l.kind==="fill" && l.visible)) {
          if (paths.get(item,version)?.contains(p.x,p.y)) return {vector:item}
        }
      }
    }
  }

  let altHeld=false
  let cursorPosition:Point|undefined
  function drawInspection(ctx:Canvas,animated=false) {
    if (!altHeld || !cursorPosition || pointer!==undefined || hand || editing || comments.enabled ||
        (!animated && tool!=="move") || gradient.active || bitmap.active) return
    const p=camera.toWorld(cursorPosition.x,cursorPosition.y)
    function inspectSelection() {
      const owners=[...blocks,...pickedShapes()]
      if (!owners.length) return
      const points=selected.size ? [...selected].map(n=>n.p) : active ? extent(active) : []
      for (const item of blocks) points.push(...extent(item))
      const hit=pickBlock(p,true)
      return inspectDistances(doc.objects,owners,points,hit?.vector ?? hit?.item)
    }
    const result=animated ? autoKey.inspect(p) : inspectSelection()
    if (!result) return
    const {outline,measures}=result
    paint.setStyle(kit.PaintStyle.Stroke)
    paint.setColor(pink)
    paint.setStrokeWidth(1/camera.zoom)
    outline.forEach((a,i)=>{
      const b=outline[(i+1)%outline.length]
      ctx.drawLine(a.x,a.y,b.x,b.y,paint)
    })
    drawMeasures(kit,ctx,paint,fonts,measures,camera.zoom)
  }

  function hover(p: Point, keys: Modifiers) {
    const hit = doc.objects.length && !frameHit(targets(), p, camera.zoom) && pickBlock(p)
    if (hit) {
      if (hit.vector) { canvas.style.cursor="move"; return }
      const { grip, item } = hit
      if (hovered) { hovered = undefined; refresh() }
      if (grip.type === "body") canvas.style.cursor = "move"
      else if (grip.type === "rotate") canvas.style.cursor = "crosshair"
      else {
        const angle = grip.pivot.angle() + item.rotation
        canvas.style.cursor = ["ew-resize","nwse-resize","ns-resize","nesw-resize"][(Math.round(angle * 4 / Math.PI) % 4 + 4) % 4]
      }
      return
    }
    const control = keys.shiftKey ? null : frameHit(targets(), p, camera.zoom)
    const marker = control ? undefined : markerAt(nearby(p).filter(s=>s.type==="vector").flatMap(shapeKnots), p, 4 / camera.zoom)
    if (marker !== hovered) { hovered = marker; refresh() }
    if (!control) canvas.style.cursor = marker ? "pointer" : "default"
    else if (control.type === "body") canvas.style.cursor = "move"
    else if (control.type === "rotate") canvas.style.cursor = "crosshair"
    else if (control.type === "side") canvas.style.cursor = Boolean(control.pivot.x) !== (keys.ctrlKey || keys.metaKey) ? "ew-resize" : "ns-resize"
    else if (keys.ctrlKey || keys.metaKey) canvas.style.cursor = "move"
    else canvas.style.cursor = control.axis === "nw" || control.axis === "se" ? "nwse-resize" : "nesw-resize"
  }

  function modifiers(e: KeyboardEvent) {
    live = e
    shift = e.shiftKey
    primary = e.ctrlKey || e.metaKey
    if (pointer !== undefined && last && tool !== "brush") drag?.(last, e)
    updateCursor()
    if (last && !hand && tool === "move" && pointer === undefined) hover(last, e)
    refresh()
  }
  window.addEventListener("keydown", e => {
    if (e.isComposing || e.defaultPrevented) return
    if (e.target instanceof HTMLElement) {
      if (e.target.closest("dialog, [role=menu], #notifications, #appearance input, #appearance select")) return
      if (e.target.closest("button") && ["Enter","Space"].includes(e.code)) return
    }
    if (comments.enabled && e.code!=="Space") return
    if (e.key==="Alt" && !altHeld) { altHeld=true; refresh() }
    const cmd = binding(e, tool)
    if (previewing && cmd?.action !== "history") return
    if (cmd?.action === "outline" && [...blocks].some(item => item.type === "text")) {
      e.preventDefault()
      if (!e.repeat) convertText()
      return
    }
    if (editing || (e.target instanceof HTMLElement &&
        (e.target.isContentEditable || e.target.matches("input,textarea,select")))) return
    if (cmd?.action==="copyImage") {
      if (pointer===undefined && (active || selected.size || blocks.size)) {
        e.preventDefault()
        if (!e.repeat) void copyImage()
      }
      return
    }
    if (pointer === undefined && !hand && (bitmap.active || e.code === "KeyI")) {
      const shapes = pickedShapes()
      const current = bitmap.target(shapes)
      if (e.code === "KeyI" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && shapes.length === 1) {
        const layer = layers(appearance(shapes[0])).slice().reverse().find(item => item.visible && isTexture(item.paint))
        if (layer) {
          e.preventDefault()
          if (e.repeat) return
          if (current) bitmap.close()
          else { gradient.close(); choose("move"); bitmap.select(shapes[0],layer.id) }
          return
        }
      }
      if (current && (cmd?.action === "cancel" || cmd?.action === "enter")) {
        e.preventDefault()
        bitmap.close()
        return
      }
      if (current && (cmd?.action === "nudge" || cmd?.action === "delete")) {
        e.preventDefault()
        const original = save()
        if (cmd.action === "nudge") current.set(Matrix.translation(cmd.x,cmd.y))
        else {
          const shape = shapes[0]
          shape.appearance = appearance(shape).remove(current.layer.id)
          bitmap.close()
        }
        commit(original)
        refresh()
        return
      }
    }
    if (pointer === undefined && !hand && (gradient.active || e.code === "KeyG")) {
      const shapes = pickedShapes()
      const current = gradient.target(shapes)
      if (e.code === "KeyG" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && shapes.length === 1) {
        e.preventDefault()
        if (e.repeat) return
        if (current) { gradient.close(); return }
        const shape = shapes[0], stack = appearance(shape)
        const visible = layers(stack).slice().reverse().filter(layer => layer.visible)
        const layer = visible.find(item => isRamp(item.paint)) ?? visible.find(item => item.kind === "fill") ?? visible[0]
        if (!layer) return
        const ramp = isRamp(layer.paint) ? layer.paint : switchPaint(layer.paint,"linear",undefined,shape)
        if (!isRamp(ramp)) return
        const snapshot = save()
        shape.appearance = stack.update(layer.id,{paint:ramp})
        commit(snapshot)
        choose("move")
        bitmap.close()
        gradient.select(shape,layer.id,ramp.stops[0].id)
        return
      }
      if (current && (cmd?.action === "delete" || cmd?.action === "cancel" || cmd?.action === "enter")) {
        e.preventDefault()
        if (cmd.action === "delete") {
          const snapshot = save()
          gradient.remove(current)
          commit(snapshot)
        } else gradient.close()
        return
      }
    }
    if (["Shift", "Alt", "Control", "Meta"].includes(e.key)) modifiers(e)
    if (!cmd || cmd.action === "outline" || (cmd.action === "cycle" && !vectors().length)) return
    if (cmd.action === "cycle" && !active) select(vectors()[0])
    e.preventDefault()
    if (e.repeat && !["nudge", "cycle", "size"].includes(cmd.action)) return
    if (cmd.action === "hold") { hand = true; modifiers(e); return }
    if (cmd.action === "cancel") {
      if (pointer !== undefined) cancel()
      else if (tool === "pen" || tool === "move") select()
      else choose("move")
      preview = undefined
      guides = {}
      refresh()
      return
    }
    if (cmd.action === "tool") {
      if (!e.repeat) { cancel(); choose(cmd.tool) }
      return
    }
    if (cmd.action === "size" && tool === "brush") {
      diameter = Math.min(1000, Math.max(2, diameter + cmd.delta))
      if (pointer !== undefined && active) active.width = diameter
      updateCursor()
      refresh()
      return
    }
    if (pointer !== undefined) return
    if (cmd.action==="wrapFrame" || cmd.action==="unframe") {
      const snapshot=save()
      if (cmd.action==="wrapFrame") wrapFrame()
      else unframe()
      commit(snapshot)
    } else if (cmd.action === "history") {
      const snapshot = (cmd.redo ? redo : undo).pop()
      if (snapshot) {
        const current = save()
        let target = snapshot
        if (snapshot.session===session && snapshot.expected) {
          const expected = snapshot.expected
          if (current.content!==expected.content || current.assets!==expected.assets) {
            try {
              target = {...snapshot,...mergeDrawing(expected,current,snapshot,true),version:{}}
            } catch {
              notify("Cannot undo this edit without affecting a teammate’s changes.")
              return
            }
          }
          current.expected = {content:target.content,assets:target.assets}
        }
        ;(cmd.redo ? undo : redo).push(current)
        trimHistory(undo,redo)
        restore(target)
      }
    } else if (cmd.action === "enter") {
      const block = singleBlock()
      if (block?.type === "text") beginText(block,save())
      else if (tool === "pen") { select(); preview = undefined }

    } else if (cmd.action === "all") {
      select()
      for (const obj of doc.objects) {
        if (obj.parentId) continue
        if (obj.type !== "vector") blocks.add(obj)
        else {
          active ??= obj
          shapeKnots(obj).forEach(n => selected.add(n))
        }
      }
    } else if (active || blocks.size) {
      const snapshot = save()
      if (cmd.action === "duplicate") duplicate()
      else {
        if (blocks.size) {
          if (cmd.action === "delete") deleteBlocks()
          if (cmd.action === "nudge") {
            const delta=new Point(cmd.x,cmd.y)
            for (const item of subtree(doc.objects,blocks)) {
              if (item.type!=="vector") item.center=item.center.add(delta)
              else for (const node of nodes(item)) if (!selected.has(node)) node.p=node.p.add(delta)
            }
          }
          if (cmd.action === "transform" && !active) transformSelection([], cmd.code, cmd.backwards)
        }
        if (active) edit(active, cmd)
      }
      commit(snapshot)
    }
    refresh()
  })
  window.addEventListener("keyup", e => {
    if (e.key==="Alt") { altHeld=false; refresh() }
    if (e.code === "Space") hand = false
    if (["Shift", "Alt", "Control", "Meta", " "].includes(e.key)) modifiers(e)
  })
  window.addEventListener("blur", () => {
    cancel()
    altHeld=false
    cursorPosition=undefined
    refresh()
    hand = primary = shift = false
    updateCursor()
  })
  function targets() {
    return singleBlock() ? [] : [...selected, ...[...blocks].flatMap(blockCorners)]
  }
  function resizeTargets(item?: Block): ResizeSnap {
    const view = camera.visibleRect(canvas.clientWidth,canvas.clientHeight)
    const {resolver,gaps} = movementSnap(doc.objects,item ? [item] : blocks,selected,view,undefined,undefined,index().query(view))
    const axes = item && Matrix.translation(item.center.x,item.center.y).rotate(item.rotation)
    return {resolver,gaps,axes,zoom:camera.zoom,show:next=>{ guides=next }}
  }
  function magnet(p: Point, keys: Modifiers) {
    guides = {}
    if (keys.ctrlKey || keys.metaKey) return p
    const result = resolver.snapPoint(p, 6 / camera.zoom)
    guides = { x: result.x?.target.x, y: result.y?.target.y, line: result.line }
    return result.point
  }
  function resizeText(item: TextObject, start: Point, axis: string) {
    const initial = { ...item, fixedHeight: item.fixedHeight, column: item.column }
    const { center, rotation, width, height, size, runs, column, fixedHeight } = initial
    const sx = axis.includes("w") ? -1 : axis.includes("e") ? 1 : 0
    const sy = axis.includes("n") ? -1 : axis.includes("s") ? 1 : 0
    if (editing) restoreFrame = () => Object.assign(item,initial)
    const snap = resizeTargets(item)
    const scaleType = sx && sy && !fixedHeight ? blockDrag(item,start,camera.zoom,snap) : undefined
    drag = (p, keys) => {
      Object.assign(item,initial)
      guides = {}
      if (p.distance(start)*camera.zoom < 2) return
      if (scaleType) {
        scaleType(p,{ ...keys,shiftKey:true })
        const factor = item.width/width
        scaleText(item,size,runs,factor)
        item.column = column ? column*factor : undefined
        typography!.reflow(item,blockCorners(item)[0].p)
        return
      }
      const delta = textResizeDelta(width,height,sx,sy,p.subtract(start).rotate(-rotation),keys,snap)
      const w = Math.max(1,width+sx*delta.x)
      const h = Math.max(1,height+sy*delta.y)
      item.column = w
      item.fixedHeight = sy || fixedHeight ? h : undefined
      const next = typography!.layout(item)
      item.width = next.width
      item.height = next.height
      const offset = new Point(sx*(item.width-width)/2, (sy || 1)*(item.height-height)/2)
      item.center = keys.altKey ? center : center.add(offset.rotate(rotation))
    }
  }

  function move(start: Point, e: PointerEvent) {
    const z = camera.zoom
    const previous = [...selected]
    const previousBlocks = [...blocks]
    const ordered = visibleAt(nearby(start),start).filter((i):i is VectorObject=>i.type==="vector").reverse()
    const groupFrame = groupBlocks(blocks)
    const points = singleBlock() ? [] : [...previous, ...groupFrame.points]
    const grip = frameHit(points, start, z)
    const control = e.shiftKey && (!blocks.size || grip?.type === "body" ||
      markerAt(previous, start, 4 / z)) ? null : grip
    if (!e.shiftKey && selected.size && !blocks.size) {
      drag = roundDrag(corners(vectors(), selected, z), start, selected, z)
      if (drag) return
    }
    if (control && control.type !== "body") {
      const skew = e.ctrlKey || e.metaKey
      const transform = frameDrag(points,start,z,skew,skew || control.type==="rotate" ? undefined : resizeTargets())!
      const follow=followFrames(doc.objects,blocks)
      drag = (p, keys) => { transform(p, keys); groupFrame.apply(); follow() }
      return
    }
    if (control && blocks.size) {
      beginMove(start, e)
      return
    }
    const hit = doc.objects.length && !control && pickBlock(start)
    if (hit) {
      if (hit.vector) {
        const shape=hit.vector
        const knots=shapeKnots(shape)
        const included=knots.every(n=>selected.has(n))
        if (!included && !e.shiftKey) select(shape)
        knots.forEach(n=>selected.add(n))
        active=shape
        simplifySelection()
        beginMove(start,e,()=>{
          if (included && e.shiftKey) knots.forEach(n=>selected.delete(n))
          active=pickedShapesFromPoints()[0]
        })
        return
      }
      if (hit.grip.type !== "body") {
        const item = hit.item
        if (item.type === "text" && hit.grip.type !== "rotate") resizeText(item,start,hit.grip.axis)
        else if (item.type==="frame" && hit.grip.type==="rotate") {
          const transform=blockDrag(item,start,z),follow=followFrames(doc.objects,blocks)
          drag=(p,keys)=>{transform(p,keys);follow()}
        } else drag = blockDrag(item,start,z,hit.grip.type==="rotate" ? undefined : resizeTargets(item))
        return
      }
      const included = blocks.has(hit.item)
      if (!e.shiftKey && !included || !selected.size && !blocks.size) select()
      blocks.add(hit.item)
      simplifySelection()
      beginMove(start, e, () => {
        if (e.shiftKey && included) blocks.delete(hit.item)
      })
      return
    }
    if (!e.shiftKey) blocks.clear()
    const all = ordered.slice().reverse().flatMap(shapeKnots)
    const marker = markerAt(all, start, 4 / z)
    const edge = marker ? undefined : ordered.flatMap(s => s.paths)
      .map(path => segmentAt(path, start, 4 / z)).find(Boolean)
    const group = marker ? [marker] : edge ? edgeKnots(edge.a, edge.b) : []
    const included = group.length > 0 && group.every(n => selected.has(n))
    if (edge?.curved && included && !e.shiftKey) {
      const pull = curvePull(vectors(), selected, edge)
      if (pull && pull.count > 1) {
        drag = (p, keys) => pull.apply(p.subtract(start), keys.shiftKey)
        return
      }
    }

    if (control?.type === "body" && !edge?.curved) {
      beginMove(start, e)
      return
    }
    if (!group.length) {
      if (!e.shiftKey) select()
      let started = false
      drag = (p, keys) => {
        if (!started && start.distance(p) * z <= 4) return
        started = true
        marquee = bounds([start, p])
        selected.clear()
        blocks.clear()
        if (keys.shiftKey) {
          previous.forEach(n => selected.add(n))
          previousBlocks.forEach(item => blocks.add(item))
        }
        const candidates=index().query(marquee)
        for (const item of candidates) {
          if (item.type !== "vector" && blockCorners(item).every(n => marquee!.contains(n.p))) blocks.add(item)
        }
        for (const n of visibleAt(candidates,start).filter(s=>s.type==="vector").flatMap(shapeKnots)) {
          const { x, y } = n.p
          if (x >= marquee.left && x <= marquee.right && y >= marquee.top && y <= marquee.bottom) selected.add(n)
        }
        simplifySelection()
        active = pickedShapesFromPoints()[0]
      }
      finish = () => { marquee = undefined }
      return
    }
    if (edge && !edge.curved && e.altKey) {
      const third = edge.b.p.subtract(edge.a.p).multiply(1 / 3)
      edge.a.right = third
      edge.b.left = third.multiply(-1)
      edge.a.free = edge.b.free = true
      return
    }
    if ((!included || edge?.curved) && !e.shiftKey) selected.clear()
    group.forEach(n => selected.add(n))
    active = pickedShapesFromPoints()[0]
    if (edge?.curved && !(e.shiftKey && included)) {
      const pull = curvePull(vectors(), new Set(group), edge)!
      let moved = false
      drag = (p, keys) => {
        if (!moved && p.distance(start) * z <= 4) return
        moved = true
        const delta = p.subtract(start)
        pull.apply(keys.shiftKey ? snapDirection(delta, Math.PI / 4) : delta, false)
      }
      finish = () => { if (moved) select() }
      return
    }
    beginMove(start, e, () => {
      if (e.shiftKey && included) group.forEach(n => selected.delete(n))
      else if (!e.shiftKey) {
        selected.clear()
        group.forEach(n => selected.add(n))
      }
      active = pickedShapesFromPoints()[0]
    })
  }

  function beginMove(start: Point, e: PointerEvent, click?: () => void) {
    let update: ReturnType<typeof translation> | undefined
    let movement:ReturnType<typeof movementSnap>
    let placements: { item: Block, center: Point }[] = []
    drag = (p, keys) => {
      const raw = p.subtract(start)
      if (!update) {
        if (raw.length() * camera.zoom <= 4) return
        if (e.altKey) duplicate()
        else if (!blocks.size && (e.ctrlKey || e.metaKey)) extrude(vectors(), selected)
        const view=camera.visibleRect(canvas.clientWidth,canvas.clientHeight)
        movement = movementSnap(doc.objects,blocks,selected,view,undefined,undefined,
          e.altKey || e.ctrlKey || e.metaKey ? undefined : index().query(view))
        const included=movement.included
        const moving=[...new Set([...selected,...[...included].flatMap(item=>item.type==="vector" ? shapeKnots(item) : [])])]
        placements=[...included].flatMap(item=>item.type==="vector" ? [] : [{item,center:item.center}])
        update = translation(moving, vectors())
      }
      const constrained = keys.shiftKey && !movement.handlesOnly ? snapDirection(raw, Math.PI / 4) : raw
      const result = movement.snap(constrained,keys,camera.zoom)
      guides = result.guides
      const delta = result.delta
      for (const { item, center } of placements) item.center = center.add(delta)
      update(delta, !e.altKey && keys.altKey, keys.shiftKey)
    }
    finish = () => {
      if (!update) click?.()
      else reparent(doc.objects,[...blocks,...pickedShapesFromPoints().filter(s=>nodes(s).every(n=>selected.has(n)))])
    }
  }

  function pull(node: Anchor, start: Point, side?: "left" | "right") {
    const gesture = new PenTool()
    gesture.pointerdown(start.multiply(camera.zoom), {
      kind: "edit", side: side && (side === "left" ? "incoming" : "outgoing"),
      vertex: { id: "anchor", position: node.p, incoming: node.left ?? null, outgoing: node.right ?? null,
        mode: node.free ? "free" : "aligned" }
    })
    drag = (p, event) => {
      const target = event.shiftKey ? p : magnet(p, event)
      const v = gesture.pointerdrag(p.multiply(camera.zoom), target.rounded(), { shift: event.shiftKey, alt: event.altKey })
      if (!v) return
      node.left = v.incoming ?? undefined
      node.right = v.outgoing ?? undefined
      node.free = v.mode === "free"
    }
  }

  function penDown(start: Point, constrain: boolean, keys: Modifiers) {
    const end = endpoint()
    const hit = markerAt(nearby(start).filter(s=>s.type==="vector").flatMap(shapeKnots), start, 3 / camera.zoom)
    if (hit instanceof Handle) {
      select(vectors().find(s => nodes(s).includes(hit.owner)))
      selected.add(hit)
      pull(hit.owner, start, hit.side)
      return
    }
    for (const shape of vectors().slice().reverse()) {
      for (const path of shape.paths) {
        const node = path.nodes.find(n => n === hit)
        if (!node) continue
        if (end?.path === path && end.node !== node && (node === path.nodes[0] || node === path.nodes.at(-1))) {
          path.closed = true
          shape.fill = !shape.width
        }
        select(shape)
        if (!path.closed) selected.add(node)
        pull(node, start)
        if (path.closed) finish = () => select()
        return
      }
    }
    for (const shape of vectors().slice().reverse()) {
      for (const path of shape.paths) {
        const node = insertAt(path, start, 3 / camera.zoom)
        if (!node) continue
        select(shape)
        selected.add(node)
        pull(node, start)
        if (path.closed) finish = () => select()
        return
      }
    }
    const node: Anchor = { p: (constrain && end ? new PenTool().place(start, end.node.p, true) : magnet(start, keys)).rounded() }
    if (end) {
      if (end.prepend) end.path.nodes.unshift(node)
      else end.path.nodes.push(node)
    } else {
      const shape = vector({ paths: [{ nodes: [node], closed: false }] })
      shape.parentId=frameAt(doc.objects,start)?.id
      doc.objects.push(shape)
      select(shape)
    }
    selected.clear()
    selected.add(node)
    pull(node, start)
  }

  canvas.addEventListener("dblclick", e => {
    if (previewing) return
    if (tool !== "move" || bitmap.active || gradient.target(pickedShapes())) return
    const p = camera.toWorld(e.clientX, e.clientY)
    const block = singleBlock()
    if (block?.type === "text") {
      const grip = blockHit(block,p,camera.zoom,true)
      if (grip?.type === "side" || grip?.type === "corner") {
        const previous = save()
        const { center, width, height, rotation } = block
        const vertical = grip.axis === "n" || grip.axis === "s"
        setTextSizing(block,vertical ? "height" : "width")
        typography!.reflow(block)
        const offset = new Point((block.width-width)/2 * (grip.axis.includes("w") ? -1 : 1),
          (block.height-height)/2 * (grip.axis.includes("n") ? -1 : 1))
        block.center = center.add(offset.rotate(rotation))
        if (!editing) commit(previous)
        refresh()
        return
      }
      if (!blockHit(block,p,camera.zoom,false)) return
      if (!editing) beginText(block,save())
      else {
        const word = typography!.layout(block).paragraph.getWordBoundary(typography!.indexAt(block,p))
        controls!.input.setSelectionRange(word.start,word.end)
        refresh()
      }
      return
    }
    if (!active) return
    const hit = markerAt(shapeKnots(active), p, 4 / camera.zoom)
    if (!hit) {
      const contour = active.paths.find(path => segmentAt(path, p, 4 / camera.zoom))
      if (contour) knots(contour).forEach(node => selected.add(node))
    } else {
      const snapshot = save()
      const n = owner(hit)
      const path = active.paths.find(path => path.nodes.includes(n))!
      toggleSmooth(path, n)
      commit(snapshot)
    }
    refresh()
  })

  const autoKey = autoKeyController(kit,camera,canvas,refresh,(id,time,changes)=>{
    animation.replace(id,recordChanges(animation.tracks(id),time,changes))
  },typography || undefined)
  function down(e: PointerEvent) {
    if (previewing) return paintKeys.down(e,autoKey.matrix()) || autoKey.down(e)
    if (pointer !== undefined) return true
    if (hand || tool === "hand" || e.button !== 0 || e.pointerType === "touch") return false
    if (editing) {
      const { item } = editing
      const hit = blockHit(item,world(e),camera.zoom,true)
      if (hit?.type === "side" || hit?.type === "corner") {
        e.preventDefault()
        pointer = e.pointerId
        canvas.setPointerCapture(pointer)
        press = new Point(e.clientX,e.clientY)
        last = world(e)
        live = e
        resizeText(item,last,hit.axis)
        return true
      }
      const overflow = item.fixedHeight ? Math.max(0,typography!.layout(item).paragraph.getHeight()-item.height) : 0
      const local = world(e).subtract(item.center).rotate(-item.rotation)
      if (hit?.type === "body" || (overflow && Math.abs(local.x) <= item.width/2 &&
          local.y >= item.height/2 && local.y <= item.height/2+overflow)) {
        e.preventDefault()
        const input = controls!.input
        input.focus({ preventScroll:true })
        const from = typography!.indexAt(item, world(e))
        input.setSelectionRange(from,from)
        pointer = e.pointerId
        canvas.setPointerCapture(pointer)
        press = new Point(e.clientX,e.clientY)
        last = world(e)
        live = e
        drag = p => {
          const to = typography!.indexAt(item,p)
          input.setSelectionRange(Math.min(from,to),Math.max(from,to), to < from ? "backward" : "forward")
        }
        refresh()
        return true
      }
      endText()
    }
    press = new Point(e.clientX, e.clientY)
    live = e
    // Commit focused appearance fields before starting a separate canvas gesture.
    canvas.focus({ preventScroll: true })
    pointer = e.pointerId
    canvas.setPointerCapture(pointer)
    before = save()
    const raw = last = world(e)
    preview = undefined
    if (tool!=="move" && tool!=="brush") drawingReferences()
    hovered = undefined
    const textureTarget = bitmap.active && bitmap.target(pickedShapes())
    if (textureTarget) {
      drag = bitmap.down(textureTarget,raw,camera.zoom)
      if (drag) { refresh(); return true }
      bitmap.close()
    }
    const target = gradient.active && gradient.target(pickedShapes())
    if (target) {
      drag = gradient.down(target,raw,camera.zoom)
      if (drag) { refresh(); return true }
      gradient.close()
    }
    if (tool==="frame") createFrame(raw)
    else if (tool === "text") createText(raw)
    else if (tool === "move") move(raw, e)
    else if (tool === "pen") penDown(raw, e.shiftKey, e)
    else {
      const start = tool === "brush" ? raw : magnet(raw, e)
      const shape = vector({ paths: [], fill: tool !== "brush" })
      shape.parentId=frameAt(doc.objects,start)?.id
      doc.objects.push(shape)
      select(shape)
      if (tool === "brush") {
        shape.width = diameter
        const samples = [start]
        const path = { nodes: [{ p: start }] as Anchor[], closed: false }
        shape.paths.push(path)
        drag = p => {
          if (samples.at(-1)!.distance(p) * camera.zoom < 2) return
          samples.push(p)
          path.nodes.push({ p })
        }
        finish = () => {
          if (samples.length < 2) path.nodes = [{ p: start }]
          else path.nodes = brush(samples, camera.zoom)
        }
      } else {
        const ellipse = tool === "ellipse"
        drag = (p, event) => {
          if (!shape.paths.length && raw.distance(p) * camera.zoom <= 4) return
          const path = box(start, magnet(p, event), ellipse, event.shiftKey, event.altKey)
          reverse(path)
          for (const n of knots(path)) n.p = n.p.rounded()
          shape.paths[0] = path
        }
        finish = () => {
          const points = nodes(shape)
          if (!points.length || points.every(n => n.p.x === start.x) || points.every(n => n.p.y === start.y)) {
            doc.objects.pop()
            select()
            return
          }
          choose("move")
        }
      }
    }
    refresh()
    return true
  }
  canvas.addEventListener("pointermove", e => {
    cursorPosition=new Point(e.clientX,e.clientY)
    if (altHeld || e.altKey) {
      altHeld=!!e.altKey
      refresh()
    }
    if (previewing) return
    if (pointer !== undefined || hand || tool === "hand") return
    if (editing) {
      const hit = blockHit(editing.item,world(e),camera.zoom,true)
      if (hit?.type === "side" || hit?.type === "corner") hover(world(e),e)
      else canvas.style.cursor = "text"
      return
    }
    if (tool === "move") {
      last = world(e)
      const textureTarget = bitmap.active && bitmap.target(pickedShapes())
      if (textureTarget) {
        const hit = bitmap.hit(textureTarget,last,camera.zoom)
        canvas.style.cursor = hit === "move" ? "move" : hit === "rotate" ? "crosshair" :
          typeof hit === "number" ? (hit%2 ? "nesw-resize" : "nwse-resize") : "default"
      } else if (gradient.active && gradient.target(pickedShapes())) canvas.style.cursor = "crosshair"
      else hover(last, e)
      return
    }
    live = e
    if (tool!=="brush") drawingReferences()
    preview = world(e)
    shift = e.shiftKey
    primary = e.ctrlKey || e.metaKey
    refresh()
  })

  // Capture can be lost before the button is released. Keep tracking the
  // initiating pointer even if the final events target a different element.
  window.addEventListener("pointermove", e => {
    if (pointer !== e.pointerId || !drag) return
    last = world(e)
    live = e
    drag(last, e)
    const cursor = new Point(e.clientX, e.clientY)
    if (cursor.distance(press) > 4) autoPan.update(cursor)
    else autoPan.stop()
    refresh()
  }, true)
  window.addEventListener("pointerup", e => {
    if (pointer !== e.pointerId) return
    autoPan.stop()
    const release = world(e)
    // Keep the displayed result unless the release supplies a new position.
    if (!last || !release.equals(last)) drag?.(release, e)
    finish?.()
    pointer = drag = finish = undefined
    guides = {}
    cursorPosition=new Point(e.clientX,e.clientY)
    altHeld=!!e.altKey
    restoreFrame = undefined
    if (!editing) commit(before)
    else publish()
    refresh()
  }, true)
  window.addEventListener("pointercancel", e => {
    if (pointer === e.pointerId) cancel()
  }, true)

  function drawItem(ctx:Canvas,shape:Item,assets:Map<string,ImageAsset>,interactive:boolean,children:()=>void,source:Item=shape) {
    if (shape.type==="frame") {
      drawContainer(kit,ctx,paint,shape,children,interactive ? frames?.preview(shape) : undefined)
      return
    }
    if (shape.type === "text") {
      const z = camera.zoom
      typography!.draw(ctx, interactive ? controls!.preview(shape) : shape, z, interactive && editing?.item === shape ? controls!.input : undefined)
      return
    }
    if (shape.type === "image") {
      drawImage(kit, ctx, shape, cache.get(assets.get(shape.assetId)!))
      return
    }
    if (!shape.paths.length) return
    // Transform-only samples share the source contours. Animated nodes
    // and live drags require a geometry check even on the same revision.
    const stable=pointer===undefined && source.type==="vector" && source.paths===shape.paths
    const path=paths.get(shape,stable ? version : undefined)
    if (!path) return
    const previewStack=interactive ? inspector?.preview.get(shape) : undefined
    const outlined=interactive && !hand && tool!=="hand" &&
      (shape===active || selected.size>0 && shapeKnots(shape).some(n=>selected.has(n)))
    if (!outlined && !previewStack && shape.fill && !shape.appearance) {
      if (!plainFill) {
        plainFill=new kit.Paint()
        plainFill.setAntiAlias(true)
        plainFill.setColor(ink)
      }
      ctx.drawPath(path,plainFill)
      return
    }
    const stack = previewStack ?? appearance(shape)
    const filtered = beginEffects(kit,ctx,stack)
    for (const layer of layers(stack)) {
      if (!layer.visible) continue
      const fill = isTexture(layer.paint) ? textureShader(kit,layer.paint,cache.get(assets.get(layer.paint.asset)!),
        gradientFrame(shape,layer instanceof Stroke ? layer.width : 1)) :
        isRamp(layer.paint) ? shader(kit,layer.paint,gradientFrame(shape,layer instanceof Stroke ? layer.width : 1)) : null
      paint.setColor(fill ? kit.Color(255,255,255,layer.opacity) : kit.Color(...colorOf(layer).toArray()))
      if (!fill && layer.opacity!==1) paint.setAlphaf(colorOf(layer).alpha*layer.opacity)
      if (fill) paint.setShader(fill)
      const blend = layer.blendMode
      if (blend !== "normal") {
        const key = (blend[0].toUpperCase()+blend.slice(1)) as Exclude<keyof typeof kit.BlendMode, "values">
        paint.setBlendMode(kit.BlendMode[key])
      }
      if (layer instanceof Stroke) drawStroke(kit,ctx,paint,path,shape,layer)
      else {
        paint.setStyle(kit.PaintStyle.Fill)
        ctx.drawPath(path,paint)
      }
      if (fill) { paint.setShader(null); fill.delete() }
      if (blend !== "normal") paint.setBlendMode(kit.BlendMode.SrcOver)
    }
    if (filtered) ctx.restore()
    if (outlined) {
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setStrokeWidth(1 / camera.zoom)
      paint.setColor(pink)
      ctx.drawPath(path, paint)
    }
  }

  function sharedSelection() {
    if (previewing) {
      const current = autoKey.selection()
      return current ? [[current.id]] : []
    }
    const result = Array.from(blocks,item=>[item.id]).slice(0,100)
    let remaining = 100
    for (const shape of pickedShapes()) {
      if (result.length>=100) break
      const ids = [shape.id]
      if (remaining && selected.size) {
        const points = nodes(shape)
        if (!points.every(n=>selected.has(n))) {
          for (const n of points) {
            if (n.id && selected.has(n)) { ids.push(n.id); remaining-- }
            if (!remaining) break
          }
        }
      }
      result.push(ids)
    }
    return result
  }

  const comments = commentScene(kit,camera)
  function drawGuides(ctx:Canvas,guides:Guides) {
    if (!guides.measures && !guides.line && guides.x===undefined && guides.y===undefined) return
    paint.setStyle(kit.PaintStyle.Stroke)
    paint.setStrokeWidth(1/camera.zoom)
    paint.setColor(pink)
    const view = camera.visibleRect(canvas.clientWidth, canvas.clientHeight)
    if (guides.measures) drawMeasures(kit,ctx,paint,fonts,guides.measures,camera.zoom)
    if (guides.line) {
      const { unit, origin } = guides.line
      const length = Math.hypot(view.width, view.height)
      const a = origin.subtract(unit.multiply(length)), b = origin.add(unit.multiply(length))
      ctx.drawLine(a.x, a.y, b.x, b.y, paint)
    }
    if (guides.x !== undefined) ctx.drawLine(guides.x, view.top, guides.x, view.bottom, paint)
    if (guides.y !== undefined) ctx.drawLine(view.left, guides.y, view.right, guides.y, paint)
  }

  function draw(ctx: Canvas, ratio: number, time?: number) {
    const z = camera.zoom
    ctx.save()
    ctx.scale(ratio, ratio)
    ctx.translate(camera.pan.x, camera.pan.y)
    ctx.scale(z, z)
    const shapes = time === undefined && (tool === "move" || tool === "brush" || tool === "pen") ? pickedShapes() : []
    if (time === undefined) {
      const text = singleBlock()
      frames?.show(doc.objects,!hand && tool==="move" && text?.type==="frame" ? text : undefined)
      controls?.show(!hand && tool === "move" && text?.type === "text" ? text : undefined)
      if (gradient.active && !gradient.target(shapes)) gradient.close()
      if (bitmap.active && !bitmap.target(shapes)) bitmap.close()
      inspector?.show(hand ? [] : shapes)
    }
    typography?.retain(new Set(doc.objects.filter(s => s.type === "text").map(s => s.id)))
    const assets = new Map(doc.assets.map(asset => [asset.id, asset]))
    const view=camera.visibleRect(canvas.clientWidth,canvas.clientHeight).expanded(7/z)
    const visible=time===undefined && pointer===undefined && !editing ? index().visible(view) : undefined
    const groups = childrenOf(doc.objects)
    if (time !== undefined && previewing) {
      const selection = autoKey.selection()
      const source = selection && doc.objects.find(item=>item.id===selection.id)
      paintKeys.sync(selection,source?.type==="vector" ? source : undefined,revision,inspector || undefined)
    }
    const clocks = time===undefined ? undefined : frameTimes(doc.objects,time,previewing ? timelineView : undefined,clipDraft,curveDraft)
    let shownText:TextObject | undefined
    comments.begin()
    autoKey.begin()
    function render(source:Item) {
      const children = ()=>groups.get(source.id)?.forEach(render)
      if (time===undefined || (!source.tracks?.length && !autoKey.active())) {
        comments.collect(source,ctx,ratio)
        if (!visible || visible.has(source) || source.type==="vector" && inspector?.preview.has(source))
          drawItem(ctx,source,assets,time===undefined,children)
        return
      }
      const preview = curveDraft?.id === source.id ? curveDraft : source
      const sampled = preview.tracks?.length ? sampleObject(preview,clocks!.get(source.parentId ?? "")!) : {item:source,pose:initialPose,heading:0}
      const pose = {...sampled.pose,...autoKey.changes(source.id)}
      if (!pose.visible || !pose.opacity) return
      const center = source.type==="vector" ? gradientFrame(source).world({x:.5,y:.5}) : source.center
      const baseCenter = sampled.item.type==="text" ? sampled.item.center : center
      if (sampled.item.type==="text" && source.type==="text" && source.tracks?.length && typography)
        layoutFrame(typography,source,sampled.item)
      const draft = autoKey.preview(sampled.item)
      let item = draft.type==="vector" && previewing && preview === source ? paintKeys.preview(draft,inspector || undefined) : draft
      if (item.type==="text" && controls && autoKey.selection()?.id===item.id) {
        if (animatedText?.id!==item.id) animatedText = {...item}
        else Object.assign(animatedText,item,{runs:item.runs,tracks:item.tracks,column:item.column,fixedHeight:item.fixedHeight,
          weight:item.weight,fontWidth:item.fontWidth,opticalSize:item.opticalSize,italic:item.italic,kerning:item.kerning,ligatures:item.ligatures,vertical:item.vertical,color:item.color})
        shownText = animatedText
        item = controls.preview(animatedText)
      }
      const pivot = center.add(new Point(pose.pivotX,pose.pivotY))
      ctx.save()
      autoKey.collect(item,pose,pivot,baseCenter,sampled.heading)
      ctx.translate(pivot.x+pose.x,pivot.y+pose.y)
      ctx.rotate(pose.rotation*180/Math.PI,0,0)
      ctx.concat([pose.scaleX,pose.shear,0,0,pose.scaleY,0,0,0,1])
      ctx.translate(-pivot.x,-pivot.y)
      if (pose.opacity<1) {
        const alpha = new kit.Paint()
        alpha.setAlphaf(pose.opacity)
        ctx.saveLayer(alpha)
        alpha.delete()
      }
      comments.collect(item,ctx,ratio)
      drawItem(ctx,item,assets,false,children,source)
      if (pose.opacity<1) ctx.restore()
      ctx.restore()
    }
    groups.get(undefined)?.forEach(render)
    if (time!==undefined) {
      if (previewing && controls && panel) controls.show(shownText,autoKey.matrix(),canvas.clientHeight)
      if (!shownText) animatedText=undefined
      if (!paintKeys.draw(kit,ctx,paint,autoKey.matrix())) autoKey.draw(ctx,paint)
      drawGuides(ctx,autoKey.guides())
      if (previewing) drawInspection(ctx,true)
      ctx.restore()
      return
    }
    const editingTexture = !hand && bitmap.active && bitmap.target(shapes)
    if (editingTexture) {
      bitmap.draw(editingTexture,kit,ctx,paint,z)
      ctx.restore()
      return
    }
    const editingGradient = !hand && gradient.target(shapes)
    if (editingGradient) {
      gradient.draw(editingGradient,kit,ctx,paint,z)
      ctx.restore()
      return
    }
    const end = endpoint()
    if (preview && !hand && tool === "brush") {
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setStrokeWidth(1 / z)
      paint.setColor(pink)
      ctx.drawCircle(preview.x, preview.y, diameter / 2, paint)
    }
    if (!end && preview && !hand && ["pen", "rectangle", "ellipse"].includes(tool)) magnet(preview, live)
    if (end && preview && !hand) {
      guides = {}
      const tip = { p: shift ? new PenTool().place(preview, end.node.p, true) : magnet(preview, { ctrlKey: primary, metaKey: false, altKey: false, shiftKey: false }) }
      const line = end.prepend ? [tip, end.node] : [end.node, tip]
      const segment = kit.Path.MakeFromSVGString(pathData({ paths: [{ nodes: line, closed: false }] }))
      if (segment) {
        paint.setStyle(kit.PaintStyle.Stroke)
        paint.setStrokeWidth(1 / z)
        paint.setColor(pink)
        ctx.drawPath(segment, paint)
        segment.delete()
      }
    }
    const showNodes = !hand && (tool === "move" || tool === "pen")
    if (showNodes) {
      const anchors:Anchor[]=[]
      for (const item of doc.objects) {
        if (item.type!=="vector" || visible && !visible.has(item)) continue
        if (item.parentId && item!==active && !(selected.size && shapeKnots(item).some(n=>selected.has(n)))) continue
        for (const path of item.paths) for (const node of path.nodes) anchors.push(node)
      }
      drawMarkers(kit,ctx,paint,anchors,selected,hovered,view,z,pink,ink)
    }
    paint.setStyle(kit.PaintStyle.Stroke)
    paint.setStrokeWidth(1 / z)
    paint.setColor(pink)
    const image = singleBlock()
    if (!hand && (tool === "move" || ((tool === "frame" || tool === "text") && pointer !== undefined))) {
      if (image) drawBlockFrame(kit, ctx, image, z, paint)
      else for (const item of blocks) {
        const points = blockCorners(item)
        points.forEach(({ p }, i) => {
          const next = points[(i+1) % points.length].p
          ctx.drawLine(p.x, p.y, next.x, next.y, paint)
        })
      }
    }
    drawGuides(ctx,guides)
    if (marquee) ctx.drawRect(kit.XYWHRect(marquee.x, marquee.y, marquee.width, marquee.height), paint)
    if (!marquee && !hand && tool === "move" && selected.size && !blocks.size) {
      for (const { center } of corners(vectors(), selected, z)) {
        paint.setStyle(kit.PaintStyle.Fill)
        paint.setColor(kit.WHITE)
        ctx.drawCircle(center.x, center.y, 4 / z, paint)
        paint.setStyle(kit.PaintStyle.Stroke)
        paint.setColor(pink)
        ctx.drawCircle(center.x, center.y, 4 / z, paint)
      }
    }
    if (!marquee && !hand && tool === "move" && targets().length > 1) {
      const gizmo = frame(targets(), z)
      const rect = gizmo.bounds
      paint.setStrokeWidth(0.7 / z)
      ctx.drawRect(kit.XYWHRect(rect.x, rect.y, rect.width, rect.height), paint)
      for (const { position: p } of gizmo.corners) {
        ctx.drawRect(kit.XYWHRect(p.x - 3/z, p.y - 3/z, 6/z, 6/z), paint)
      }
    }
    drawInspection(ctx)
    ctx.restore()
  }

  canvas.addEventListener("pointerleave", () => { cursorPosition=undefined; hovered = last = undefined; preview = undefined; guides = {}; refresh() })
  function sharedReady() {
    return pointer===undefined && !editing && !curveDraft && !clipDraft
  }
  function applyShared(next:Drawing) {
    if (!sharedReady()) throw new Error("Finish the current gesture first.")
    const current = save()
    gradient.close()
    bitmap.close()
    restore({...current,...next,version:{}})
    refresh()
  }
  function gesturePaths() {
    if (pointer===undefined || !drag || editing || previewing) return []
    const paths:string[] = []
    let size = 0
    for (const item of [...blocks,...pickedShapes()]) {
      const d = item.type==="vector" ? pathData(item) : "M"+extent(item).map(p=>p.x+" "+p.y).join("L")+"Z"
      size+=d.length
      if (size>12000 || paths.length>=32) break
      if (d) paths.push(d)
    }
    return paths
  }

  function exportFile() {
    if (pointer !== undefined) return
    return { name: doc.name, content: serializeDocument(doc) }
  }

  function openFile(content: string) {
    if (pointer !== undefined) throw new Error("Finish the current gesture before opening a file.")
    const next = parseDocument(content)
    shareAssets(next.assets,[doc.assets,...undo.map(state=>state.assets)])
    try {
      for (const asset of next.assets) cache.get(asset)
    } catch (error) {
      cache.retain(doc.assets)
      throw error
    }
    endText()
    cache.retain(next.assets)
    const previous = save()
    session = {}
    doc = next
    timelineView = undefined
    clipDraft = undefined
    select()
    marquee = undefined
    choose("move")
    commit(previous)
  }

  function target(id:string) {
    const item = doc.objects.find(o=>o.id===id)
    if (!item) throw new Error("Missing animation owner")
    return item
  }
  const animation = {
    autoKey: autoKey.configure,
    startPreview() {
      if (pointer !== undefined) return false
      endText()
      gradient.close()
      bitmap.close()
      previewing = true
      refresh()
      return true
    },
    endPreview() {
      paintKeys.close()
      clipDraft = undefined
      animatedText = undefined
      autoKey.configure()
      previewing = false
      updateCursor()
    },
    revision: () => revision,
    timing: () => doc.timeline ?? defaultTimeline,
    timelines: (id="") => timelineScopes(doc.objects,doc.timeline ?? defaultTimeline,id),
    previewTimeline(id:string, from:number) {
      const frozen = frameTimes(doc.objects,from,timelineView)
      if (!frozen.has(id)) throw new Error("Missing frame timeline")
      autoKey.configure()
      timelineView = id ? {id,frozen} : undefined
      refresh()
      return frozen.get(id)!
    },
    setTiming(settings: Timeline | undefined, id="") {
      const timeline = settings===undefined ? undefined : readTimeline(settings)
      const owner = id ? target(id) : undefined
      if (owner && owner.type!=="frame") throw new Error("Expected a frame")
      const previous = save()
      if (timeline) (owner ?? doc).timeline = timeline
      else {
        delete (owner ?? doc).timeline
        if (owner) {
          delete owner.playback
          if (owner.tracks?.some(t=>t.path[0]==="timeRemap")) owner.remapMuted = true
        }
      }
      commit(previous)
      refresh()
    },
    previewPlayback(clip?:Clip) {
      clipDraft = clip
      refresh()
    },
    setPlayback(id:string,settings:FramePlayback) {
      const item = target(id)
      if (item.type!=="frame") throw new Error("Expected a frame")
      const playback = readPlayback(settings)
      const previous = save()
      if (playback.start===0 && playback.speed===1 && !playback.reverse) delete item.playback
      else {
        item.timeline ??= animation.timelines().scopes.get(id)!.timing
        item.playback = playback
      }
      commit(previous)
      refresh()
    },
    setTimeRemap(id:string,enabled:boolean) {
      const item = target(id)
      if (item.type!=="frame") throw new Error("Expected a frame")
      const existing = item.tracks?.some(t=>t.path[0]==="timeRemap")
      if (!enabled && !existing) return
      const previous = save()
      if (enabled) {
        const {scopes,ownerClock} = animation.timelines()
        const timing = scopes.get(id)!.timing
        if (!existing) {
          const parent = scopes.get(ownerClock.get(id)!)!.timing
          const track = initialRemap(timing,item.playback ?? normalPlayback,parent.duration)
          item.tracks = validateTracks(item,[...(item.tracks ?? []),track])
        }
        item.timeline ??= timing
        delete item.remapMuted
      } else item.remapMuted = true
      commit(previous)
      refresh()
    },
    setAutoOrient(id:string, enabled:boolean) {
      const item = target(id)
      if (!!item.autoOrient===enabled) return
      const previous = save()
      if (enabled) item.autoOrient = true
      else delete item.autoOrient
      commit(previous)
      refresh()
    },
    owners() {
      const picked = new Set<Item>([...pickedShapes(), ...blocks])
      const parents = new Set(doc.objects.map(item=>item.parentId))
      const {scopes} = animation.timelines()
      return doc.objects.map((item, index) => ({
        clip: item.type==="frame" && (item.timeline || parents.has(item.id)) ?
          {id:item.id,timing:scopes.get(item.id)!.timing,playback:item.playback ?? normalPlayback,
            remap:item.timeline && !item.remapMuted ? item.tracks?.find(t=>t.path[0]==="timeRemap") : undefined} : undefined,
        id: item.id, selected: picked.has(item), animated: !!item.tracks?.length, autoOrient: !!item.autoOrient,
        label: (index + 1) + " · " + (item.type === "frame" ? item.name : item.type === "text" ?
          item.text.slice(0,40) : item.type === "image" ? "Image" : "Path")
      }))
    },
    valueAt: (id:string, path:string[], time:number) => propertyAt(target(id),path,time),
    properties:(id:string)=>animationProperties(target(id),doc.assets.map(a=>a.id)),
    tracks:(id:string)=>structuredClone(target(id).tracks ?? []),
    replace(id:string, tracks:AnimationTrack[]) {
      animation.replaceMany(new Map([[id,tracks]]))
    },
    replaceMany(changes: Map<string,AnimationTrack[]>, asset?:ImageAsset) {
      if (pointer!==undefined || editing) throw new Error("Finish the current edit before changing animation.")
      const resources = asset && !doc.assets.includes(asset) ? [...doc.assets,asset] : doc.assets
      const assets = resources.map(a=>a.id)
      const updates = Array.from(changes, ([id, tracks]) => {
        const item = target(id)
        return { item, tracks: validateTracks(item,reconcileMotion(item.tracks ?? [],structuredClone(tracks)),assets) }
      })
      const previous = save()
      doc.assets = resources
      for (const {item, tracks} of updates) {
        item.tracks = tracks
        if (item.type==="frame" && !item.remapMuted && tracks.some(t=>t.path[0]==="timeRemap"))
          item.timeline ??= animation.timelines().scopes.get(item.id)!.timing
      }
      commit(previous)
      refresh()
    },
    previewCurve(draft?: {id:string, tracks:AnimationTrack[]}) {
      const item = draft && target(draft.id)
      curveDraft = draft && item ? {...item,tracks:reconcileMotion(item.tracks ?? [],draft.tracks)} : undefined
      refresh()
    },
    setKey(id:string,path:string[],key:AnimationKey) {
      const tracks = animation.tracks(id)
      const track = tracks.find(t=>JSON.stringify(t.path)===JSON.stringify(path))
      if (track) {
        const previous = track.keys.find(k=>k.time===key.time)
        if (previous) Object.assign(previous,key)
        else track.keys.push(key)
      } else tracks.push({path,keys:[key]})
      animation.replace(id,tracks)
    },
    removeKey(id:string,path:string[],time:number) {
      const tracks = animation.tracks(id)
      const track = tracks.find(t=>JSON.stringify(t.path)===JSON.stringify(path))
      if (!track?.keys.some(k=>k.time===time)) return
      track.keys = track.keys.filter(k=>k.time!==time)
      animation.replace(id,tracks.filter(t=>t.keys.length))
    },
    drawFrame(ctx:Canvas,ratio:number,time:number) {
      if (!Number.isFinite(time)) throw new Error("Invalid frame time")
      draw(ctx,ratio,time)
    }
  }
  return { down, draw, animation, copyImage, exportFile, openFile, watchDocument, comments, sharedSelection, sharedReady, applyShared, gesturePaths, fileSession: () => session }
}
