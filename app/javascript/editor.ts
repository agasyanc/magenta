import { changeColors, replayColors, trackColors, type ColorCheckpoint } from "./color_history"
import { importShaders } from "./import_shaders"
import { svgDocument, svgImportAdapter, svgLimits, transferSVG } from "./files/svg_import"
import type { ImportSource, ImportTarget, ImportMetrics } from "./files/import_plan"
import { importProgress, reviewImport } from "./files/import_review"
import { assetPayload } from "./binary_asset"
import { dimensions as imageDimensions } from "./files/package/images"
import { effectAtlas } from "./effect_atlas"
import { blendSources, blendResult } from "./blend"
import type { RecordedChange } from "./auto_points"
import { presets, clampIntensity, type Preset } from "./envelope_presets"
import { regularMesh, resizeMesh } from "./envelope"
import { effectOverlay } from "./effect_overlay"
import { blendDefaults, distributionValue, type Distribution, isEnvelope, copyTransforms, pathEffect, effectNames, effectFields, effectValue, newEffect, type EffectField, type EffectKind } from "./vector_effects"
import { transformOperand, booleanResult, isOperand, type PathOperation } from "./path_operations"
import { drawGrids, gridTargets, validGrids, type Grid, type Guide } from "./grid"
import { styleFields, editStyles, reconcileStyles, validateLibrary, type StyleAction } from "./styles"
import { arrange, axes, sizing, sortLayout, validLayout, type Layout, type SizeMode } from "./auto_layout"
import { constrainFrame, modes, type Constraint } from "./constraints"
import { variantOptions, variantTitle, members, switchVariant, editVariants, validateVariants, type VariantEdit } from "./variants"
import { resolveItems, overrideFields, validValue, address, imageField, type Override, type OverrideField } from "./overrides"
import { definitions, validateComponents, instanceOf, projectInstance, artwork, detachedChildren, portableItems } from "./components"
import { properties, radians, type Field, type Axis, type Alignment } from "./properties"
import { layerName, layerState, moveLayers, type LayerChange } from "./layers"
import { navigationPreview } from "./navigation_preview"
import type { RenderStats } from "./render_stats"
import { rasterCache } from "./raster_cache"
import { pathCache, importPasses, prepareFrame, sceneIndex, around, plainRect, paintCopies, paintRectangles } from "./render_cache"
import { transformPreview } from "./transform_preview"
import { drawMarkers } from "./markers"
import { historyCodec, restoreVertices, type VertexCheckpoint, type Stored, shareAssets, trimHistory } from "./history"
import { textResizeDelta, type ResizeSnap } from "./resize"
import { inspectDistances } from "./distances"
import { drawMeasures } from "./spacing"
import { movementSnap, type Guides } from "./movement"
import { drawingDelta } from "./files/delta"
import { mergeDrawing, type Drawing } from "./files/merge"
import { commentScene } from "./comment_anchors"
import { reconcileMotion } from "./motion"
import { layoutFrame } from "./animated_text"
import { animatedAppearance } from "./animated_appearance"
import { autoKeyController, recordChanges } from "./auto_key"
import { initialRemap, normalPlayback, readPlayback, type Clip, type FramePlayback, defaultTimeline, readTimeline, frameTimes, timelineScopes, type TimelineView, type Timeline } from "./timing"
import { svgMarkup } from "./files/formats"
import { frameControls } from "./frame_controls"
import { paintChildren } from "./masks"
import { contains, framePath, container, fitGroupBounds, fitGroups, groupScopes, adopt, frameSelection, placeArtwork, unpackFrames, followFrames, childrenOf, drawContainer, extent, frameAt, makeFrame, orderFrames, reparent, subtree, visibleAt, type Item } from "./frames"
import type { FrameObject, GroupObject } from "./document"
import { exportSession } from "./files/export_session"
import { renderPNG } from "./copy_image"
import { planExport, rasterSize, type ExportPlan, type ExportTarget } from "./export_plan"
import { thumbnailPNG, type Thumbnail } from "./thumbnail"
import { textChanges, initialPose, propertyAt, animationProperties, pruneTracks, sampleObject, validateTracks, type AnimationKey, type AnimationTrack } from "./animation"
import { artworkPainter, composite, paintLayers, importPainter } from "./artwork_painter"
import { paintEnvelope, bakeEnvelope } from "./surface_envelope"
import { TextureEditor } from "./texture_editor"
import { TextureExport, isTexture, dimensions, texture, type TextureKind } from "./texture"
import { GradientEditor } from "./gradient_editor"
import { gradientFrame, isRamp, switchPaint } from "./gradients"
import { Appearance, Fill, Stroke } from "@agasyanc/palka/appearance"
import { appearanceControls } from "./appearance_controls"
import { appearance, colorOf, layers, stroke, svgLayers } from "./appearance"
import { Toggle } from "@agasyanc/palka/ui"
import { notify } from "./notifications"
import { outlineText } from "./outlines"
import { scaleText } from "./text_runs"
import { closeWidths, widthAt } from "./width_profile"
import { WidthTool } from "./width_tool"
import { profileOutline } from "./strokes"
import { cutPaths, knifeHits, type Cut } from "./knife"
import { connect, breakEdge, removePoints } from "./contours"
import { curvePull, toggleSmooth } from "./curves"
import { affine, hasSelection, shapeKnots, knots, edgeKnots, markerAt, shapeMarkerAt, translation, selectedParts, handle, Handle, owner } from "./knots"
import { primitive, primitiveKind, basisOf, generate, grips, local, drawPrimitive, clampParameter, type Parameter, type Basis, type Primitive } from "./primitives"
import { roundedPath, corners, liveRoundDrag, setCorner, type CornerField } from "./corners"
import { setTextSizing, textBlock, textLayout } from "./text"
import { textControls } from "./text_controls"
import type { Canvas, CanvasKit, Paint, TypefaceFontProvider } from "canvaskit-wasm"
import { AutoPanController, type Camera } from "@agasyanc/palka/camera"
import { Matrix, Point, Rectangle, snapDirection } from "@agasyanc/palka/geometry"
import { PenTool } from "@agasyanc/palka/path"
import { box, brush, nodes, pathData, insertAt, segmentAt, reverse, transformNodes, type Anchor, type Shape } from "./geometry"
import { binding, type Tool } from "./keys"
import { bounds, extrude, frame, frameHit, frameDrag, references, type Drag, type Modifiers } from "./selection"
import { changePage, type PageAction } from "./pages"
import { vectorChunks, hasGeometry, pageDocument, activePage, viewPage, scenes, identifyParts, pruneImages, newDocument, vector, duplicateVector, parseDocument, serializeDocument, newId, snapshotContent, type Block, type TextObject, type ImageAsset, type VectorObject } from "./document"
import { groupBlocks, blockCorners, imageCache, imageFiles, encodeImage, placement, blockHit, blockDrag, drawImage, drawBlockFrame } from "./images"

export type Checkpoint = { session: object, version:object, assets: ImageAsset[], content: string, name:string,
  vertices?:{from:object,indices:number[]} }
type Snapshot = Omit<Checkpoint,"name"|"vertices"> & {page:string, isolation?:string, blocks:string[], active?:string, whole:string[], selected:string[], expected?:Drawing, step?:Point}

export function createEditor(kit: CanvasKit, camera: Camera, canvas: HTMLCanvasElement, refresh: () => void, fonts?: TypefaceFontProvider, openProperties?:()=>void,stats?:RenderStats,currentSurface?:()=>import("canvaskit-wasm").Surface|null) {
  const navigation=navigationPreview(kit)
  let passes:ReturnType<typeof importPasses>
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
  let checkpoint:string|undefined
  let checkpointVertices:Checkpoint["vertices"]
  let checkpointFrom:object|undefined
  let observer: ((state:Checkpoint)=>void) | undefined
  let previewCache:Thumbnail|undefined
  let cachedAssets:ImageAsset[]=[]
  function updateTiles(content:string|undefined,vertices:Checkpoint["vertices"],allTransformed:boolean) {
    if (!navigation.ready || !spatial || !content || !checkpoint || doc.objects.length<200) return false
    let ids:Set<string>
    if (allTransformed && cachedAssets===doc.assets) {
      // Reflowing thousands of resized paragraphs just to compute damage
      // delays the committed preview. Rebuild this fully transformed view
      // from its new bounds after the first submission.
      if (doc.objects.length>=1000 && doc.objects.some(item=>item.type==="text")) return false
      // A full-scene transform keeps membership and paint order. Skip
      // decoding two snapshots while still preserving untouched cells.
      ids=new Set(doc.objects.map(item=>item.id))
    } else if (vertices?.from===version && cachedAssets===doc.assets) {
      ids=new Set(vertices.indices.map(i=>doc.objects[i].id))
    } else {
      const delta=drawingDelta({content:checkpoint,assets:cachedAssets},{content,assets:doc.assets})
      if (delta.assets || delta.library || delta.objects?.order) return false
      ids=new Set(delta.objects?.put?.map(item=>item.id))
      for (const id of delta.objects?.remove ?? []) ids.add(id)
    }
    const before=spatial.damage(ids)
    if (!before) return false
    spatial=sceneIndex(doc.objects)
    spatial.paintBounds(typography)
    const after=spatial.damage(ids)
    if (!after) return false
    cachedAssets=doc.assets
    navigation.invalidate(before.concat(after))
    return true
  }
  let shifted=false
  function publish(content?:string, identity = {},vertices?:Checkpoint["vertices"],allTransformed=false,delta?:Point,repaint=false) {
    passes=undefined
    shifted=!!delta && !released && vertices?.from===version && cachedAssets===doc.assets &&
      vertices.indices.length===doc.objects.length && !doc.objects.some(i=>i.parentId) &&
      navigation.translate(delta.x,delta.y)
    if (shifted) spatial=undefined
    else if (repaint) {
      navigation.clear()
      cachedAssets=[]
    } else if (!updateTiles(content,vertices,allTransformed)) {
      navigation.clear()
      spatial=undefined
      cachedAssets=[]
    }
    discardRelease()
    checkpointFrom=version
    checkpointVertices=vertices
    version = identity
    checkpoint=content ?? (observer ? snapshotContent(doc) : undefined)
    snapVersion=undefined
    if (repaint) paths.recolor(checkpointFrom,identity)
    else {
      paths.retain(doc.objects)
      rasters.retain(doc.objects)
    }
    observer?.({session,version,name:doc.name,content:checkpoint!,assets:doc.assets,vertices})
  }
  function watchDocument(listener:(state:Checkpoint)=>void) {
    observer = listener
    publish()
  }
  let isolation:string|undefined
  let flags:(ReturnType<typeof layerState> & ReturnType<typeof groupScopes>)|undefined
  function state() { return flags ??= {...layerState(doc.objects),...groupScopes(doc.objects)} }
  function reconcileIsolation() {
    const group = isolation && state().groups.get(isolation)
    if (!group || !state().editable(group)) isolation=undefined
  }
  function inScope(item:Item) {
    return state().editable(item) && state().scopes.get(item.id)===isolation
  }
  function scoped(items:Item[]) {
    return state().groups.size ? items.filter(inScope) : state().filter(items)
  }
  function editable() { return scoped(doc.objects) }
  function enterGroup(id?:string) {
    const instance=id && state().groups.get(id)?.instanceOf
    if (instance) {goToComponent(instance);return}
    if (pointer!==undefined || previewing) return
    endText()
    gradient.close()
    bitmap.close()
    select()
    choose("move")
    isolation=id
    reconcileIsolation()
    snapVersion=undefined
    canvas.focus()
    refresh()
  }
  function exitGroup() {
    if (!isolation || pointer!==undefined || previewing) return
    const group=state().groups.get(isolation)
    enterGroup(state().scopes.get(isolation))
    if (group && state().editable(group)) blocks.add(group)
  }
  function visibleItems() {
    const {hidden} = state()
    return hidden.size ? doc.objects.filter(item=>!hidden.has(item.id)) : doc.objects
  }
  function vectors(): VectorObject[] {
    return editable().filter(s => s.type === "vector")
  }
  const paths=pathCache(kit)
  const rasters=rasterCache(kit,undefined,stats)
  let spatial:ReturnType<typeof sceneIndex>|undefined
  let snapVersion:object|undefined
  function index() { return spatial ??= sceneIndex(doc.objects) }
  function nearby(p:Point) {
    return scoped(index().query(around(p,8/camera.zoom)))
  }
  let showRulers=false,showGrids=true
  function pageGuides() {return doc.book?.current.guides ?? []}
  function guideVisibility(rulers:boolean,grids:boolean) {
    showRulers=rulers
    showGrids=grids
    snapVersion=undefined
    refresh()
  }
  function changeGuide(axis:Guide["axis"],position:number|null,id?:string) {
    if (!sharedReady() || previewing) return
    const list=pageGuides().slice()
    const index=list.findIndex(g=>g.id===id)
    if (id && index<0) return
    if (position===null) {
      if (index<0) return
      list.splice(index,1)
    } else {
      if (!Number.isFinite(position) || list.some(g=>g.axis===axis && g.position===position)) return
      list[index<0?list.length:index]={axis,position,id:id ?? newId()}
    }
    const before=save()
    if (!doc.book) doc=pageDocument(doc,scenes(doc),activePage(doc))
    doc.book!.current.guides=list.length?list:undefined
    commit(before)
    refresh()
  }
  function gridFrame() {
    const frame=blocks.size===1 && !selected.size && !previewing ? [...blocks][0] : undefined
    return frame?.type==="frame" && inScope(frame) ? frame : undefined
  }
  function changeGrid(patch:Partial<Omit<Grid,"id">>|null,id?:string) {
    const frame=gridFrame()
    if (!sharedReady() || !frame) return
    const list=frame.grids?.slice() ?? []
    const index=list.findIndex(g=>g.id===id)
    if (id && index<0) return
    if (!patch) {
      if (index<0) return
      list.splice(index,1)
    } else if (index<0) {
      list.push({id:newId(),kind:"columns",size:8,count:4,margin:0,gutter:Math.min(16,Math.floor(frame.width/10)),
        visible:true,color:"rgba(237,0,124,0.12)",...patch})
    } else list[index]={...list[index],...patch}
    if (list.length && !validGrids(list)) return
    const before=save()
    if (list.length) frame.grids=list
    else delete frame.grids
    commit(before)
    refresh()
  }
  function addGuides(target:typeof resolver,parents:Iterable<FrameObject>) {
    if (showRulers) for (const g of pageGuides()) {
      if (g.axis==="x") target.addX(g.position)
      else target.addY(g.position)
    }
    if (showGrids) for (const frame of parents) if (frame.grids) gridTargets(target,frame,camera.zoom)
  }
  function parentGrids() {
    const parents=new Set<FrameObject>()
    for (const child of [...blocks,...pickedShapes()]) {
      const parent=child.parentId && state().frames.get(child.parentId)
      if (parent) parents.add(parent)
    }
    return parents
  }
  let drawingFrame:FrameObject|undefined,drawingZoom=0
  function drawingReferences() {
    const frame=showGrids && last && state().frames.size ? frameAt(visibleItems(),last) : undefined
    if (snapVersion!==version || frame!==drawingFrame || drawingZoom!==camera.zoom) {
      drawingFrame=frame
      drawingZoom=camera.zoom
      resolver=references(vectors())
      addGuides(resolver,frame?[frame]:[])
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
  let blade:{start:Point,end:Point,hits:Cut[]}|undefined
  let marquee: Rectangle | undefined
  let guides:Guides = {}
  let resolver = references(vectors())
  const sizeLabel = document.querySelector("output")!
  const widthTool=new WidthTool()
  let tool: Tool = "move"
  let hand = false
  let preview: Point | undefined
  let batch:ReturnType<typeof transformPreview>
  let released:ReturnType<NonNullable<typeof batch>["takePreview"]>
  let releaseFrame:Anchor[]|undefined
  let atlasWork:MessageChannel|undefined
  function stopAtlasWork() {
    atlasWork?.port1.close()
    atlasWork?.port2.close()
    atlasWork=undefined
  }
  let atlas:ReturnType<typeof effectAtlas>|undefined
  let keyboardFrame=false
  let keyboardTimer:ReturnType<typeof setTimeout>|undefined
  function discardRelease() {
    releaseFrame=undefined
    stopAtlasWork()
    atlas?.dispose()
    atlas=undefined
    keyboardFrame=false
    clearTimeout(keyboardTimer)
    keyboardTimer=undefined
    released?.bitmap.delete()
    released=undefined
  }
  // Keep the keyboard bitmap only across verified translations of the
  // same selection. History and collaboration still see every checkpoint.
  function takeKeyboard(snapshot:Snapshot,delta?:Point) {
    if (!released?.keyboard || !delta || snapshot.selected.length) return
    const {whole,blocks}=snapshot
    const layer=released
    if (layer.whole) {
      if (whole.length+blocks.length!==doc.objects.filter(item=>!item.parentId).length) return
    } else if (layer.ids.size!==whole.length+blocks.length ||
        !whole.every(id=>layer.ids.has(id)) || !blocks.every(id=>layer.ids.has(id))) return
    released=undefined
    layer.shift(delta)
    return layer
  }
  function keyboardEdit(saved:typeof released) {
    discardRelease()
    released=saved
    keyboardFrame=!shifted && doc.objects.length>=200 && (selected.size>=128 || blocks.size>=128)
  }
  function startBatch() {
    if (!comments.enabled && !previewing && !editing) batch=transformPreview(doc.objects,selected,blocks,typography)
  }
  function noSnapTargets() {
    return batch?.members.size===doc.objects.length && (!showRulers || !pageGuides().length)
  }
  let movingCurves:Set<VectorObject>|undefined
  let drag: Drag | undefined
  let finish: (() => void) | undefined
  let pointer: number | undefined
  let before: Snapshot|undefined
  // Selection changes independently of document commits (e.g. Shift-click).
  let selectionRevision=0
  const selected = new class extends Set<Anchor> {
    add(n:Anchor) { selectionRevision++; return super.add(n) }
    delete(n:Anchor) { selectionRevision++; return super.delete(n) }
    clear() { selectionRevision++; super.clear() }
  }()
  const history=historyCodec()
  const undo:Stored<Snapshot>[] = [], redo:Stored<Snapshot>[] = []
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-tool]"), element =>
    new Toggle({ element, controlled: true, onChange: () => {
      cancel()
      endText()
      choose(element.dataset.tool as Tool)
      canvas.focus()
    } }))
  let hovered: Anchor | undefined
  const paint = new kit.Paint()
  let plainFill:Paint|undefined,selectionStroke:Paint|undefined,strokeZoom=0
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
  },refresh,(axis,value)=>{ if (pointer===undefined && !previewing) changeProperty(axis,value) })
  const panel = document.getElementById?.("appearance")
  const inspector = panel && appearanceControls(panel, update => {
    if (previewing) return paintKeys.change(update)
    if (pointer !== undefined) return
    const original = save()
    update()
    commit(original)
    refresh()
  },refresh,gradient,() => { if (!previewing) choose("move") },bitmap,setTexture,() => doc.assets,()=>previewing)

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

  let meshPoint:{id:string,index:number}|undefined
  let hiddenMesh:string|undefined
  function changeMeshSize(axis:"rows"|"columns",raw:number) {
    const current=effectSelection()
    if (!current?.group || !current.effect || !isEnvelope(current.effect) || !sharedReady() ||
        current.key || current.meshAnimated || !Number.isFinite(raw)) return
    const {effect,group}=current
    const value=Math.max(2,Math.min(9,Math.round(raw)))
    if (value===(effect[axis] ?? 3)) return
    const snapshot=save()
    group.vectorEffect=resizeMesh(effect,axis==="rows" ? value : effect.rows ?? 3,axis==="columns" ? value : effect.columns ?? 3)
    meshPoint=undefined
    commit(snapshot)
    refresh()
  }
  function toggleMesh() {
    const group=effectSelection()?.group
    if (!group || !isEnvelope(group.vectorEffect) || !sharedReady()) return
    hiddenMesh=hiddenMesh===group.id ? undefined : group.id
    refresh()
  }
  function effectSelection() {
    if (editing) return
    const key=previewing ? autoKey.selection() : undefined
    if (previewing && !key) return
    const roots=key ? doc.objects.filter(i=>i.id===key.id) : [...blocks,...pickedShapes()]
    const first=roots[0]
    if (!first || roots.some(i=>i.parentId!==first.parentId || !inScope(i) ||
      !key && selected.size && i.type==="vector" && shapeKnots(i).some(n=>!selected.has(n)))) return
    const group=roots.length===1 && first.type==="group" ? first : undefined
    const item=key && group ? sampleObject(group,key.time).item : group
    const effect=item?.type==="group" ? item.vectorEffect : undefined
    if (key && !effect) return
    const closed=roots.length===1 && isOperand(first)
    return {group,effect,key,closed,blend:!!blendSources(roots),meshAnimated:group?.tracks?.some(t=>t.path[0]==="vectorEffect" && /^[xy]/.test(t.path[1])),meshHidden:group?.id===hiddenMesh,outline:closed || roots.length===1 && first.type==="vector"}
  }

  function applyEffect(kind:EffectKind) {
    const current=effectSelection()
    if (!current || previewing || !sharedReady() || kind==="blend" && !current.blend || kind==="offset" && !current.closed || kind==="outline" && !current.outline) return
    if (kind==="envelope" && !current.outline) kind="surfaceEnvelope"
    const snapshot=save()
    const group=wrapFrame(true)
    if (group?.type!=="group") return
    group.vectorEffect=newEffect(kind,group.width,group.height)
    group.name=effectNames[kind]
    commit(snapshot)
    refresh()
  }

  function distributeBlend(patch:Distribution) {
    const current=effectSelection()
    if (!sharedReady() || current?.effect?.kind!=="blend" || !current.group?.vectorEffect) return
    const {group,effect,key}=current
    const next={...effect}
    const changes:RecordedChange[]=[]
    for (const field of Object.keys(patch) as (keyof Distribution)[]) {
      const raw=patch[field]
      if (raw===undefined || typeof raw==="number" && !Number.isFinite(raw)) continue
      const value=typeof raw==="boolean" ? raw : distributionValue(field,raw)
      const fallback=blendDefaults[field]
      if ((effect[field] ?? fallback)===value) continue
      if (value===fallback) delete next[field]
      else Object.assign(next,{[field]:value})
      changes.push({path:["vectorEffect",field],initial:group.vectorEffect![field] ?? fallback,value})
    }
    if (!changes.length) return
    if (key) {
      animation.replace(group.id,recordChanges(animation.tracks(group.id),key.time,changes))
      key.select(group.id,changes[0].path)
    } else {
      const snapshot=save()
      group.vectorEffect=next
      commit(snapshot)
      refresh()
    }
  }

  function alignBlend(enabled:boolean) {
    const current=effectSelection()
    if (!sharedReady() || current?.effect?.kind!=="blend" || !current.group?.vectorEffect ||
        !!current.effect.alignToPath===enabled) return
    const {group,key}=current
    if (key) {
      const path=["vectorEffect","alignToPath"]
      const change={path,initial:!!group.vectorEffect!.alignToPath,value:enabled}
      animation.replace(group.id,recordChanges(animation.tracks(group.id),key.time,[change]))
      key.select(group.id,path)
    } else {
      const snapshot=save()
      group.vectorEffect={...current.effect}
      if (enabled) group.vectorEffect.alignToPath=true
      else delete group.vectorEffect.alignToPath
      commit(snapshot)
      refresh()
    }
  }

  function changeEffect(field:EffectField,n:number) {
    const current=effectSelection()
    if (!sharedReady() || !current?.effect || !Number.isFinite(n)) return
    const {group,effect,key}=current
    if (!group?.vectorEffect || !effectFields(effect).includes(field)) return
    const value=effectValue(field,n)
    if (value===effect[field]) return
    if (key) {
      const path=["vectorEffect",field]
      animation.replace(group.id,recordChanges(animation.tracks(group.id),key.time,[{path,initial:group.vectorEffect[field] ?? 0,value}]))
      key.select(group.id,path)
    } else {
      const snapshot=save()
      group.vectorEffect={...effect,[field]:value}
      commit(snapshot)
      refresh()
    }
  }

  function changePreset(preset:Preset,amount?:number) {
    const current=effectSelection()
    if (!sharedReady() || !current?.effect || !isEnvelope(current.effect) || !current.group?.vectorEffect ||
        !presets.includes(preset) || amount!==undefined && !Number.isFinite(amount)) return
    const {group,effect,key}=current
    const previous=effect.preset && effect.preset!=="None" ? effect.intensity : undefined
    const intensity=preset==="None" ? 0 : clampIntensity(amount ?? previous ?? 60)
    const switched=(effect.preset ?? "None")!==preset
    if (!switched && intensity===(effect.intensity ?? 0)) return
    if (key) {
      const tracks=animation.tracks(group.id)
      const changes:RecordedChange[]=[]
      if (switched) changes.push({path:["vectorEffect","preset"],initial:group.vectorEffect!.preset ?? preset,value:preset})
      if (intensity!==(effect.intensity ?? 0)) changes.push({
        path:["vectorEffect","intensity"],initial:group.vectorEffect!.intensity ?? 0,value:intensity
      })
      animation.replace(group.id,recordChanges(tracks,key.time,changes))
      key.select(group.id,changes[0].path)
    } else {
      const snapshot=save()
      group.vectorEffect={...effect,preset,intensity}
      if (preset==="None") {
        delete group.vectorEffect.preset
        delete group.vectorEffect.intensity
      }
      commit(snapshot)
      refresh()
    }
  }

  function resetMesh(handlesOnly=false) {
    const current=effectSelection()
    if (!sharedReady() || !current?.effect || !isEnvelope(current.effect) || !current.group?.vectorEffect) return
    const {group,effect,key}=current
    const changes:RecordedChange[]=effectFields(effect).filter(field=>effect[field] && (!handlesOnly || /^[xy][LRUD]/.test(field))).map(field=>({
      path:["vectorEffect",field],initial:group.vectorEffect![field] ?? 0,value:0
    }))
    if (!handlesOnly && effect.preset && effect.preset!=="None") {
      changes.push({path:["vectorEffect","preset"],initial:group.vectorEffect!.preset ?? "None",value:"None"},
        {path:["vectorEffect","intensity"],initial:group.vectorEffect!.intensity ?? 0,value:0})
    }
    if (!changes.length) return
    if (key) {
      animation.replace(group.id,recordChanges(animation.tracks(group.id),key.time,changes))
      key.select(group.id,changes[0].path)
    } else {
      const snapshot=save()
      if (handlesOnly) {
        group.vectorEffect={...effect}
        for (const field of effectFields(effect)) if (/^[xy][LRUD]/.test(field)) delete group.vectorEffect[field]
      } else group.vectorEffect=regularMesh(effect.kind,effect.rows,effect.columns)
      commit(snapshot)
      refresh()
    }
  }

  function effectAction(action:"edit"|"release"|"expand") {
    const group=effectSelection()?.group
    if (!group?.vectorEffect || previewing || !sharedReady()) return
    if (action==="edit") {
      const sources=doc.objects.filter(i=>i.parentId===group.id)
      if (sources.length===1 && state().editable(sources[0])) selectLayers([sources[0].id])
      else enterGroup(group.id)
      refresh()
      return
    }
    if (action==="release") {groupSelection("unframe");return}
    const snapshot=save()
    if (group.vectorEffect.kind==="blend") {
      const members=doc.objects.filter(i=>i.parentId===group.id)
      const shapes=blendResult(group,members)
      if (shapes.length<3) {
        notify("Show both source shapes and check their paths before expanding.")
        return
      }
      const expanded=shapes.map((shape,i)=>i===0 || i===shapes.length-1 ? shape : {...shape,id:newId()})
      if (group.name===effectNames.blend) group.name="Group"
      delete group.vectorEffect
      group.tracks=group.tracks?.filter(t=>t.path[0]!=="vectorEffect")
      doc.objects=doc.objects.flatMap<Item>(i=>i===group ? [group,...expanded] : i.parentId===group.id ? [] : [i])
    } else if (group.vectorEffect.kind==="surfaceEnvelope") {
      const removed=subtree(doc.objects,[group])
      const items=portableItems(doc,doc.objects.filter(i=>removed.has(i)),typography?.reflow)
      const draw=staticPainter(items)
      try {
        const baked=bakeEnvelope(kit,group,ctx=>draw(ctx,group))
        if (!baked) {notify("The result is empty. The original layers are unchanged.");return}
        const {data,...geometry}=baked
        let asset=doc.assets.find(a=>a.data===data)
        if (!asset) {asset={id:newId(),data};doc.assets=[...doc.assets,asset]}
        const image:Block={...geometry,type:"image",assetId:asset.id,id:group.id,parentId:group.parentId,
          rotation:0,layerName:group.name,tracks:group.tracks,autoOrient:group.autoOrient,
          sizing:group.sizing,constraints:group.constraints}
        doc.objects=doc.objects.flatMap<Item>(i=>i===group ? [image] : removed.has(i) ? [] : [i])
        select()
        blocks.add(image)
      } catch {
        notify("Cannot rasterize this envelope. The original layers are unchanged.","error")
        return
      }
    } else if (pathEffect(group.vectorEffect)) {
      if (!flattenBoolean(group)) return
    } else {
      const included=subtree(doc.objects,[group])
      included.delete(group)
      const transforms=copyTransforms(group,doc.objects.filter(i=>i.parentId===group.id).flatMap(extent))
      if (included.size*transforms.length>10000) {
        notify("Expand would add more than 10,000 layers. Reduce the copy count first.")
        return
      }
      const additions:Item[]=[]
      for (const matrix of transforms) {
        const {copies}=clonedItems(included)
        const boxes=groupBlocks(new Set(copies.filter(i=>i.type!=="vector")))
        const points=[...boxes.points,...copies.flatMap(i=>i.type==="vector" ? shapeKnots(i) : [])]
        affine(points)(new Point(),p=>matrix.transformPoint(p))
        boxes.apply()
        additions.push(...copies)
      }
      if (group.name===effectNames[group.vectorEffect.kind]) group.name="Group"
      delete group.vectorEffect
      doc.objects.push(...additions)
    }
    commit(snapshot)
    refresh()
  }

  function selectedBoolean() {
    if (previewing || editing || blocks.size!==1 || selected.size) return
    const [item]=blocks
    return item.type==="group" && item.operation ? item : undefined
  }

  function pathOperands() {
    if (previewing || editing || selected.size+blocks.size<2) return
    const chosen=new Set<Item>([...blocks,...pickedShapesFromPoints()])
    if (chosen.size<2) return
    const shapes=doc.objects.filter(i=>chosen.has(i))
    if (shapes.some(item=>item.parentId!==shapes[0].parentId || !isOperand(item) ||
      item.type==="vector" && item.paths.some(path=>path.nodes.some(n=>!selected.has(n))))) return
    return shapes
  }

  function flattenBoolean(group:GroupObject,keepBase=false) {
    let shape:VectorObject|undefined
    try { shape=booleanResult(kit,group,childrenOf(doc.objects)) }
    catch {
      notify("Could not combine these paths. The original layers are unchanged.","error")
      return false
    }
    if (!shape) {
      notify("The result is empty. The original layers are unchanged.")
      return false
    }
    const removed=subtree(doc.objects,[group])
    const base=doc.objects.find(i=>i.parentId===group.id)!
    if (keepBase) shape.id=base.id
    shape.layerName=keepBase && base.type==="vector" ? base.layerName : group.name
    shape.tracks=keepBase ? base.tracks : group.tracks
    shape.autoOrient=keepBase ? base.autoOrient : group.autoOrient
    shape.constraints=group.constraints
    shape.sizing=group.sizing
    doc.objects=doc.objects.flatMap<Item>(item=>item===group ? [shape!] : removed.has(item) ? [] : [item])
    select(shape)
    choose("move")
    return true
  }

  function pathOperation(operation:PathOperation,immediate=false) {
    if (!sharedReady()) return
    const current=selectedBoolean()
    if (current) {
      if (current.operation===operation) return
      const snapshot=save()
      if (current.name===current.operation) current.name=operation
      current.operation=operation
      commit(snapshot)
      refresh()
      return
    }
    const shapes=pathOperands()
    if (!shapes) return
    const snapshot=save()
    const group=wrapFrame(true)
    if (group?.type!=="group") return
    group.operation=operation
    group.name=operation
    group.constraints=shapes[0].constraints
    group.sizing=shapes[0].sizing
    if (immediate && !flattenBoolean(group,true)) {restore(snapshot);return}
    commit(snapshot)
    refresh()
  }

  function booleanAction(action:"edit"|"release"|"flatten") {
    const group=selectedBoolean()
    if (!group || !sharedReady()) return
    if (action==="edit") {enterGroup(group.id);return}
    if (action==="release") {groupSelection("unframe");return}
    const snapshot=save()
    if (!flattenBoolean(group)) return
    commit(snapshot)
    refresh()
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

  function selectKnots(shape:VectorObject,area?:Rectangle) {
    function add(n:Anchor) {
      if (!area) { selected.add(n); return }
      const {x,y}=n.p
      if (x>=area.left && x<=area.right && y>=area.top && y<=area.bottom) selected.add(n)
    }
    for (const path of shape.paths) for (const n of path.nodes) {
      if (n.left) add(handle(n,"left"))
      add(n)
      if (n.right) add(handle(n,"right"))
    }
  }

  function simplifySelection() {
    if (!blocks.size) return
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
      adopt(editable(),frame,isolation)
      choose("move")
    }
  }

  function wrapFrame(group=false,mask=false) {
    simplifySelection()
    const roots:Item[] = [...blocks,...pickedShapes()]
    if (roots.length<(mask ? 2 : 1)) return
    const rect=bounds(roots.flatMap(extent))
    const names = new Set([...state().groups.values()].map(item=>item.name))
    let number=1
    while (names.has("Group "+number)) number++
    const frame:FrameObject|GroupObject=group ? {
      type:"group",id:newId(),name:"Group "+number,rotation:0,
      center:rect.center,width:Math.max(.01,rect.width),height:Math.max(.01,rect.height)
    } : makeFrame(doc.objects,rect.center,Math.max(1,rect.width),Math.max(1,rect.height))
    frame.parentId=isolation
    if (roots.every(item=>item.parentId===roots[0].parentId)) frame.parentId=roots[0].parentId
    const chosen=new Set(roots)
    let top=doc.objects.length-1
    while (top>=0 && !chosen.has(doc.objects[top])) top--
    if (mask && frame.type==="group") frame.maskId=doc.objects[top].id
    const previous=roots.map(item=>item.parentId)
    doc.objects.splice(top,0,frame)
    for (const item of roots) item.parentId=frame.id
    try {
      doc.objects=orderFrames(doc.objects)
    } catch {
      doc.objects.splice(top,1)
      roots.forEach((item,i)=>item.parentId=previous[i])
      notify("This would exceed the document nesting limit.","error")
      return
    }
    select()
    blocks.add(frame)
    choose("move")
    return frame
  }

  function unframe() {
    simplifySelection()
    const removed = new Map([...blocks].filter(container).filter(item=>item.type!=="group" || !item.instanceOf).map(item=>[item.id,item]))
    if (!removed.size) return
    select()
    doc.objects=doc.objects.filter(item=>!removed.has(item.id))
    for (const item of doc.objects) {
      const parent = item.parentId && removed.get(item.parentId)
      if (!parent) continue
      item.parentId=parent.parentId
      if (!state().editable(item)) continue
      if (item.type==="vector") {
        active ??= item
        shapeKnots(item).forEach(n=>selected.add(n))
      } else blocks.add(item)
    }
  }

  function selectedInstance() {
    if (previewing || selected.size || blocks.size!==1) return
    const block=blocks.values().next().value
    if (block?.type==="group" && block.instanceOf && inScope(block)) return block
  }

  function overrideTargets() {
    const instance=selectedInstance()
    const sources=definitions(doc)
    const source=instance?.instanceOf && sources.get(instance.instanceOf)
    const rows:{item:Item,name:string,swap?:OverrideField}[]=[]
    if (!source || !instance) return rows
    const changes=new Map(instance.overrides?.map(o=>[address(o),o.value]))
    const children=new Map<string,Item[]>()
    function visit(parent:GroupObject,prefix:string[],names:string[]) {
      const id=parent.instanceOf!
      const items=children.get(id) ?? artwork(sources.get(id)!).items.slice(1)
      children.set(id,items)
      for (const item of items) {
        const name=[...names,layerName(item)]
        if (!prefix.length) rows.push({item,name:name.join(" / ")})
        if (item.type!=="group" || !item.instanceOf) continue
        const chain=[...prefix,item.id]
        const inherited=resolveItems([item],parent.overrides)[0] as GroupObject
        const swap={target:chain[0],path:["instanceOf",...chain.slice(1)],label:"Instance Swap",value:inherited.instanceOf!}
        if (prefix.length) rows.push({item,name:name.join(" / "),swap})
        const replacement=changes.get(address(swap))
        const next=typeof replacement==="string" && replacement!==swap.value ?
          {...inherited,instanceOf:replacement,overrides:undefined} : inherited
        visit(next,chain,name)
      }
    }
    visit({...instance,overrides:undefined},[],[])
    return rows
  }

  function setOverride(target:string,path:string[],value?:Override["value"],image?:ImageAsset) {
    const instance=selectedInstance()
    if (!instance || !sharedReady()) return
    const id=address({target,path})
    const deep=path.length>1 && path[0]==="instanceOf"
    const row=overrideTargets().find(t=>deep ? t.swap && address(t.swap)===id : !t.swap && t.item.id===target)
    const field=row && (row.swap ?? overrideFields(row.item).find(f=>address(f)===id))
    if (!field) return
    const assets=image && !doc.assets.includes(image) ? [...doc.assets,image] : doc.assets
    if (value!==undefined && !validValue(field,value,new Set(assets.map(a=>a.id)))) return
    if (path[0]==="instanceOf" && value!==undefined) {
      if (typeof value!=="string" || !definitions(doc).has(value)) return
      if (value===field.value) value=undefined
    }
    const before=save()
    doc.assets=assets
    const changes=(instance.overrides ?? []).filter(o=>address(o)!==id)
    if (value!==undefined) changes.push({target,path,value})
    if (changes.length) instance.overrides=changes
    else delete instance.overrides
    commit(before)
    refresh()
  }

  async function replaceInstanceImage(target:string,path:string[],file:File) {
    const instance=selectedInstance()
    if (!instance || !imageField(path)) return
    try {
      const data=await encodeImage(file)
      if (instance!==selectedInstance() || !sharedReady()) return
      const asset=doc.assets.find(a=>a.data===data) ?? {id:newId(),data}
      cache.get(asset)
      setOverride(target,path,asset.id,asset)
    } catch {
      notify("Cannot read this image.","error")
    } finally { cache.retain(doc.assets) }
  }

  function resetOverrides() {
    const instance=selectedInstance()
    if (!instance?.overrides || !sharedReady()) return
    const before=save()
    delete instance.overrides
    commit(before)
    refresh()
  }

  function variantSelection() {
    if (previewing || selected.size || !blocks.size) return
    const sources=definitions(doc)
    const instance=selectedInstance()
    const originals=[...blocks].filter((b):b is GroupObject=>b.type==="group" && !!b.component && inScope(b))
    const group=instance ? sources.get(instance.instanceOf!)?.group : originals[0]
    if (!group || !instance && originals.length!==blocks.size) return
    if (instance && !group.variant || originals.length>1 && originals.some(g=>g.variant)) return
    return {group,instance,originals,choices:group.variant ? members(sources,group).map(d=>d.group) : []}
  }

  function variantAction(action:VariantEdit,text="",index=0) {
    if (!sharedReady()) return
    const current=variantSelection()
    if (!current || current.instance) return
    const before=save()
    try {
      const next=editVariants(doc,current.originals,action,text,index)
      if (!next) return
      validateVariants(definitions(doc).values())
      commit(before)
      if (current.originals.length>1 || next!==current.group) selectLayers([next.id])
    } catch (error) {
      restore(before)
      notify(error instanceof Error ? error.message : "Invalid variant.","error")
    }
    refresh()
  }

  function componentLibrary() {
    return [...definitions(doc).values()].map(({group,page})=>({id:group.id,name:variantTitle(group),page:page.name}))
  }

  function nestedVariants(id:string,options:ReturnType<typeof swapOptions>) {
    const sources=definitions(doc)
    const group=sources.get(id)?.group
    if (!group?.variant) return []
    const allowed=new Set(options.filter(o=>!o.disabled).map(o=>o.value))
    const choices=members(sources,group).map(d=>d.group).filter(g=>g.id===id || allowed.has(g.id))
    const variant=group.variant
    return variant.properties.map((p,i)=>({label:p.name,value:id,options:variantOptions(variant,choices,i)}))
  }

  function swapOptions(slot:string) {
    const instance=selectedInstance()
    if (!instance?.instanceOf) return []
    const blocked=new Set<string>()
    const parents=new Map<string,Set<string>>()
    function edge(parent:string,child:string) {
      const set=parents.get(child) ?? new Set<string>()
      set.add(parent)
      parents.set(child,set)
    }
    const owners=new Map<string,string>()
    const swaps:Override[]=[]
    for (const page of scenes(doc)) for (const item of page.objects) {
      const owner=item.parentId && owners.get(item.parentId)
      if (owner) owners.set(item.id,owner)
      if (item.type!=="group") continue
      if (item.component) owners.set(item.id,item.id)
      if (!item.instanceOf) continue
      if (owner) edge(owner,item.instanceOf)
      for (const change of item.overrides ?? []) {
        if (change.path[0]==="instanceOf") swaps.push(change)
      }
    }
    for (const change of swaps) edge(owners.get(change.path[1] ? change.path.at(-1)! : change.target)!,String(change.value))
    blocked.add(owners.get(slot)!)
    for (const id of blocked) for (const parent of parents.get(id) ?? []) blocked.add(parent)
    return componentLibrary().map(c=>({value:c.id,label:c.name+" · "+c.page,disabled:blocked.has(c.id)}))
  }

  function goToComponent(id:string) {
    const source=definitions(doc).get(id)
    if (!source || previewing || !sharedReady()) return
    pageAction("open",source.page.id)
    selectLayers([id])
    camera.set(camera.zoom,new Point(canvas.clientWidth/2,canvas.clientHeight/2).subtract(source.group.center.multiply(camera.zoom)))
    refresh()
  }

  function componentAction(action:"create"|"insert"|"detach"|"swap",id?:string) {
    if (pointer!==undefined || previewing) return
    endText()
    if (!sharedReady()) return
    const before=save()
    const block=blocks.size===1 && !selected.size ? [...blocks][0] : undefined
    if (action==="create") {
      if (!blocks.size && !pickedShapes().length) return
      if (block?.type==="group" && block.component) return
      if (block?.type!=="group" || block.instanceOf || block.operation || block.vectorEffect) wrapFrame(true)
      const group=[...blocks][0]
      if (group?.type!=="group" || group.instanceOf || blocks.size!==1) return
      group.component=true
      if (group!==block) {
        const names=new Set(componentLibrary().map(i=>i.name))
        let n=1
        while (names.has("Component "+n)) n++
        group.name="Component "+n
      }
    } else if (action==="swap") {
      const source=id && definitions(doc).get(id)
      if (!source || block?.type!=="group" || !block.instanceOf || block.instanceOf===id) return
      const from=definitions(doc).get(block.instanceOf)!
      if (from.group.variant && from.group.variant.setId===source.group.variant?.setId)
        switchVariant(block,from,source)
      else delete block.overrides
      if (block.name===from.group.name) block.name=source.group.name
      block.instanceOf=source.group.id
    } else if (action==="insert") {
      const source=id && definitions(doc).get(id)
      if (!source) return
      const center=source.page.id===activePage(doc) && block===source.group ?
        block.center.add(block.variant ? new Point(0,block.height+48) : new Point(block.width+32,0)) : camera.toWorld(canvas.clientWidth/2,canvas.clientHeight/2)
      const instance=instanceOf(source.group,center,isolation)
      doc.objects.push(instance)
      select()
      blocks.add(instance)
      choose("move")
    } else {
      if (block?.type!=="group" || !block.instanceOf) return
      const source=definitions(doc).get(block.instanceOf)!
      doc.objects.push(...detachedChildren(doc,source,block,typography?.reflow))
      delete block.overrides
      delete block.instanceOf
    }
    commit(before)
    refresh()
  }

  function selectedMask() {
    if (previewing || blocks.size!==1 || pickedShapes().length) return
    const [item]=blocks
    return item.type==="group" && item.maskId ? item : undefined
  }

  function maskAction(action:"create"|"edit"|"invert"|"release") {
    if (pointer!==undefined || previewing) return
    endText()
    if (!sharedReady()) return
    const group=selectedMask()
    if (action==="edit") {
      if (group?.maskId) selectLayers([group.maskId])
      return
    }
    const before=save()
    if (action==="create") {
      if (!wrapFrame(true,true)) return
    } else if (!group) return
    else if (action==="invert") {
      if (group.maskInverted) delete group.maskInverted
      else group.maskInverted=true
    } else {
      delete group.maskId
      delete group.maskInverted
      if (!group.component) unframe()
    }
    commit(before)
    refresh()
  }

  function groupSelection(action:"group"|"wrapFrame"|"unframe") {
    if (pointer!==undefined || previewing) return
    endText()
    if (!sharedReady()) return
    const snapshot=save()
    if (action==="unframe") unframe()
    else wrapFrame(action==="group")
    commit(snapshot)
    refresh()
  }

  function createText(start: Point) {
    select()
    const item = textBlock(start)
    item.parentId=frameAt(editable(),start)?.id ?? isolation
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
    finish = () => beginText(item, before!)
  }

  function select(shape?: VectorObject) {
    discardRelease()
    blocks.clear()
    active = shape
    hovered = undefined
    selected.clear()
    refresh()
  }
  function choose(next: Tool) {
    if (next !== "move") { gradient.close(); bitmap.close() }
    preview = undefined
    if (tool!==next) widthTool.selected=undefined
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

  function pointKey(item:VectorObject,n:Anchor,i:number) {
    return JSON.stringify([item.id,owner(n).id ?? i,n instanceof Handle ? n.side : "point"])
  }
  function save(committed=false):Snapshot {
    const whole:string[]=[],partial:string[]=[]
    if (selected.size) for (const item of vectors()) {
      if (!hasSelection(item,selected)) continue
      const points=shapeKnots(item)
      if (points.every(n=>selected.has(n))) whole.push(item.id)
      else points.forEach((n,i)=>{if (selected.has(n)) partial.push(pointKey(item,n,i))})
    }
    const content=committed && !editing && checkpoint!==undefined ? checkpoint : snapshotContent(doc)
    return {session,version,page:activePage(doc),isolation,content,assets:doc.assets,
      blocks:[...blocks].map(item=>item.id),active:active?.id,whole,selected:partial}
  }
  type SVGCommit={detached?:Awaited<ReturnType<typeof prepareVectorPage>>,metrics?:ImportMetrics,start:number,prepared:number,count:number,chunks?:ReturnType<typeof vectorChunks>,frame?:Awaited<ReturnType<typeof prepareFrame>>}
  function commit(snapshot: Snapshot,transformed=false,allTransformed=false,svg?:SVGCommit) {
    const timing=stats && (svg || stats.release)
    const started=timing ? performance.now() : 0
    componentCache=undefined
    flags = undefined
    if(svg?.detached){
      const {validationMs,serializeMs,content}=svg.detached
      // The new page replaces the entire empty canvas. No old tiles can
      // survive and diffing two snapshots here would parse every path.
      navigation.clear()
      recordCheckpoint(snapshot,content,undefined,false,true)
      // Account for yields and spatial staging as placement. History
      // starts at the same synchronous checkpoint as an ordinary import.
      const validated=started-serializeMs
      stats?.svg(svg.start,svg.prepared,validated-validationMs,validated,started,performance.now(),svg.frame,svg.chunks?.ms,svg.metrics)
      return
    }
    doc.objects=fitGroups(orderFrames(doc.objects))
    if (arrange(doc.objects,typography?.reflow)) doc.objects=fitGroups(doc.objects)
    reconcileStyles(doc)
    reconcileIsolation()
    if (!doc.book && (doc.library || doc.objects.some(item=>hasGeometry(item) || item.type==="group" || item.hidden || item.locked || item.layerName || item.constraints || item.sizing || item.type==="frame" && (item.layout || item.grids))))
      doc = pageDocument(doc,scenes(doc),activePage(doc))
    if (doc.book) {
      try { validateComponents(doc,()=>parseDocument(snapshot.content,snapshot.assets),typography?.reflow) }
      catch (error) {
        restore(snapshot)
        notify(error instanceof Error ? error.message : "Invalid component link.","error")
        return
      }
    }
    for (const item of doc.objects) {
      if (item.type==="vector" && item.primitive && item.primitive.kind!=="path" && !basisOf(item)) delete item.primitive
      // SVG geometry already has fresh path and anchor IDs. Existing
      // objects keep their parts when appending artwork.
      if ((!transformed && !svg) || item.type==="text") identifyParts(item)
      pruneTracks(item)
    }
    pruneImages(doc)
    cache.retain(doc.assets)
    const validated=timing ? performance.now() : 0
    const content=snapshotContent(doc,svg?.chunks)
    const serialized=timing ? performance.now() : 0
    // A bulk insertion invalidates most tiles. Avoid parsing and diffing
    // both complete snapshots to discover the new object list.
    if(svg && svg.count>=2000) navigation.clear()
    const mixed=transformed && allTransformed && doc.objects.length>=1000 &&
      doc.objects.some(item=>item.type==="text" || item.type==="image")
    recordCheckpoint(snapshot,content,undefined,allTransformed,!!svg || mixed)
    if(stats && svg) stats.svg(svg.start,svg.prepared,started,validated,serialized,performance.now(),svg.frame,svg.chunks?.ms,svg.metrics)
    else if(stats?.release) Object.assign(stats.release,{validation:validated-started,serialization:serialized-validated,history:performance.now()-serialized})
  }
  function recordCheckpoint(snapshot:Snapshot,content:string,
    pair?:VertexCheckpoint|ColorCheckpoint,allTransformed=false,structural=false) {
    if (snapshot.content === content && snapshot.assets === doc.assets && session === snapshot.session) {
      if (version!==snapshot.version) publish(content,snapshot.version)
      return
    }
    revision++
    if (session===snapshot.session) snapshot.expected = {content,assets:doc.assets}
    undo.push(history.store(snapshot,pair,structural))
    if (snapshot.session!==session) history.leaveDocument()
    redo.length = 0
    trimHistory(undo,redo)
    const identity={}
    if (pair && !("changed" in pair)) trackColors(snapshot.version,identity,pair)
    const started=stats?.release ? performance.now() : 0
    publish(content,identity,pair && "changed" in pair ? {from:snapshot.version,indices:pair.changed} : undefined,
      allTransformed,snapshot.step?.multiply(-1),!!pair && "colors" in pair.next)
    if (stats?.release) stats.release.publish=performance.now()-started
  }
  const cameras = new WeakMap<object,Map<string,{zoom:number,pan:Point}>>()
  function switchScene(next:typeof doc, nextSession=session) {
    if (session!==nextSession || next.id!==doc.id) previewCache=undefined
    if (session!==nextSession || next.id!==doc.id || activePage(next)!==activePage(doc)) {
      const views = cameras.get(session) ?? new Map()
      views.set(activePage(doc),{zoom:camera.zoom,pan:new Point(camera.pan.x,camera.pan.y)})
      cameras.set(session,views)
      const view = cameras.get(nextSession)?.get(activePage(next))
      if (view) camera.set(view.zoom,view.pan)
      else if (session===nextSession || doc.book || next.book)
        camera.set(1,new Point(canvas.clientWidth/2,canvas.clientHeight/2))
      gradient.close()
      bitmap.close()
      paintKeys.close()
      autoKey.configure()
      timelineView = clipDraft = curveDraft = animatedText = undefined
      isolation = undefined
      discardRelease()
      navigation.clear()
      cachedAssets=[]
      spatial = snapVersion = undefined
      preview = marquee = undefined
      select()
      choose("move")
    }
    doc = next
    componentCache=undefined
    flags = undefined
    session = nextSession
  }
  function pageAction(action:PageAction,id:string,name?:string) {
    if (pointer!==undefined) return
    endText()
    if (!sharedReady()) return
    const next = changePage(doc,action,id,name)
    if (next===doc) return
    const previous = action==="open" ? undefined : save()
    switchScene(next)
    if (previous) commit(previous)
    else {
      revision++
      paths.retain(doc.objects)
      rasters.retain(doc.objects)
    }
    refresh()
  }
  function restore(state: Snapshot,vertices?:Checkpoint["vertices"],keepSelection=false,delta?:Point,repaint=false) {
    const next = vertices || repaint ? doc : parseDocument(state.content,state.assets)
    try {
      for (const asset of next.assets) cache.get(asset)
    } catch (error) {
      cache.retain(doc.assets)
      throw error
    }
    revision++
    if ((vertices || repaint) && keepSelection) {
      // Packed replay updates existing nodes in place. The selected
      // anchors and blocks are still valid, including their handles.
      hovered=undefined
      componentCache=undefined
    } else {
      switchScene(viewPage(next,state.page),state.session)
      isolation=state.isolation
      reconcileIsolation()
      cache.retain(doc.assets)
      select(vectors().find(s => s.id === state.active))
      const blockIds=new Set(state.blocks),whole=new Set(state.whole),keys=new Set(state.selected)
      for (const item of editable()) {
        if (item.type!=="vector") {
          if (blockIds.has(item.id)) blocks.add(item)
        } else if (whole.has(item.id)) {
          selectKnots(item)
        } else if (keys.size) {
          shapeKnots(item).forEach((n,i)=>{if (keys.has(pointKey(item,n,i))) selected.add(n)})
        }
      }
    }
    preview = marquee = undefined
    guides = {}
    publish(state.content,state.version,vertices,false,delta,repaint)
  }
  function cancel() {
    if (pointer === undefined) return
    autoPan.stop()
    batch?.end(false)
    batch=undefined
    movingCurves=undefined
    pointer = drag = finish = undefined
    blade=undefined
    guides = {}
    if (restoreFrame) { restoreFrame(); restoreFrame = undefined; refresh() }
    else if (!editing && before) restore(before)
    before=undefined
  }
  function visibleCorners(shapes:VectorObject[],zoom:number) {
    // Tiny overlapping grips would consume a drag anywhere inside a dense selection.
    return corners(shapes,selected,zoom,true,shapes.length>1 ? 8 : 0)
  }

  function pickedShapesFromPoints() {
    return vectors().filter(s => hasSelection(s,selected))
  }
  function pickedShapes() {
    return selected.size ? pickedShapesFromPoints() : active ? [active] : []
  }
  function parts() {
    return selected.size ? selectedParts(vectors(), selected) : pickedShapes()
  }
  function clonedItems(included:Set<Item>, originals=new Map<string,VectorObject>()) {
    const copies:Item[] = []
    const ids = new Map<string,string>()
    const descendants = new Set<Item>()
    const descendantsOfComponents=new Set<string>()
    for (const item of doc.objects) {
      const parent = item.parentId && ids.get(item.parentId)
      const part = item.type==="vector" ? (included.has(item) ? item : originals.get(item.id)) : undefined
      if (!part && !included.has(item)) continue
      if (item.parentId && descendantsOfComponents.has(item.parentId)) {
        descendantsOfComponents.add(item.id)
        continue
      }
      if (item.type==="group" && item.component) descendantsOfComponents.add(item.id)
      const copy = item.type==="vector" ? duplicateVector(part!) :
        item.type==="group" && item.component ? instanceOf(item,item.center,item.parentId) : {...item,id:newId()}
      if (parent) { copy.parentId=parent; descendants.add(copy) }
      ids.set(item.id,copy.id)
      copies.push(copy)
    }
    for (const copy of copies) if (copy.type==="group" && copy.maskId) copy.maskId=ids.get(copy.maskId)!
    return {copies,descendants}
  }
  function duplicate() {
    const originals = new Map(parts().map(s => [s.id, s]))
    const {copies,descendants}=clonedItems(subtree(doc.objects,blocks),originals)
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
      for (const item of added) item.parentId=frameAt(editable(),item.center)?.id ?? isolation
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
  const svgAdapter=svgImportAdapter(kit,fonts,canvas)
  let importing:AbortController|undefined
  // Prepare an independent page in cancellable tasks. Recheck the
  // destination after the last yield before publishing a single checkpoint.
  async function prepareVectorPage(source:typeof doc,frame:Awaited<ReturnType<typeof prepareFrame>>,
    chunks:ReturnType<typeof vectorChunks>,signal:AbortSignal){
    async function pause(){
      await new Promise(resolve=>setTimeout(resolve,0))
      signal.throwIfAborted()
    }
    const started=performance.now()
    const page=pageDocument(source,scenes(source),activePage(source))
    page.objects=fitGroups(orderFrames(page.objects))
    const validated=performance.now()
    if(validated-started>=6) await pause()
    const encoding=performance.now()
    const content=snapshotContent(page,chunks)
    const serialized=performance.now()
    if(serialized-encoding>=6) await pause()
    const index=sceneIndex(page.objects,frame.entries)
    if(performance.now()-serialized>=6) await pause()
    const progressive=frame.staged>=2048 ? importPasses(page.objects) : undefined
    await pause()
    return {page,validationMs:validated-started,serializeMs:serialized-encoding,content,index,progressive}
  }
  async function importSVG(source:ImportSource,mode:ImportTarget["kind"],point?:Point){
    if(!sharedReady() || previewing || comments.enabled){
      notify("Finish the current edit or preview first.","error")
      return false
    }
    const target:ImportTarget=mode==="open" ? {kind:"open"} : {
      kind:"place",pageId:activePage(doc),parentId:isolation,
      center:point ?? camera.toWorld(canvas.clientWidth/2,canvas.clientHeight/2)
    }
    const original={session,version}
    importing?.abort()
    const controller=importing=new AbortController()
    const stage=paths.stage()
    let shaders:ReturnType<typeof importShaders>|undefined
    const ui=importProgress(controller,source.kind==="file" ? source.file.name : "Clipboard")
    const cancel=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){e.preventDefault(); e.stopImmediatePropagation(); controller.abort()}
    }
    window.addEventListener("keydown",cancel,true)
    try {
      const start=stats ? performance.now() : 0
      const metrics=stats ? {warmups:0,warmMs:0,maxWarmMs:0,prefetched:0,batches:0,overlapped:0,waitWorkerMs:0,xmlMs:0,xmlChunks:0,maxXmlSliceMs:0} : undefined
      let delta:Point|undefined,sourceView:Rectangle|undefined
      if(currentSurface){
        shaders=importShaders(kit,currentSurface,metrics)
        controller.signal.addEventListener("abort",shaders.stop,{once:true})
      }
      let preloaded=0
      const result=await svgAdapter.prepare(source,{signal:controller.signal,limits:svgLimits,progress:ui.progress,metrics,
        stageVector(item,viewport){
          if(!delta || !sourceView){
            delta=(target.kind==="place" ? target.center : new Point()).subtract(viewport.center)
            const view=camera.visibleRect(canvas.clientWidth,canvas.clientHeight)
            sourceView=new Rectangle(view.x-delta.x,view.y-delta.y,view.width,view.height)
          }
          const path=stage.preload(item,delta,sourceView)
          if(path && ++preloaded>=128 && preloaded<=512 && item.appearance) shaders?.sample(item,path,false)
        }
      })
      if(result.status==="failed") throw Error(result.message)
      if(result.status!=="ready" || controller.signal.aborted) return false
      const plan=result.plan
      const prepared=stats ? performance.now() : 0
      if(plan.warnings.length){
        ui.close()
        if(!await reviewImport(plan.warnings,controller.signal)) return false
      }
      // Place only detached objects. Everything up to the final state check
      // can be discarded without changing history or the current document.
      const next=target.kind==="open" ? svgDocument(plan) : undefined
      const placed=target.kind==="place" ? placeArtwork(plan,doc,target.center) : undefined
      // Auto layout and component reconciliation can move new geometry.
      const offset=next ? 0 : doc.objects.length
      const stable=!!next || !doc.objects.some(item=>item.type==="frame" && item.layout ||
        item.type==="group" && (item.component || item.instanceOf))
      const chunks=stable && plan.objects.length>=500 && offset<=plan.objects.length &&
        (next?.book || !next && doc.book || plan.objects.some(item=>item.type==="group")) ?
        vectorChunks(plan.objects,activePage(next ?? doc)) : undefined
      const frame=plan.objects.length>=500 ? await prepareFrame(plan.objects,
        camera.visibleRect(canvas.clientWidth,canvas.clientHeight),stage,controller.signal,
        done=>ui.progress("frame",done,plan.objects.length),offset,chunks?.encode,
        plan.objects.length>=2048 ? shaders : undefined) : undefined
      shaders?.stop()
      // Pure vector pages have no existing component, typography or
      // layout dependencies. An empty legacy page can use the same path
      // on Paste without replacing its session, camera or timeline.
      const standalone=next ?? (placed && !offset && !doc.book && !doc.library && !isolation ?
        {...doc,objects:placed.items,assets:placed.assets} : undefined)
      const detached=standalone && frame && chunks && !standalone.assets.length &&
        standalone.objects.every(item=>item.type==="group" || item.type==="vector" || item.type==="frame")
        ? await prepareVectorPage(standalone,frame,chunks,controller.signal) : undefined
      ui.close()
      if(controller.signal.aborted) return false
      if(!sharedReady() || previewing || comments.enabled || session!==original.session || version!==original.version ||
        target.kind==="place" && (target.pageId!==activePage(doc) || target.parentId!==isolation))
        throw Error("Document changed. Import the SVG again.")
      const svg={start,prepared,count:plan.objects.length,frame,metrics,chunks,detached}
      if(next){
        for(const asset of next.assets) cache.get(asset)
        installFile(detached?.page ?? next,svg)
      } else if(placed && target.kind==="place"){
        const {items,roots,assets}=placed
        for(const asset of assets.slice(doc.assets.length)) cache.get(asset)
        const snapshot=save(true)
        if(detached) doc=detached.page
        else {
          reparent(editable(),roots,target.parentId)
          doc.assets=assets
          doc.objects=doc.objects.concat(items)
        }
        commit(snapshot,false,false,svg)
        if(!doc.objects.includes(roots[0])) return false
        select()
        for(const root of roots){
          if(root.type==="vector"){
            active=root
            for(const node of shapeKnots(root)) selected.add(node)
          } else blocks.add(root)
        }
        choose("move")
      }
      if(frame){
        if(stable) spatial=detached?.index ?? sceneIndex(doc.objects,frame.entries)
        stage.publish(stable ? version : undefined)
        if(frame.staged>=2048) passes=detached ? detached.progressive : importPasses(doc.objects)
      }
      return true
    } catch(error){
      if(controller.signal.aborted) return false
      cache.retain(doc.assets)
      notify(error instanceof Error ? error.message : "Could not import SVG.","error")
      return false
    } finally {
      if(shaders) controller.signal.removeEventListener("abort",shaders.stop)
      shaders?.stop()
      stage.dispose()
      ui.close()
      window.removeEventListener("keydown",cancel,true)
      if(importing===controller) importing=undefined
    }
  }
  canvas.addEventListener("dragover", e => {
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"
  })
  canvas.addEventListener("drop", e => {
    e.preventDefault()
    if (previewing || pointer !== undefined || !e.dataTransfer) return
    const source=transferSVG(e.dataTransfer)
    if(source){
      void importSVG(source,"place",camera.toWorld(e.clientX,e.clientY))
      return
    }
    endText()
    const files = imageFiles(e.dataTransfer)
    if (files.length) void insertImages(files, camera.toWorld(e.clientX, e.clientY))
  })
  window.addEventListener("paste", e => {
    if (previewing || comments.enabled) return
    if (editing || pointer !== undefined || !e.clipboardData || (e.target instanceof HTMLElement && e.target.closest("dialog,input,textarea,select,[contenteditable=true]"))) return
    const native=e.clipboardData.getData("application/x-magenta-frames")
    if (native?.startsWith('{"format":"magenta"') && native.length<=48_000_000) {
      e.preventDefault()
      const center=camera.toWorld(canvas.clientWidth/2,canvas.clientHeight/2)
      try {
        let {items,roots,assets,resources}=unpackFrames(native,doc,center)
        const link=e.clipboardData.getData("application/x-magenta-instance")
        const root=roots[0]
        if (link && roots.length===1 && root.type==="group") {
          const ref=JSON.parse(link)
          if (ref?.document===doc.id && definitions(doc).has(ref.source)) {
            root.instanceOf=ref.source
            items=[root]
            if (Array.isArray(ref.overrides)) root.overrides=ref.overrides.map((o:Override)=>({
              target:o.target,path:o.path,value:imageField(o.path) ? resources.get(String(o.value)) : o.value
            }))
          }
        }
        for (const asset of assets.slice(doc.assets.length)) cache.get(asset)
        const previous=save()
        doc.assets=assets
        for (const root of roots) root.parentId=isolation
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
        notify("Cannot paste this group or frame.","error")
      }
      return
    }
    const source=transferSVG(e.clipboardData)
    if(source){
      e.preventDefault()
      void importSVG(source,"place")
      return
    }
    const files = imageFiles(e.clipboardData)
    if(files.length){
      e.preventDefault()
      void insertImages(files,camera.toWorld(canvas.clientWidth/2,canvas.clientHeight/2))
    }
  })
  function staticPainter(items:Item[],plan?:ExportPlan) {
    const assets=new Map(doc.assets.map(asset=>[asset.id,asset]))
    const children=plan?.groups ?? childrenOf(items)
    return artworkPainter(kit,assets,children,cache,typography,paths,paint,item=>{
      const cached=booleanCache.get(item)
      return cached?.version===version ? cached.result : booleanResult(kit,item,children)
    },plan?.placements)
  }

  function maskedHit(group:GroupObject,p:Point) {
    const surface=kit.MakeSurface(1,1)
    if (!surface) return true
    try {
      const ctx=surface.getCanvas()
      ctx.clear(kit.TRANSPARENT)
      ctx.translate(.5,.5)
      ctx.scale(camera.zoom,camera.zoom)
      ctx.translate(-p.x,-p.y)
      const items=portableItems(doc,[...subtree(doc.objects,[group])],typography?.reflow)
      staticPainter(items)(ctx,items[0])
      const pixel=ctx.readPixels(0,0,{width:1,height:1,colorType:kit.ColorType.RGBA_8888,
        alphaType:kit.AlphaType.Unpremul,colorSpace:kit.ColorSpace.SRGB})
      return pixel?.[3]!==0
    } finally { surface.dispose() }
  }

  let displayedTime:number|undefined
  function prepareExport(name:string) {
    if (!fonts || pointer!==undefined || editing) throw Error("Finish the current edit before exporting.")
    return exportSession(kit,fonts,doc,layerSelection(),name,previewing ? displayedTime : undefined,
      previewing ? timelineView : undefined,canvas,sharedReady() && !previewing ? checkpoint : undefined)
  }
  function exportArtwork(target:ExportTarget,format:"svg"|"png"|"clipboard",scale=1) {
    if (pointer!==undefined || editing) throw Error("Finish the current edit before exporting.")
    const request={target,clipboard:format==="clipboard",time:previewing ? displayedTime : undefined,view:previewing ? timelineView : undefined}
    if (format==="svg") {
      if (!fonts) throw Error("Fonts are not available.")
      return new Blob([svgMarkup(doc,kit,fonts,request)],{type:"image/svg+xml"})
    }
    const plan=planExport(kit,doc,request,typography,format==="clipboard" ? undefined : fonts)
    const size=format==="clipboard" ? undefined : {...rasterSize(plan,scale),scale}
    try {return renderPNG(kit,plan,staticPainter(plan.items,plan),size)}
    finally {paths.retain(doc.objects)}
  }

  async function copyImage() {
    if (pointer!==undefined || editing) return
    const ids=[...pickedShapes(),...blocks].map(item=>item.id)
    if (!ids.length) { notify("Select objects to copy as PNG."); return }
    if (!navigator.clipboard?.write || typeof ClipboardItem==="undefined") {
      notify("Copy as PNG requires clipboard access over HTTPS or localhost.", "error")
      return
    }
    try {
      const png=exportArtwork({kind:"selection",ids},"clipboard")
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
    if ([...blocks].some(container)) {
      const selection=frameSelection(doc,[...blocks,...pickedShapes()])
      selection.objects=portableItems(doc,selection.objects,typography?.reflow).map(({links,...item})=>item)
      selection.assets=doc.assets
      pruneImages(selection)
      const content=serializeDocument(selection)
      e.preventDefault()
      e.clipboardData.setData("text/plain",fonts ? svgMarkup(selection,kit,fonts) : content)
      e.clipboardData.setData("application/x-magenta-frames",content)
      const block=[...blocks][0]
      if (blocks.size===1 && !selected.size && block.type==="group" && (block.component || block.instanceOf))
        e.clipboardData.setData("application/x-magenta-instance",JSON.stringify({document:doc.id,source:block.instanceOf ?? block.id,overrides:block.overrides}))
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
    const copied=parts()
    if (copied.some(hasGeometry)) {
      const selection=newDocument()
      selection.objects=copied.map(({parentId,links,...item})=>item)
      selection.assets=doc.assets
      pruneImages(selection)
      e.clipboardData.setData("application/x-magenta-frames",serializeDocument(selection))
    }
    const markup = copied.flatMap(s => {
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

  function bladeHits(start:Point,end:Point) {
    const area=bounds([start,end]).expanded(6/camera.zoom)
    const shapes=scoped(index().query(area)).filter(item=>item.type==="vector")
    return knifeHits(shapes,start,end,camera.zoom,(shape,p)=>{
      let id=shape.parentId
      while (id) {
        const frame=state().frames.get(id)
        if (frame?.clip && !contains(frame,p)) return false
        id=(frame ?? state().groups.get(id))?.parentId
      }
      return true
    })
  }

  function widthTargets(p:Point) {
    return visibleAt(nearby(p),p).filter(i=>i.type==="vector").reverse()
  }

  function knifeDown(start:Point) {
    blade={start,end:start,hits:bladeHits(start,start)}
    drag=(p,keys)=>{
      const end=keys.shiftKey ? start.add(snapDirection(p.subtract(start),Math.PI/4)) : p
      blade={start,end,hits:bladeHits(start,end)}
    }
    finish=()=>{
      const hits=blade!.hits
      blade=undefined
      if (!hits.length) return
      select(hits[0].shape)
      for (const n of cutPaths(hits)) selected.add(n)
      choose("move")
    }
  }

  let highlightedCorner:Anchor|undefined
  function highlightCorner(index:number) {
    const node=index<0 ? undefined : cornerSelection()[index]
    if (node!==highlightedCorner) { highlightedCorner=node; refresh() }
  }

  function primitiveSelection() {
    if (editing) return
    const key=previewing ? autoKey.selection() : undefined
    if (previewing && !key || !key && blocks.size) return
    const list=key ? [doc.objects.find(o=>o.id===key.id)] : pickedShapes()
    const source=list[0]
    if (list.length!==1 || source?.type!=="vector" || !inScope(source)) return
    const kind=primitiveKind(source)
    if (!kind) return
    const shape=key ? sampleObject(source,key.time).item : source
    if (shape.type==="vector") return {shape,source,kind,key}
  }

  function updatePrimitive(shape:VectorObject,spec:Primitive,basis:Basis,previous=shape.paths) {
    const all=selected.size>0
    shape.paths=generate(spec,basis,previous)
    shape.primitive=spec
    identifyParts(shape)
    select(shape)
    if (all) shapeKnots(shape).forEach(n=>selected.add(n))
  }

  function changePrimitive(field:Parameter|"length"|"angle",value:number) {
    if (!sharedReady() || !Number.isFinite(value)) return
    const current=primitiveSelection()
    if (!current) return
    const {shape,key,source}=current
    const spec=shape.primitive
    const basis=basisOf(shape)
    if (!spec || !basis) return
    if (field==="length" || field==="angle") {
      if (spec.kind!=="line") return
      const v=basis.x
      const angle=field==="angle" ? value*radians : Math.atan2(v.y,v.x)
      const length=field==="length" ? Math.min(1e6,Math.max(.01,value)) : v.length()
      const end=basis.origin.add(new Point(Math.cos(angle)*length,Math.sin(angle)*length))
      const n=source.paths[0].nodes[1]
      if (key) {
        const changes=(["x","y"] as const).map(axis=>({path:["node",n.id!,"p",axis],initial:n.p[axis],value:end[axis]}))
        animation.replace(source.id,recordChanges(animation.tracks(source.id),key.time,changes))
        key.select(source.id,changes[0].path)
      } else {
        const snapshot=save()
        n.p=end
        commit(snapshot)
      }
    } else {
      if (spec[field]===undefined) return
      value=clampParameter(field,value)
      if (key) {
        const path=["primitive",field]
        animation.replace(source.id,recordChanges(animation.tracks(source.id),key.time,
          [{path,initial:source.primitive![field]!,value}]))
        key.select(source.id,path)
      } else {
        const snapshot=save()
        updatePrimitive(shape,{...spec,[field]:value},basis)
        commit(snapshot)
      }
    }
    refresh()
  }

  function expandPrimitive() {
    const current=primitiveSelection()
    if (!current || previewing || !sharedReady()) return
    const {shape}=current
    const snapshot=save()
    shape.paths=shape.paths.map(path=>{
      const result=roundedPath(path)
      return {...result,nodes:result.nodes.map(({radius,smoothing,...n})=>n)}
    })
    if (current.kind==="rectangle") shape.primitive=primitive("path")
    else delete shape.primitive
    select(shape)
    shapeKnots(shape).forEach(n=>selected.add(n))
    choose("move")
    commit(snapshot)
    refresh()
  }

  function effectHandles(groups?:Map<string|undefined,Item[]>) {
    if (tool!=="move" || hand || previewing || editing || gradient.active || bitmap.active || blocks.size!==1 || selected.size) return
    const [group]=blocks
    if (group.type!=="group" || !group.vectorEffect || !inScope(group)) return
    if (group.id===hiddenMesh) return
    const members=groups?.get(group.id) ?? doc.objects.filter(i=>i.parentId===group.id)
    const overlay=effectOverlay(group,members,camera.zoom,undefined,meshPoint?.id===group.id ? meshPoint.index : undefined)
    if (!overlay) return
    function hit(p:Point) {
      const grip=blockHit(group,p,camera.zoom,true)
      return overlay?.hit(p,!grip || grip.type==="body")
    }
    return {group,overlay,members,hit}
  }

  function primitiveHandles() {
    if (tool!=="move" || hand || previewing || blocks.size || gradient.active || bitmap.active || !active?.primitive) return
    const shape=active
    if (selected.size && !shapeKnots(shape).every(n=>selected.has(n))) return
    const basis=basisOf(shape)
    if (!basis || !basis.x.length() || !basis.y.length()) return
    const spec=shape.primitive!
    return {shape,basis,spec,handles:grips(spec,basis,camera.zoom)}
  }

  function primitiveDrag(start:Point) {
    const target=primitiveHandles()
    if (!target) return
    const {shape,basis,spec,handles}=target
    const hit=handles.find(h=>h.p.distance(start)*camera.zoom<=6)
    if (!hit) return
    const original=shape.paths
    drag=p=>{
      const raw=hit.value(local(basis,p))
      if (!Number.isFinite(raw)) return
      const value=clampParameter(hit.key,raw)
      updatePrimitive(shape,{...spec,[hit.key]:value},basis,original)
    }
    return true
  }

  function cornerSelection() {
    if (previewing || editing || blocks.size) return []
    if (!selected.size && active && tool==="move")
      return corners([active],new Set(nodes(active)),1,false).map(h=>h.node)
    if (!selected.size) return []
    return corners(pickedShapesFromPoints(),selected,1,false).map(h=>h.node)
  }

  function changeCorner(field:CornerField,index:number,change:(value:number)=>number|null) {
    if (!sharedReady()) return
    const list=cornerSelection()
    if (!list.length) return
    const snapshot=save()
    list.forEach((node,i)=>{
      if (index!==-1 && index!==i) return
      const value=change(node[field] ?? 0)
      if (value!==null && Number.isFinite(value)) setCorner(node,field,value)
    })
    commit(snapshot)
    refresh()
  }

  function resetCorners() {
    if (!sharedReady()) return
    const snapshot=save()
    for (const node of cornerSelection()) {
      delete node.radius
      delete node.smoothing
    }
    commit(snapshot)
    refresh()
  }

  function pointActions() {
    if (previewing || editing || blocks.size || selected.size!==2) return
    const [a,b]=selected
    if (a instanceof Handle || b instanceof Handle) return
    const owners=pickedShapesFromPoints()
    if (!owners.length || owners.some(s=>s.parentId!==owners[0].parentId)) return
    const paths=owners.flatMap(s=>s.paths)
    const first=paths.find(p=>p.nodes.includes(a)),second=paths.find(p=>p.nodes.includes(b))
    if (!first || !second) return
    const ends=!first.closed && !second.closed &&
      (first.nodes[0]===a || first.nodes.at(-1)===a) && (second.nodes[0]===b || second.nodes.at(-1)===b)
    const gap=Math.abs(first.nodes.indexOf(a)-first.nodes.indexOf(b))
    const adjacent=first===second && (!first.closed || first.nodes.length>2) &&
      (gap===1 || first.closed && gap===first.nodes.length-1)
    if (ends || adjacent) return {ends,owners}
  }

  function pointAction(action:"joinEnds"|"weld") {
    if (pointer!==undefined || !sharedReady()) return
    const pair=pointActions()
    if (!pair || !pair.ends && action==="joinEnds") return
    const snapshot=save()
    if (!connect(pair.owners,selected,action==="weld")) return
    doc.objects=doc.objects.filter(s=>s.type!=="vector" || s.paths.length)
    for (const s of pair.owners) if (!s.width) s.fill=s.paths.some(p=>p.closed)
    active=pickedShapesFromPoints()[0]
    commit(snapshot)
    refresh()
  }

  function reverseSelected(path: Shape["paths"][number],shape:Shape) {
    const handles = knots(path).filter((n): n is Handle => n instanceof Handle && selected.has(n))
    reverse(path,shape)
    handles.forEach(n => selected.delete(n))
    handles.forEach(n => selected.add(handle(n.owner, n.side === "left" ? "right" : "left")))
  }

  function nudgeSelection(snapshot:Snapshot,delta:Point) {
    if (snapshot.selected.length || snapshot.whole.length+blocks.size<128 || active && !selected.size) return false
    const descendants=blocks.size ? subtree(doc.objects,blocks) : undefined
    const all=descendants ? doc.objects.every(item=>descendants.has(item) ||
      item.type==="vector" && hasSelection(item,selected)) : snapshot.whole.length===doc.objects.length
    const capture=history.vertices(doc,snapshot.content,all)
    if (!capture) return false
    // Whole paths move with their handles. Keep offsets relative and
    // visit children only once when both a frame and a child are selected.
    for (const n of selected) if (!(n instanceof Handle)) n.p=n.p.add(delta)
    if (descendants) for (const item of descendants) {
      if (item.type!=="vector") item.center=item.center.add(delta)
      else for (const node of nodes(item)) if (!selected.has(node)) node.p=node.p.add(delta)
    }
    const pair=capture()
    if (!pair || !pair.changed.length) commit(snapshot)
    else {
      const saved=takeKeyboard(snapshot,delta)
      snapshot.step=delta.multiply(-1)
      recordCheckpoint(snapshot,pair.content,pair)
      keyboardEdit(saved)
    }
    return true
  }

  function edit(shape: Shape, cmd: NonNullable<ReturnType<typeof binding>>) {
    const targets = selected.size ? [...selected] : shapeKnots(shape)
    if (cmd.action==="nudge") {
      translation(targets,targets.length===1 ? vectors() : [])(new Point(cmd.x,cmd.y))
      return
    }
    const owners = pickedShapes()
    const pathOwners=new Map<Shape["paths"][number],Shape>()
    for (const s of owners) for (const path of s.paths)
      if (!selected.size || knots(path).some(n=>selected.has(n))) pathOwners.set(path,s)
    const paths=pathOwners.keys()
    const end = endpoint()
    switch (cmd.action) {
      case "cycle": {
        blocks.clear()
        const all=vectors().flatMap(shapeKnots)
        const index = all.indexOf([...selected][0])
        selected.clear()
        selected.add(all[(index < 0 ? (cmd.step > 0 ? 0 : all.length - 1) : index + cmd.step + all.length) % all.length])
        active = pickedShapes()[0]
        break
      }
      case "transform":
        transformSelection(targets, cmd.code, cmd.backwards)
        if (cmd.code === "KeyR") break
        const chosen=new Set(targets)
        for (const [path,owner] of pathOwners) {
          if (path.closed && !owner.width && path.nodes.every(n=>chosen.has(n))) reverseSelected(path,owner)
        }
        break
      case "reverse":
        for (const [path,owner] of pathOwners) reverseSelected(path,owner)
        break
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
        const order=new Map(targets.map((n,i)=>[n,i]))
        for (const path of paths) {
          if (path.nodes.every(n=>order.has(n))) {path.nodes=[];continue}
          const local=knots(path).filter(n=>order.has(n)).sort((a,b)=>order.get(a)!-order.get(b)!)
          removePoints(path,new Set(local))
        }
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
    const pickFills = visible.some(item=>item.type==="frame") || (isolation && (state().groups.get(isolation)?.operation || state().groups.get(isolation)?.vectorEffect))
    for (let i=visible.length-1;i>=0;i--) {
      const item=visible[i]
      if (item.type==="frame") {
        const delta=p.subtract(blockCorners(item)[0].p).multiply(z)
        if (delta.y>=-22 && delta.y<0 && delta.x>=0 && delta.x<=(frames?.labelWidth(item) ?? 60))
          return {item,grip:{type:"body",axis:"center"} as const}
      }
      if (item.type !== "vector") {
        const grip = blockHit(item, p, z, false)
        if (grip && item.type==="group" && (item.maskId || item.operation || item.vectorEffect) && !maskedHit(item,p)) continue
        if (grip) return { item, grip }
      } else {
        if (shapeMarkerAt([item], p, 4/z) || item.paths.some(path => segmentAt(path,p,4/z))) return inspect ? {vector:item} : undefined
        if (item.paths.some(path=>path.widths)) for (const layer of layers(appearance(item))) {
          if (!(layer instanceof Stroke) || !layer.visible) continue
          const outline=profileOutline(kit,item,layer)
          try {if (outline?.contains(p.x,p.y)) return {vector:item}}
          finally {outline?.delete()}
        }
        if ((inspect || pickFills) && kit.Path && layers(appearance(item)).some(l=>l.kind==="fill" && l.visible)) {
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
      return inspectDistances(visibleItems(),owners,points,hit?.vector ?? hit?.item)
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
    const effect=effectHandles()?.hit(p)
    if (effect) {
      if (hovered) {hovered=undefined;refresh()}
      canvas.style.cursor=effect.cursor
      return
    }
    const grip=frameHit(targets(),p,camera.zoom)
    const hit = doc.objects.length && !grip && pickBlock(p)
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
    const control = keys.shiftKey ? null : grip
    const marker = control ? undefined : shapeMarkerAt(nearby(p).filter(s=>s.type==="vector"), p, 4 / camera.zoom)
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
      if (e.target.closest("#layers input, #layers select, #inspector input, #inspector select, #inspector textarea, dialog, [role=menu], #notifications, #appearance input, #appearance select")) return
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
    if (cmd?.action==="outline" && !previewing && effectSelection()?.effect) {
      e.preventDefault()
      if (!e.repeat) effectAction("expand")
      return
    }
    if (cmd?.action==="outline" && selectedBoolean()) {
      e.preventDefault()
      if (!e.repeat) booleanAction("flatten")
      return
    }
    if (cmd?.action==="outline" && primitiveSelection()) {
      e.preventDefault()
      if (!e.repeat) expandPrimitive()
      return
    }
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
      else if (isolation && tool==="move") exitGroup()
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
    if (cmd.action==="delete" && tool==="width") {
      if (active && inScope(active) && widthTool.selected) {
        const snapshot=save()
        if (widthTool.remove(active)) commit(snapshot)
        refresh()
      }
      return
    }
    if (cmd.action==="joinEnds" || cmd.action==="weld") pointAction(cmd.action)
    else if (cmd.action==="mask") {
      if (!e.repeat) maskAction(selectedMask() ? "release" : "create")
    } else if (cmd.action==="autoLayout") {
      if (!e.repeat) enableLayout()
    } else if (cmd.action==="component" || cmd.action==="detach") {
      if (!e.repeat) componentAction(cmd.action==="component" ? "create" : "detach")
    } else if (cmd.action==="group" || cmd.action==="wrapFrame" || cmd.action==="unframe") {
      groupSelection(cmd.action)
    } else if (cmd.action === "history") {
      const stack=cmd.redo ? redo : undo
      const entry=stack.at(-1)
      if (entry) {
        const current=save(true)
        const {expected,content,step,...state}=entry
        const local=expected && current.assets===expected.assets &&
          (current.content===expected.content || history.encode(current.content)===expected.content || current.content===history.decode(expected.content))
        const snapshot:Snapshot={...state,content:history.read(content)}
        let target = snapshot
        if (snapshot.session===session && expected) {
          if (!local) {
            try {
              const base={content:history.decode(expected.content),assets:expected.assets}
              target = {...snapshot,...mergeDrawing(base,current,snapshot,true),version:{}}
            } catch {
              notify("Cannot undo this edit without affecting a teammate’s changes.")
              return
            }
          }
          current.expected = {content:target.content,assets:target.assets}
        }
        stack.pop()
        const translation=local && step && snapshot.session===session &&
          current.selected.length===0 && snapshot.selected.length===0 &&
          current.whole.length===snapshot.whole.length && current.whole.every((id,i)=>id===snapshot.whole[i]) &&
          current.blocks.length===snapshot.blocks.length && current.blocks.every((id,i)=>id===snapshot.blocks[i])
          ? step : undefined
        const inverse=local && expected && snapshot.session===session ?
          {...current,step:translation?.multiply(-1),content:expected.content,expected:{content,assets:snapshot.assets}} : history.store(current)
        ;(cmd.redo ? undo : redo).push(inverse)
        trimHistory(undo,redo)
        const repaint=!!local && expected && snapshot.session===session && snapshot.assets===current.assets &&
          typeof content!=="string" && "colors" in content && typeof expected.content!=="string" &&
          "colors" in expected.content && replayColors(doc,expected.content,content)
        const indices:number[]=[]
        const replay=!!local && expected && snapshot.session===session && snapshot.assets===current.assets &&
          restoreVertices(doc,expected.content,content,indices,!!step)
        if (replay && step && doc.book) fitGroups(doc.objects)
        const saved=takeKeyboard(current,translation)
        restore(target,replay ? {from:version,indices} : undefined,
          (!!translation || !!repaint && !current.selected.length && !snapshot.selected.length &&
            !current.whole.length && !snapshot.whole.length && !current.blocks.length && !snapshot.blocks.length) &&
          current.active===snapshot.active && current.isolation===snapshot.isolation && current.page===snapshot.page,translation,!!repaint)
        keyboardEdit(saved)
      }
    } else if (cmd.action === "enter") {
      const block = singleBlock()
      if (blocks.size===1 && [...blocks][0].type==="group") enterGroup([...blocks][0].id)
      else if (block?.type === "text") beginText(block,save())
      else if (tool === "pen") { select(); preview = undefined }

    } else if (cmd.action === "all") {
      select()
      for (const obj of editable()) {
        if (obj.parentId!==isolation) continue
        if (obj.type !== "vector") blocks.add(obj)
        else {
          active ??= obj
          selectKnots(obj)
        }
      }
    } else if (active || blocks.size) {
      const snapshot = save(true)
      if (cmd.action==="nudge" && nudgeSelection(snapshot,new Point(cmd.x,cmd.y))) {
        refresh()
        return
      }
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
      if (cmd.action==="nudge") keyboardEdit(undefined)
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
  let frameCache:{version:object,revision:number,points:Anchor[]}|undefined
  function targets() {
    // All callers only need the gizmo bounds. Keep the actual anchors
    // for small selections, especially the two-point line hit test.
    if (!blocks.size && selected.size>=1024 && pointer===undefined) {
      if (frameCache?.version!==version || frameCache.revision!==selectionRevision) {
        const box=bounds(Array.from(selected,n=>n.p))
        frameCache={version,revision:selectionRevision,points:[box.a,box.b,box.c,box.d].map(p=>({p}))}
      }
      return frameCache.points
    }
    return singleBlock() ? [] : [...selected, ...[...blocks].flatMap(blockCorners)]
  }
  function resizeTargets(item?: Block): ResizeSnap {
    const view = camera.visibleRect(canvas.clientWidth,canvas.clientHeight)
    const {resolver,gaps} = movementSnap(visibleItems(),item ? [item] : blocks,selected,view,undefined,undefined,index().query(view))
    addGuides(resolver,parentGrids())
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
  function previewBlock(item:Block,start:Point,snap?:ResizeSnap,after?:()=>void):Drag {
    startBatch()
    const layer=batch
    const next=layer ? {...item} : item
    const transform=blockDrag(next,start,camera.zoom,snap)
    return (p,keys)=>{
      transform(p,keys)
      if (layer) layer.block(item,next,()=>{
        Object.assign(item,next)
        after?.()
      })
      else after?.()
    }
  }

  function resizeText(item: TextObject, start: Point, axis: string) {
    const initial = { ...item, fixedHeight: item.fixedHeight, column: item.column }
    const { center, rotation, width, height, size, runs, column, fixedHeight } = initial
    const sx = axis.includes("w") ? -1 : axis.includes("e") ? 1 : 0
    const sy = axis.includes("n") ? -1 : axis.includes("s") ? 1 : 0
    if (editing) restoreFrame = () => Object.assign(item,initial)
    const snap = resizeTargets(item)
    if (sx && sy && !fixedHeight) {
      const scaleType=previewBlock(item,start,snap,()=>{
        const factor = item.width/width
        scaleText(item,size,runs,factor)
        item.column = column ? column*factor : undefined
        typography!.reflow(item,blockCorners(item)[0].p)
      })
      drag=(p,keys)=>{
        guides={}
        scaleType(p.distance(start)*camera.zoom<2 ? start : p,{...keys,shiftKey:true})
      }
      return
    }
    drag = (p, keys) => {
      Object.assign(item,initial)
      guides = {}
      if (p.distance(start)*camera.zoom < 2) return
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
    // A cut creates coincident ends. Let the first drag separate them
    // instead of grabbing the zero-size selection frame.
    if (!blocks.size && previous.length>=2 && !e.shiftKey && !e.altKey) {
      const hit=markerAt(previous,start,4/z)
      if (hit && !(hit instanceof Handle) && previous.some(n=>n!==hit && n.p.equals(hit.p))) {
        for (const shape of ordered) {
          const ends=shape.paths.flatMap(path=>path.closed ? [] : [path.nodes[0],path.nodes.at(-1)!])
          if (!ends.includes(hit) || !ends.some(n=>n!==hit && selected.has(n) && n.p.equals(hit.p))) continue
          select(shape)
          selected.add(hit)
          beginMove(start,e)
          return
        }
      }
    }
    const groupFrame = groupBlocks(blocks)
    const points = singleBlock() ? [] : [...previous, ...groupFrame.points]
    const grip = frameHit(points, start, z)
    const control = e.shiftKey && (!blocks.size || grip?.type === "body" ||
      markerAt(previous, start, 4 / z)) ? null : grip
    if (selected.size && !blocks.size && (!control || control.type==="body" || pickedShapesFromPoints().length===1)) {
      drag = liveRoundDrag(visibleCorners(pickedShapesFromPoints(),z), start, selected, z)
      if (drag) return
    }
    if (control && control.type !== "body") {
      const skew = e.ctrlKey || e.metaKey
      startBatch()
      const transform = frameDrag(points,start,z,skew,skew || control.type==="rotate" || noSnapTargets() ? undefined : resizeTargets(),batch?.transform)!
      const follow=followFrames(doc.objects,blocks)
      const resolve=()=>{ groupFrame.apply(); follow() }
      if (batch) {
        drag=(p,keys)=>{transform(p,keys);finish=resolve}
      } else drag = (p, keys) => { transform(p, keys); resolve() }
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
        else if (item.type==="group" || item.type==="frame" && hit.grip.type==="rotate") {
          drag=previewBlock(item,start,hit.grip.type==="rotate" ? undefined : resizeTargets(item),followFrames(doc.objects,blocks))
        } else if (item.type==="frame" && (item.layout || item.sizing || doc.objects.some(child=>child.parentId===item.id))) {
          const transform=blockDrag(item,start,z,resizeTargets(item))
          const follow=constrainFrame(doc.objects,item,typography?.reflow)
          const {width,height}=item,initial=sizing(item)
          drag=(p,keys)=>{
            transform(p,keys)
            if (item.layout || item.sizing) {
              item.sizing={x:item.width===width?initial.x:"fixed",y:item.height===height?initial.y:"fixed"}
            }
            follow(keys.metaKey || keys.ctrlKey)
            if (item.layout) arrange(doc.objects,typography?.reflow)
          }
        } else drag = previewBlock(item,start,hit.grip.type==="rotate" ? undefined : resizeTargets(item))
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
    const marker = shapeMarkerAt(ordered.slice().reverse(),start,4/z)
    let edge:ReturnType<typeof segmentAt>
    if (!marker) outer: for (const shape of ordered) for (const path of shape.paths) {
      edge=segmentAt(path,start,4/z)
      if (edge) break outer
    }
    const group = marker ? [marker] : edge ? edgeKnots(edge.a, edge.b) : []
    const included = group.length > 0 && group.every(n => selected.has(n))
    if (edge?.curved && included && !e.shiftKey) {
      const sources=pickedShapesFromPoints()
      const pull = curvePull(sources, selected, edge)
      if (pull && pull.count > 1) {
        movingCurves=new Set(sources)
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
        const candidates=scoped(index().query(marquee))
        for (const item of candidates) {
          if (item.type !== "vector" && blockCorners(item).every(n => marquee!.contains(n.p))) blocks.add(item)
        }
        for (const item of visibleAt(candidates,start)) {
          if (item.type==="vector") selectKnots(item,marquee)
        }
        simplifySelection()
        active = vectors().find(item=>hasSelection(item,selected))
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
      movingCurves=new Set(pickedShapesFromPoints())
      const pull = curvePull([...movingCurves], new Set(group), edge)!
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
    // Capture a heavy selection on pointerdown instead of first drawing
    // every effect to the screen and repeating that work on first motion.
    if (!e.altKey && !e.ctrlKey && !e.metaKey && (blocks.size>1 || selected.size>=1024)) startBatch()
    // During a point drag only its owning curves can change. Other paths
    // remain valid at the committed version throughout the gesture.
    if (!batch && !blocks.size && !e.altKey && !e.ctrlKey && !e.metaKey)
      movingCurves=new Set(pickedShapesFromPoints())
    let update: ReturnType<typeof translation> | undefined
    let movement:ReturnType<typeof movementSnap>|undefined
    let placements: { item: Block, center: Point }[] = []
    drag = (p, keys) => {
      const raw = p.subtract(start)
      if (!update) {
        if (raw.length() * camera.zoom <= 4) return
        if (e.altKey) duplicate()
        else if (!blocks.size && (e.ctrlKey || e.metaKey)) extrude(vectors(), selected)
        if (!batch && !e.ctrlKey && !e.metaKey) startBatch()
        if (!noSnapTargets()) {
          const view=camera.visibleRect(canvas.clientWidth,canvas.clientHeight)
          movement = movementSnap(visibleItems(),blocks,selected,view,undefined,undefined,
            e.altKey || e.ctrlKey || e.metaKey ? undefined : index().query(view))
          addGuides(movement.resolver,parentGrids())
        }
        if (batch) {
          // Whole contours translate by their anchors. Tangents are relative.
          const members=batch.members
          update=delta=>{
            for (const item of members) {
              if (item.type!=="vector") item.center=item.center.add(delta)
              else for (const path of item.paths) for (const n of path.nodes) n.p=n.p.add(delta)
            }
          }
        } else {
          const included=state().hidden.size ? subtree(doc.objects,blocks) : movement!.included
          const moving=[...new Set([...selected,...[...included].flatMap(item=>item.type==="vector" ? shapeKnots(item) : [])])]
          placements=[...included].flatMap(item=>item.type==="vector" ? [] : [{item,center:item.center}])
          update = translation(moving, vectors())
        }
      }
      const constrained = keys.shiftKey && !movement?.handlesOnly ? snapDirection(raw, Math.PI / 4) : raw
      const result = movement?.snap(constrained,keys,camera.zoom) ?? {delta:constrained,guides:{}}
      guides = result.guides
      const delta = result.delta
      for (const { item, center } of placements) item.center = center.add(delta)
      const apply=update
      if (batch) batch.move(delta,()=>apply(delta))
      else update(delta, !e.altKey && keys.altKey, keys.shiftKey)
    }
    finish = () => {
      if (!update) click?.()
      else {
        if (!state().frames.size && !state().groups.size) return
        const roots=[...blocks,...pickedShapesFromPoints().filter(s=>nodes(s).every(n=>selected.has(n)))]
        reparent(editable(),roots,isolation)
        for (const parent of new Set(roots.map(layoutParent))) {
          if (parent) doc.objects=sortLayout(doc.objects,parent)
        }
      }
    }
  }

  function pull(node: Anchor, start: Point, side?: "left" | "right") {
    if (active) movingCurves=new Set([active])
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
    const hit = shapeMarkerAt(nearby(start).filter(s=>s.type==="vector"), start, 3 / camera.zoom)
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
          closeWidths(path)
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
      shape.parentId=frameAt(editable(),start)?.id ?? isolation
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
    const group=[...blocks].find(item=>item.type==="group" && blockHit(item,p,camera.zoom,false))
    if (group) {enterGroup(group.id);return}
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
    const hit = shapeMarkerAt([active], p, 4 / camera.zoom)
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

  const autoKey = autoKeyController(kit,camera,canvas,refresh,(id,time,changes,added)=>{
    if (!added) return animation.replace(id,recordChanges(animation.tracks(id),time,changes))
    const item=target(id)
    if (item.type!=="vector") return
    const path=item.paths[added.index]
    if (!path || path.widths?.some(p=>p.at===added.point.at) || (path.widths?.length ?? 0)>=1024) return
    const point={...added.point,...widthAt(path.widths ?? [],added.point.at,path.closed)}
    const widths=[...path.widths ?? [],point].sort((a,b)=>a.at-b.at)
    const paths=item.paths.map(p=>p===path ? {...p,widths} : p)
    const tracks=recordChanges(animation.tracks(id),time,changes.map(c=>({
      ...c,initial:c.path[2]==="left" ? point.left : c.path[2]==="right" ? point.right : point.at
    })))
    const validated=validateTracks({...item,paths},tracks,doc.assets.map(a=>a.id))
    const previous=save()
    path.widths=widths
    if (validated.length) item.tracks=validated
    commit(previous)
    refresh()
  },typography || undefined)
  function down(e: PointerEvent) {
    discardRelease()
    if (previewing) return (!autoKey.selection()?.width && paintKeys.down(e,autoKey.matrix())) || autoKey.down(e)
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
    const handles=effectHandles()
    const grip=handles?.hit(world(e))
    if (!grip && isolation && tool==="move" && !bitmap.active && !gradient.active) {
      const current=state().groups.get(isolation)
      const p=world(e), single=singleBlock()
      const grip=single ? blockHit(single,p,camera.zoom,true) : frameHit(targets(),p,camera.zoom)
      if (current && !grip && !blockHit(current,p,camera.zoom,false)) {exitGroup();return true}
    }
    press = new Point(e.clientX, e.clientY)
    live = e
    // Commit focused appearance fields before starting a separate canvas gesture.
    canvas.focus({ preventScroll: true })
    pointer = e.pointerId
    canvas.setPointerCapture(pointer)
    before = save(true)
    const raw = last = world(e)
    preview = undefined
    if (tool!=="move" && tool!=="brush" && tool!=="knife" && tool!=="width") drawingReferences()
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
    if (handles && grip) {
      if (grip.index!==undefined) meshPoint={id:handles.group.id,index:grip.index}
      drag=(p,event)=>{
        handles.group.vectorEffect=grip.move(p,event.shiftKey,event.altKey)
        fitGroupBounds(handles.group,handles.members)
      }
      refresh()
      return true
    }
    if (primitiveDrag(raw)) {refresh();return true}
    if (tool==="width") {
      drag=widthTool.down(active && inScope(active) ? active : undefined,widthTargets(raw),raw,camera.zoom,select)
    } else if (tool==="knife") knifeDown(raw)
    else if (tool==="frame") createFrame(raw)
    else if (tool === "text") createText(raw)
    else if (tool === "move") move(raw, e)
    else if (tool === "pen") penDown(raw, e.shiftKey, e)
    else {
      const start = tool === "brush" ? raw : magnet(raw, e)
      const shape = vector({ paths: [], fill: tool !== "brush" })
      shape.parentId=frameAt(editable(),start)?.id ?? isolation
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
      } else if (tool==="ellipse" || tool==="polygon" || tool==="star" || tool==="line" || tool==="arrow") {
        const spec=primitive(tool)
        const linear=tool==="line" || tool==="arrow"
        shape.primitive=spec
        if (tool==="line") {shape.fill=false;shape.width=2}
        drag=(p,event)=>{
          let d=magnet(p,event).subtract(start)
          if (event.shiftKey) {
            if (linear) d=snapDirection(d,Math.PI/4)
            else {
              const size=Math.max(Math.abs(d.x),Math.abs(d.y))
              d=new Point(size*(Math.sign(d.x)||1),size*(Math.sign(d.y)||1))
            }
          }
          if (d.length()*camera.zoom<=4 || !linear && (!d.x || !d.y)) {shape.paths=[];return}
          shape.paths=drawPrimitive(spec,event.altKey ? start.subtract(d) : start,start.add(d))
        }
        finish=()=>{
          if (!shape.paths.length) {doc.objects.pop();select();return}
          choose("move")
        }
      } else {
        drag = (p, event) => {
          if (!shape.paths.length && raw.distance(p) * camera.zoom <= 4) return
          const path = box(start, magnet(p, event), false, event.shiftKey, event.altKey)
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
    if (tool!=="brush" && tool!=="knife" && tool!=="width") drawingReferences()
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
    const transformed=!!batch
    const transformStart=stats && transformed ? performance.now() : 0
    const translateAll=batch?.moving && batch.members.size===doc.objects.length
    const capture=batch && before && before.version===version && before.assets===doc.assets
      ? history.vertices(doc,before.content,translateAll) : undefined
    const reuse=batch && batch.members.size>=128 && doc.objects.length>=200 && !comments.highlighted.size
      ? batch.takePreview() : undefined
    batch?.end(true)
    batch=undefined
    finish?.()
    movingCurves=undefined
    pointer = drag = finish = undefined
    blade=undefined
    guides = {}
    cursorPosition=new Point(e.clientX,e.clientY)
    altHeld=!!e.altKey
    restoreFrame = undefined
    if (!editing && before) {
      const pair=capture?.()
      if (stats && transformed && !pair) stats.release={geometry:performance.now()-transformStart,validation:0,serialization:0,history:0,publish:0,text:0,atlas:0,slices:0}
      if (pair) recordCheckpoint(before,pair.content,pair)
      else commit(before,transformed,reuse?.whole)
    } else publish()
    if (reuse) {
      if (before && version!==before.version && before.session===session) released=reuse
      else reuse.bitmap.delete()
    }
    before=undefined
    refresh()
  }, true)
  window.addEventListener("pointercancel", e => {
    if (pointer === e.pointerId) cancel()
  }, true)

  let linkedPaint:Paint|undefined,linkedLayer:Fill|undefined
  function solidFill(){
    if(!plainFill){
      plainFill=new kit.Paint()
      plainFill.setAntiAlias(true)
      plainFill.setColor(ink)
    }
    return plainFill
  }
  function drawItem(ctx:Canvas,shape:Item,assets:Map<string,ImageAsset>,interactive:boolean,children:()=>void,source:Item=shape,maskedOutlines?:VectorObject[],artworkOnly=false,tile=false) {
    if (shape.type==="group") {children();return}
    if (shape.type==="frame") {
      drawContainer(kit,ctx,paint,shape,children,interactive ? frames?.preview(shape) : undefined)
      if (interactive && !maskedOutlines && showGrids && shape.grids) drawGrids(kit,ctx,paint,shape,camera.zoom)
      return
    }
    const started=stats?.frame ? performance.now() : 0
    if (shape.type === "text") {
      const z = camera.zoom
      typography!.draw(ctx, interactive ? controls!.preview(shape) : shape, z, interactive && editing?.item === shape ? controls!.input : undefined)
      stats?.record("text",started)
      return
    }
    if (shape.type === "image") {
      drawImage(kit, ctx, shape, cache.get(assets.get(shape.assetId)!))
      stats?.record("image",started)
      return
    }
    if (!shape.paths.length) return
    // Transform-only samples share the source contours. Animated nodes
    // and live drags require a geometry check even on the same revision.
    const stable=source.type==="vector" && source.paths===shape.paths &&
      (pointer===undefined || !!movingCurves && !movingCurves.has(source))
    const previewStack=interactive ? inspector?.preview.get(shape) : undefined
    const outlined=!artworkOnly && interactive && !hand && tool!=="hand" &&
      (shape===active || selected.size>0 && (movingCurves ? movingCurves.has(shape) : hasSelection(shape,selected)))
    const rect=!previewStack && plainRect(shape)
    const path=rect ? undefined : paths.get(shape,stable ? version : undefined)
    if (!rect && !path) return
    const single=!previewStack && shape.links && shape.appearance?.items.length===1 && shape.appearance.items[0]
    if (single instanceof Fill && single.visible && single.blendMode==="normal" && single.paint.kind==="solid") {
      if (!linkedPaint) {
        linkedPaint=new kit.Paint()
        linkedPaint.setAntiAlias(true)
      }
      if (linkedLayer!==single) {
        const color=colorOf(single)
        linkedPaint.setColor(kit.Color(...color.toArray()))
        if (single.opacity!==1) linkedPaint.setAlphaf(color.alpha*single.opacity)
        linkedLayer=single
      }
      ctx.drawPath(path!,linkedPaint)
    } else if (!previewStack && shape.fill && !shape.appearance) {
      const fill=solidFill()
      if (rect) ctx.drawRect(rect,fill)
      else ctx.drawPath(path!,fill)
    } else {
      const stack = previewStack ?? appearance(shape)
      const cacheStroke=source.type==="vector" && source.paths===shape.paths && !previewStack &&
        shape.appearance===source.appearance && shape.paths.some(p=>p.widths?.length)
      const render=(target:Canvas)=>paintLayers(kit,target,paint,path!,shape,stack,assets,cache,cacheStroke ? paths : undefined)
      if (!interactive || previewStack || maskedOutlines || pointer!==undefined && !batch ||
          tile || !shape.appearance || !rasters.draw(ctx,shape,stack,assets,render,stable ? version : undefined)) render(ctx)
    }
    if (stats?.frame) {
      const stack=previewStack ?? shape.appearance
      stats.record(stack?.items.some(i=>i.kind==="effect" && i.visible) ? "filtered" : "vector",started)
    }
    if (outlined && maskedOutlines) maskedOutlines.push(shape)
    else if (outlined) {
      if (!selectionStroke) {
        selectionStroke=new kit.Paint()
        selectionStroke.setAntiAlias(true)
        selectionStroke.setStyle(kit.PaintStyle.Stroke)
        selectionStroke.setColor(pink)
      }
      if (strokeZoom!==camera.zoom) {
        strokeZoom=camera.zoom
        selectionStroke.setStrokeWidth(1/strokeZoom)
      }
      if (rect) ctx.drawRect(rect,selectionStroke)
      else ctx.drawPath(path!,selectionStroke)
    }
  }

  function styleUsage() {
    const usage=new Map<string,string[]>()
    for (const page of scenes(doc)) for (const [index,item] of page.objects.entries()) {
      if (!item.links) continue
      const label=page.name+" / "+layerName(item)+" · #"+(index+1)
      for (const id of new Set(item.links.map(link=>link.styleId))) {
        if (!usage.has(id)) usage.set(id,[])
        usage.get(id)!.push(label)
      }
    }
    return usage
  }

  function styleSelection() {
    const items=previewing || editing ? [] : [...blocks,...pickedShapes()].filter(inScope)
    return {documentId:doc.id,library:doc.library,items,fields:styleFields(items),disabled:previewing || !!editing}
  }

  function styleAction(cmd:StyleAction) {
    if (!sharedReady() || previewing) return false
    const before=save(true)
    try {
      const colors=changeColors(doc,cmd,before.content,history.colors(before.content))
      if (colors) {
        componentCache=undefined
        recordCheckpoint(before,colors.content,colors)
        refresh()
        return true
      }
      const changed=editStyles(doc,styleSelection().items,cmd,typography?.reflow)
      if (changed) for (const page of scenes(doc)) {
        if (page.id===activePage(doc) || !page.objects.some(i=>changed.has(i))) continue
        page.objects=fitGroups(page.objects)
        if (arrange(page.objects,typography?.reflow)) page.objects=fitGroups(page.objects)
        for (const i of page.objects) if (changed.has(i)) pruneTracks(i)
      }
      validateLibrary(doc)
      commit(before)
      refresh()
      return true
    } catch (error) {
      restore(before)
      notify(error instanceof Error ? error.message : "Could not apply style.","error")
      refresh()
      return false
    }
  }

  function layoutParent(item:Item) {
    if (!item.parentId) return
    const parent=state().frames.get(item.parentId)
    return parent?.layout ? parent : undefined
  }

  function layoutSelection() {
    if (previewing || editing) return
    const items=[...blocks,...pickedShapes()]
    if (!items.length || items.some(i=>!inScope(i))) return
    const first=items[0]
    const frame=items.length===1 && first.type==="frame" ? first : undefined
    const fill=items.every(i=>!!layoutParent(i))
    const hug=items.every(i=>i.type==="text" || i.type==="frame" && !!i.layout)
    const common=(axis:Axis)=>{
      const mode=sizing(first)[axis]
      return items.every(i=>sizing(i)[axis]===mode) ? mode : undefined
    }
    return {items,frame,fill,hug,x:common("x"),y:common("y")}
  }

  function enableLayout() {
    if (!sharedReady()) return
    const selection=layoutSelection()
    if (!selection || selection.frame?.layout) return
    const before=save()
    const frame=selection.frame ?? wrapFrame()
    if (frame?.type!=="frame") return
    const children=doc.objects.filter(i=>i.parentId===frame.id)
    const centers=children.map(i=>bounds(extent(i)).center.rotate(-frame.rotation))
    const spread=centers.length>1 ? bounds(centers) : undefined
    const direction=spread && spread.height>spread.width ? "vertical" : "horizontal"
    frame.layout={direction,gap:8,left:0,right:0,top:0,bottom:0,alignX:0,alignY:0}
    if (!selection.frame) frame.sizing={x:"hug",y:"hug"}
    doc.objects=sortLayout(doc.objects,frame)
    commit(before)
    openProperties?.()
    refresh()
  }

  function changeLayout(patch:Partial<Layout>|null) {
    if (!sharedReady()) return
    const frame=layoutSelection()?.frame
    if (!frame?.layout) return
    const before=save()
    if (!patch) {
      delete frame.layout
      if (frame.sizing) for (const axis of axes) if (frame.sizing[axis]==="hug")
        frame.sizing={...frame.sizing,[axis]:"fixed"}
      if (frame.sizing?.x==="fixed" && frame.sizing.y==="fixed") delete frame.sizing
      for (const child of doc.objects) if (child.parentId===frame.id && child.sizing) {
        for (const axis of axes) if (child.sizing[axis]==="fill") child.sizing={...child.sizing,[axis]:"fixed"}
        if (child.sizing.x==="fixed" && child.sizing.y==="fixed") delete child.sizing
      }
    } else {
      const layout={...frame.layout,...patch}
      if (!validLayout(layout)) return
      frame.layout=layout
    }
    commit(before)
    refresh()
  }

  function changeSizing(axis:Axis,mode:SizeMode) {
    if (!sharedReady()) return
    const current=layoutSelection()
    if (!current || (!current.fill && !current.frame?.layout) ||
        (mode==="hug" && !current.hug) || (mode==="fill" && !current.fill)) return
    const before=save()
    for (const item of current.items) {
      const parent=layoutParent(item)
      if (mode==="fill" && parent && sizing(parent)[axis]==="hug")
        parent.sizing={...sizing(parent),[axis]:"fixed"}
      if (mode==="hug" && item.type==="frame") {
        for (const child of doc.objects) if (child.parentId===item.id && sizing(child)[axis]==="fill")
          child.sizing={...sizing(child),[axis]:"fixed"}
      }
      item.sizing={...sizing(item),[axis]:mode}
      if (item.type==="text") {
        if (axis==="x" && mode==="hug") item.sizing.y="hug"
        if (axis==="y" && mode!=="hug" && item.sizing.x==="hug") item.sizing.x="fixed"
        item.column=item.sizing.x==="hug" ? undefined : item.width
        item.fixedHeight=item.sizing.y==="hug" ? undefined : item.height
        typography?.reflow(item)
      }
    }
    commit(before)
    refresh()
  }

  function constraintSelection() {
    if (editing || previewing) return
    const items=[...blocks,...pickedShapes()]
    if (!items.length || items.some(i=>layoutParent(i) || !i.parentId || state().groups.has(i.parentId) || !inScope(i))) return
    function common(axis:Axis) {
      const values=new Set(items.map(i=>i.constraints?.[axis] ?? "start"))
      return values.size===1 ? [...values][0] : undefined
    }
    return {items,x:common("x"),y:common("y")}
  }

  function changeConstraint(axis:Axis,mode:Constraint) {
    if (pointer!==undefined || !modes.includes(mode) || !sharedReady()) return
    const selection=constraintSelection()
    if (!selection || selection[axis]===mode) return
    const before=save()
    for (const item of selection.items) {
      const next={x:"start",y:"start",...item.constraints,[axis]:mode} as const
      if (next.x==="start" && next.y==="start") delete item.constraints
      else item.constraints=next
    }
    commit(before)
    refresh()
  }

  function propertyTarget() {
    if (editing) return
    if (previewing) {
      const current=autoKey.selection()
      const item=current && doc.objects.find(o=>o.id===current.id)
      if (!current || !item || !state().editable(item)) return
      const {pose,heading}=sampleObject(item,current.time)
      const values={x:pose.x,y:pose.y,width:pose.scaleX*100,height:pose.scaleY*100,
        rotation:(pose.rotation-heading)/radians}
      return {values,animated:true as const,relative:false,count:1}
    }
    const roots=[...blocks,...pickedShapes()].filter(inScope)
    const selection=properties(doc.objects,roots,selected,typography?.reflow)
    if (!selection) return
    return {...selection,animated:false as const}
  }

  function selectionProperties() {
    const target=propertyTarget()
    if (!target) return
    const {values,animated,relative,count}=target
    return {values,animated,relative,count}
  }

  function changeProperty(field:Field,value:number,linked=false) {
    if (!sharedReady()) return
    const selection=propertyTarget()
    if (!selection || !Number.isFinite(value) || value===selection.values[field]) return
    if (!selection.animated) {
      const before=save()
      if (field==="width" || field==="height") {
        const item=layoutSelection()?.items[0]
        if (selection.count===1 && item?.sizing) {
          item.sizing=linked ? {x:"fixed",y:"fixed"} : {...item.sizing,[field==="width"?"x":"y"]:"fixed"}
        }
      }
      selection.change(field,value,linked)
      commit(before)
    } else {
      const current=autoKey.selection()
      if (!current) return
      const channel={x:"x",y:"y",width:"scaleX",height:"scaleY",rotation:"rotation"} as const
      const fields=[field]
      const values={...selection.values,[field]:value}
      if (linked && (field==="width" || field==="height") && selection.values[field]) {
        const other=field==="width" ? "height" : "width"
        values[other]*=value/selection.values[field]
        fields.push(other)
      }
      const changes=fields.map(key=>({
        path:["transform",channel[key]],initial:initialPose[channel[key]],
        value:values[key]*(key==="rotation" ? radians : key==="width" || key==="height" ? 0.01 : 1)
      }))
      animation.replace(current.id,recordChanges(animation.tracks(current.id),current.time,changes))
      current.select(current.id,changes[0].path)
    }
    refresh()
  }

  function alignSelection(axis:Axis,mode:Alignment) {
    if (!sharedReady()) return
    const selection=propertyTarget()
    if (!selection || selection.animated || selection.count<(mode==="distribute" ? 3 : 2)) return
    const before=save()
    selection.align(axis,mode)
    commit(before)
    refresh()
  }

  function layerSelection() {
    if (previewing) {
      const current = autoKey.selection()
      return current ? [current.id] : []
    }
    return [...blocks,...pickedShapes()].map(item=>item.id)
  }
  function selectLayers(ids:string[]) {
    if (pointer!==undefined) return
    endText()
    if (!sharedReady()) return
    const wanted = new Set(ids)
    const items = state().filter(doc.objects).filter(item=>wanted.has(item.id))
    if (previewing) {
      const item = items.at(-1)
      if (item) animation.focusLayer?.(item.id)
      return
    }
    const scope=state().scopes.get(items.at(-1)?.id ?? "")
    enterGroup(scope)
    for (const item of items) {
      if (!inScope(item)) continue
      if (item.type==="vector") {
        active ??= item
        for (const n of shapeKnots(item)) selected.add(n)
      } else blocks.add(item)
    }
    simplifySelection()
    if (!active && selected.size) active = pickedShapesFromPoints()[0]
    canvas.focus()
  }
  function updateLayer(change:LayerChange) {
    if (pointer!==undefined) return
    endText()
    if (!sharedReady()) return
    const previous = save()
    if (change.action==="move") {
      const next = moveLayers(doc.objects,change.ids,change.target,change.drop)
      if (!next) return
      doc.objects = next
      flags=undefined
      const picked=blocks.values().next().value ?? active
      if (picked) isolation=state().scopes.get(picked.id)
      simplifySelection()
    } else {
      const item = doc.objects.find(item=>item.id===change.id)
      if (!item) return
      if (change.action==="rename") {
        const name = change.name.trim()
        if (!name || name.length>120 || state().locked.has(item.id)) return
        if (container(item)) item.name=name
        else item.layerName=name
      } else {
        const flag = change.action
        if (item[flag]) delete item[flag]
        else item[flag]=true
        const next = layerState(doc.objects)
        if (layerSelection().some(id=>next.hidden.has(id) || next.locked.has(id))) {
          gradient.close()
          bitmap.close()
          select()
          choose("move")
        }
        // Selection from before Animate can outlive the preview.
        if (previewing) select()
      }
    }
    commit(previous)
    refresh()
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

  const comments = commentScene(kit,camera,()=>activePage(doc))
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

  const blendCache=new WeakMap<GroupObject,{version:object,shapes:VectorObject[]}>()
  const booleanCache=new WeakMap<GroupObject,{version:object,result?:VectorObject}>()
  let componentCache:{revision:number,sources:ReturnType<typeof definitions>,drawings:Map<string|GroupObject,ReturnType<typeof artwork>>}|undefined
  let inkCache:{revision:number,active?:VectorObject}|undefined
  function draw(ctx: Canvas, ratio: number, time?: number, navigating?:boolean,direct=false) {
    rasters.beginFrame(direct)
    const z = camera.zoom
    ctx.save()
    ctx.scale(ratio, ratio)
    ctx.translate(camera.pan.x, camera.pan.y)
    ctx.scale(z, z)
    const layer=time===undefined ? batch : undefined
    if (layer && stats?.frame) stats.frame.kind="transform"
    const refining=!!released?.whole && !released.fresh && !navigating && time===undefined && !hand && tool==="move"
    const shapes = layer?.shapes ?? (movingCurves && time===undefined && selected.size ? [...movingCurves] :
      time === undefined && (tool === "move" || tool === "brush" || tool === "pen") ? pickedShapes() : [])
    if (time === undefined && !layer && !refining) {
      const text = singleBlock()
      const frameItems=!state().frames.size && pointer===undefined ? [] :
        state().groups.size ? visibleItems().filter(item=>state().scopes.get(item.id)===isolation) : visibleItems()
      frames?.show(frameItems,!hand && tool==="move" && text?.type==="frame" ? text : undefined)
      controls?.show(!hand && tool === "move" && text?.type === "text" ? text : undefined)
      if (gradient.active && !gradient.target(shapes)) gradient.close()
      if (bitmap.active && !bitmap.target(shapes)) bitmap.close()
      inspector?.show(hand ? [] : tool==="width" && active && inScope(active) ? [active] : shapes)
    }
    typography?.retain(new Set(doc.objects.filter(s => s.type === "text").map(s => s.id)))
    const assets = new Map(doc.assets.map(asset => [asset.id, asset]))
    const view=camera.visibleRect(canvas.clientWidth,canvas.clientHeight).expanded(7/z)
    let visible=time===undefined && pointer===undefined && !editing ?
      (passes ? passes.visible(view,index()) : index().visible(view)) : undefined
    const groups = passes?.tree ?? ((pointer===undefined || layer) && !editing && !state().frames.size && !state().groups.size ?
      new Map<string|undefined,Item[]>([[undefined,doc.objects]]) : childrenOf(doc.objects))
    if (time !== undefined && previewing) {
      const selection = autoKey.selection()
      const source = selection && doc.objects.find(item=>item.id===selection.id)
      paintKeys.sync(selection,source?.type==="vector" ? source : undefined,revision,inspector || undefined)
    }
    const clocks = time===undefined ? undefined : frameTimes(doc.objects,time,previewing ? timelineView : undefined,clipDraft,curveDraft)
    let shownText:TextObject | undefined
    comments.begin()
    autoKey.begin(groups,hiddenMesh)

    type Projection={children:typeof groups,clocks:typeof clocks}
    const maskedOutlines:VectorObject[]=[]
    function renderVectorGroup(ctx:Canvas,source:GroupObject,projection?:Projection) {
      const tree=projection?.children ?? groups
      const clock=projection?.clocks ?? clocks
      const cacheable=time===undefined && pointer===undefined && !inspector?.preview.size && !comments.enabled && !comments.highlighted.size
      const drawShape=(shape:VectorObject,opacity:number)=>{
        if (!opacity) return
        if (opacity<1) {
          const alpha=new kit.Paint()
          alpha.setAlphaf(opacity)
          ctx.saveLayer(alpha)
          alpha.delete()
        }
        try {drawItem(ctx,shape,assets,false,()=>{})}
        finally {if (opacity<1) ctx.restore()}
      }
      const sample=(child:VectorObject|GroupObject)=>{
        const preview=curveDraft?.id===child.id ? curveDraft : child
        const sampled=clock && preview.tracks?.length ? sampleObject(preview,clock.get(child.parentId ?? "") ?? 0) :
          {item:child,pose:initialPose,heading:0}
        const pose={...sampled.pose,...autoKey.changes(child.id)}
        if (!pose.visible) return
        const center=child.type==="vector" ? gradientFrame(child).world({x:.5,y:.5}) : child.center
        const pivot=center.add(new Point(pose.pivotX,pose.pivotY))
        const draft=autoKey.preview(sampled.item)
        if (draft.type!=="vector" && draft.type!=="group") return
        let item=draft
        if (draft.type==="vector") {
          const appearance=inspector?.preview.get(draft)
          if (time===undefined && appearance) item={...draft,appearance}
          else if (previewing && preview===child) item=paintKeys.preview(draft,inspector || undefined)
        }
        if (!copying && !projection && clock && state().editable(child)) autoKey.collect(item,pose,pivot,center,sampled.heading)
        if (!copying && !projection && (comments.enabled || comments.highlighted.has(item.id))) {
          ctx.save()
          ctx.translate(pivot.x+pose.x,pivot.y+pose.y)
          ctx.rotate(pose.rotation*180/Math.PI,0,0)
          ctx.concat([pose.scaleX,pose.shear,0,0,pose.scaleY,0,0,0,1])
          ctx.translate(-pivot.x,-pivot.y)
          comments.collect(item,ctx,ratio)
          ctx.restore()
        }
        return {item,pose,pivot}
      }
      if (source.vectorEffect?.kind==="blend") {
        const previous=cacheable && blendCache.get(source)
        const alphas=new Map<string,number>()
        let shapes:VectorObject[]
        if (previous && previous.version===version) shapes=previous.shapes
        else {
          const members=(tree.get(source.id) ?? []).map(child=>{
            if (child.type!=="vector") return child
            const data=sample(child)
            if (data?.item.type!=="vector") return {...child,hidden:true}
            alphas.set(child.id,data.pose.opacity)
            return transformOperand(data.item,data.pose,data.pivot)
          })
          shapes=blendResult(source,members)
          if (cacheable) blendCache.set(source,{version,shapes})
        }
        const from=alphas.get(shapes[0]?.id) ?? 1,to=alphas.get(shapes[shapes.length-1]?.id) ?? 1
        shapes.forEach((shape,i)=>drawShape(shape,from+(to-from)*i/Math.max(1,shapes.length-1)))
        return
      }
      const cached=cacheable && booleanCache.get(source)
      let opacity=1
      let result:VectorObject|undefined
      if (cached && cached.version===version) result=cached.result
      else {
        try {
          result=booleanResult(kit,source,tree,sample,alpha=>{opacity*=alpha})
        } catch {
          // A degenerate in-progress edit can temporarily defeat path ops.
          // Preserve the live operands and retry on the next geometry change.
          return
        }
        if (cacheable) booleanCache.set(source,{version,result})
      }
      if (result) drawShape(result,opacity)
    }
    let capturing=false,tile=false
    let copying=0
    const editingSources=new Set<string>()
    if (time===undefined) for (let id=isolation;id;id=state().scopes.get(id)) editingSources.add(id)
    let pass:ReturnType<typeof childrenOf>|undefined
    let fast:ReturnType<typeof importPainter>|undefined
    let replacing=false,seed=false
    function render(ctx:Canvas,source:Item,projection?:Projection,insideMask=false) {
      if (replacing && !projection && released?.ids.has(source.id)) {
        if (source.id===released.first) released.draw(kit,ctx)
        return
      }
      if (layer && !projection && source.parentId===layer.parentId && layer.members.has(source)) {
        if (source===layer.roots[0]) layer.draw(kit,ctx,z*ratio,target=>{
          for (const root of layer.roots) renderSource(target,root)
        })
        return
      }
      renderSource(ctx,source,projection,insideMask)
    }
    function renderSource(ctx:Canvas,source:Item,projection?:Projection,insideMask=false) {
      if (source.hidden) return
      if(fast && source.type==="vector" && !projection && !copying && !insideMask && source.compositeOpacity===undefined){
        if(!visible?.has(source)) return
        const started=stats?.frame ? performance.now() : 0
        if(fast.draw(ctx,source,paths,version)){
          stats?.record("vector",started)
          return
        }
      }
      if(source.compositeOpacity!==undefined)
        return composite(kit,ctx,source.compositeOpacity,()=>renderContent(ctx,source,projection,insideMask))
      renderContent(ctx,source,projection,insideMask)
    }
    function renderContent(ctx:Canvas,source:Item,projection?:Projection,insideMask=false) {
      if (tile && atlas && fallback && source.type==="vector" && !projection && !copying) {
        if (visible && !visible.has(source)) return
        if (atlas.draw(ctx,source)) return
      }
      let container=source
      const children = ()=>{
        if(seed && !projection && !copying && !insideMask && !replacing && container.type==="group" &&
            !container.instanceOf && !container.maskId && !container.operation && !container.vectorEffect){
          const siblings=pass?.get(source.id) ?? groups.get(source.id)
          if(visible && siblings && siblings.length>=256){
            const started=stats?.frame ? performance.now() : 0
            const copies=siblings.length>=512 && paintCopies(kit,ctx,siblings,visible,solidFill())
            if(copies && stats?.frame){
              stats.frame.copies+=copies.count
              stats.frame.runs+=copies.runs
            }
            const count=copies===false ? paintRectangles(ctx,siblings,visible,solidFill()) : copies.count
            if(count!==false){
              stats?.record("vector",started,count)
              return
            }
          }
        }
        if (container.type==="group" && container.vectorEffect?.kind==="blend") {
          if (!projection && editingSources.has(source.id)) {
            for (const child of groups.get(source.id) ?? []) render(ctx,child,projection,insideMask)
            return
          }
          return renderVectorGroup(ctx,container,projection)
        }
        if (container.type==="group" && (container.operation || pathEffect(container.vectorEffect))) return renderVectorGroup(ctx,container,projection)
        if (container.type==="group" && container.vectorEffect?.kind==="surfaceEnvelope") {
          const members=(projection?.children ?? groups).get(source.id) ?? []
          if (!projection && editingSources.has(source.id)) {
            for (const child of members) render(ctx,child,projection,insideMask)
            return
          }
          return paintEnvelope(kit,ctx,container,members,target=>{
            copying++
            try {for (const child of members) render(target,child,projection,insideMask)}
            finally {copying--}
          })
        }
        if (source.type==="group" && source.instanceOf) {
          if (componentCache?.revision!==revision)
            componentCache={revision,sources:definitions(doc),drawings:new Map()}
          const {sources,drawings}=componentCache
          const definition=sources.get(source.instanceOf)
          if (!definition) return
          const cacheId=source.overrides ? source : source.instanceOf
          const drawing=drawings.get(cacheId) ?? artwork(definition,source,typography?.reflow)
          drawings.set(cacheId,drawing)
          const clock=projection?.clocks ?? clocks
          const local={children:drawing.children,clocks:clock && frameTimes(drawing.items,clock.get(source.id) ?? 0)}
          ctx.save()
          projectInstance(ctx,definition.group,source)
          paintChildren(kit,ctx,definition.group,drawing.children.get(definition.group.id),child=>render(ctx,child,local))
          ctx.restore()
        } else paintChildren(kit,ctx,container,pass?.get(source.id) ?? (projection?.children ?? groups).get(source.id),(child,copy)=>{
          if (copy) copying++
          try {render(ctx,child,projection,insideMask || source.type==="group" && source.maskId===child.id)}
          finally {if (copy) copying--}
        })
      }
      if (time===undefined || (!source.tracks?.length && !autoKey.active())) {
        if (!copying && !projection) comments.collect(source,ctx,ratio)
        if (copying || projection || source.type==="group" || !visible || visible.has(source) || source.type==="vector" && inspector?.preview.has(source))
          drawItem(ctx,source,assets,!copying && !projection && time===undefined,children,source,insideMask ? maskedOutlines : undefined,capturing,tile)
        return
      }
      const preview = curveDraft?.id === source.id ? curveDraft : source
      const sampled = preview.tracks?.length ? sampleObject(preview,(projection?.clocks ?? clocks)!.get(source.parentId ?? "")!) : {item:source,pose:initialPose,heading:0}
      const pose = {...sampled.pose,...autoKey.changes(source.id)}
      if (!pose.visible || !pose.opacity) return
      const center = source.type==="vector" ? gradientFrame(source).world({x:.5,y:.5}) : source.center
      const baseCenter = sampled.item.type==="text" ? sampled.item.center : center
      if (sampled.item.type==="text" && source.type==="text" && source.tracks?.length && typography)
        layoutFrame(typography,source,sampled.item)
      const draft = autoKey.preview(sampled.item)
      let item = draft.type==="vector" && previewing && preview === source ? paintKeys.preview(draft,inspector || undefined) : draft
      if (!projection && item.type==="text" && controls && autoKey.selection()?.id===item.id) {
        if (animatedText?.id!==item.id) animatedText = {...item}
        else Object.assign(animatedText,item,{runs:item.runs,tracks:item.tracks,column:item.column,fixedHeight:item.fixedHeight,
          weight:item.weight,fontWidth:item.fontWidth,opticalSize:item.opticalSize,italic:item.italic,kerning:item.kerning,ligatures:item.ligatures,vertical:item.vertical,color:item.color})
        shownText = animatedText
        item = controls.preview(animatedText)
      }
      const pivot = center.add(new Point(pose.pivotX,pose.pivotY))
      ctx.save()
      if (!copying && !projection && state().editable(source)) autoKey.collect(item,pose,pivot,baseCenter,sampled.heading)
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
      if (!copying && !projection) comments.collect(item,ctx,ratio)
      container=item
      drawItem(ctx,item,assets,false,children,source)
      if (pose.opacity<1) ctx.restore()
      ctx.restore()
    }
    const roots=groups.get(undefined)
    // Keep controls and selection ink in the live pass. Nested outlines
    // need their ancestor clips, and backdrop blends need the real grid.
    // A few very dense paths can cost more to stroke than thousands of
    // simple objects. Reuse their exact selection ink on the same surface.
    const denseInk=doc.objects.length<200 && selected.size>=4096 && z<1 &&
      !hand && tool==="move" && !blocks.size
    if (inkCache && (!denseInk || inkCache.revision!==selectionRevision || inkCache.active!==active)) {
      navigation.clear()
      inkCache=undefined
    }
    const cacheable=navigating!==undefined && (doc.objects.length>=200 || denseInk) && visible &&
      !layer && !isolation && !comments.enabled && !comments.highlighted.size && !inspector?.preview.size &&
      !doc.objects.some(item=>{
        if (item.type==="group") return !!item.instanceOf
        if (item.type==="frame") return !!(showGrids && item.grids?.length || frames?.preview(item))
        if (item.type==="text") return !!controls && controls.preview(item)!==item
        return item.type==="vector" && (!!item.parentId && (item===active || !!selected.size && hasSelection(item,selected)) ||
          !!item.appearance && layers(item.appearance).some(l=>l.visible && l.blendMode!=="normal"))
      })
    if (cacheable) {
      if (denseInk) inkCache={revision:selectionRevision,active}
      else {
        checkpoint ??= snapshotContent(doc)
        cachedAssets=doc.assets
        const deferred=released?.whole && !released.keyboard && !navigation.ready && !navigating &&
          !hand && tool==="move" && doc.objects.length>=1000
        if (deferred && released?.fresh && typography && doc.objects.some(item=>item.type==="text")) {
          // Keep the bitmap visible while shaping resized labels. Never
          // retain a paragraph builder or canvas state across a yield.
          const work=atlasWork=new MessageChannel()
          const items=doc.objects
          let cursor=0
          work.port1.onmessage=()=>{
            if (atlasWork!==work) return
            const start=performance.now()
            typography.batch(()=>{
              while (cursor<items.length) {
                const item=items[cursor++]
                if (item.type!=="text") continue
                typography.layout(item)
                if (performance.now()-start>=8) break
              }
            })
            if (stats?.release) stats.release.text+=performance.now()-start
            if (cursor<items.length) work.port2.postMessage(null)
            else {
              stopAtlasWork()
              refresh()
            }
          }
          work.port2.postMessage(null)
        }
        if (!deferred || !atlasWork) index().paintBounds(typography)
      }
    } else if (pointer===undefined) {
      navigation.clear()
      cachedAssets=[]
    }
    // Keep unselected siblings in paint order. Only the missing regions
    // use this matrix layer, never the committed tile captures.
    function drawRelease(target:Canvas) {
      if (!released) return
      if (released.whole) return released.draw(kit,target)
      capturing=replacing=true
      try { roots?.forEach(item=>render(target,item)) }
      finally { capturing=replacing=false }
    }
    if (keyboardFrame && cacheable && !navigating && !hand && tool==="move") {
      if (!released) {
        const selection=transformPreview(doc.objects,selected,blocks,typography)
        if (selection && selection.members.size>=128) {
          const original=visible
          visible=undefined
          capturing=true
          try {
            selection.capture(kit,ctx,z*ratio,target=>selection.roots.forEach(item=>renderSource(target,item)))
            released=selection.takePreview(true)
          } finally {
            capturing=false
            visible=original
            selection.end(false)
          }
        }
      }
      if (released && keyboardTimer===undefined) {
        keyboardTimer=setTimeout(()=>{
          keyboardTimer=undefined
          keyboardFrame=false
          refresh()
        },120)
      }
    }
    const fallback=cacheable && released && !navigating && !hand && tool==="move" ? drawRelease : undefined
    // Submit the final pointer position before spending time on detail.
    let first=fallback && (keyboardFrame || released?.fresh || !atlas && !!atlasWork)
    if (fallback && !first && released?.whole && doc.objects.length>=1000) {
      const scale=z*ratio,px=camera.pan.x*ratio,py=camera.pan.y*ratio
      if (atlas && !atlas.matches(scale,px,py)) {
        stopAtlasWork()
        atlas.dispose()
        atlas=undefined
      }
      if (!atlas) {
        const batch=atlas=effectAtlas(kit,doc.objects,index().paintBounds(typography),view,scale,px,py)
        // The committed preview stays on screen while the GPU inputs are
        // prepared. Yield to input without resubmitting identical frames.
        if (batch.pending) {
          const work=atlasWork=new MessageChannel()
          work.port1.onmessage=()=>{
            if (atlasWork!==work) return
            const start=stats?.release ? performance.now() : 0
            const painter=importPainter(kit)
            let done:boolean
            try {done=batch.prepare(ctx,(target,item)=>{
              if (painter.draw(target,item,paths,version,true)) return
              const path=paths.nativePath(item,version)
              if (path) paintLayers(kit,target,paint,path,item,item.appearance!,assets,cache,undefined,true)
            })} finally {painter.dispose()}
            if (stats?.release) {
              stats.release.atlas+=performance.now()-start
              stats.release.slices++
            }
            if (done) {
              stopAtlasWork()
              refresh()
            } else work.port2.postMessage(null)
          }
          work.port2.postMessage(null)
        }
      }
      first=!!atlasWork
    }
    if (first && released) {
      released.fresh=false
      drawRelease(ctx)
    }
    if(passes && (!cacheable || navigating || fallback || direct || time!==undefined)){
      passes=undefined
      navigation.clear()
    }
    const painted=first ? "refining" : cacheable && navigation.draw(ctx,camera,ratio,canvas.clientWidth,canvas.clientHeight,navigating,
      (target,area,tiled,part)=>{
        pass=part===undefined ? undefined : passes?.passes[part]
        const original=visible
        // The cold seed covers the viewport plus overscan. When every
        // object already fits, reuse the first pass. Otherwise scan the
        // larger area without constructing a tree just for this frame.
        // A flat whole-scene release has no parent clips or unselected
        // siblings. Traverse the ordered tile hits once instead of testing
        // every root for each tile.
        const ordered=tiled && fallback && released?.whole && roots===doc.objects
        if(tiled) visible=index().tile(area.expanded(3/z),typography,!!ordered)
        else if(visible?.size!==doc.objects.length){
          const expanded=area.expanded(7/z)
          visible=pass && passes ? passes.visible(expanded,index(),true) : index().visible(expanded,true)
        }
        capturing=!denseInk
        // The viewport already stores these pixels. A second raster pass
        // changes antialiasing between the cold snapshot and its tiles.
        seed=!tiled && !denseInk && !fallback
        tile=true
        if(pass) fast=importPainter(kit)
        try {(ordered ? visible : pass?.get(undefined) ?? roots)?.forEach(item=>render(target,item))}
        finally {
          fast?.dispose()
          fast=pass=undefined
          seed=capturing=tile=false
          visible=original
        }
      },fallback,passes)
    if(stats?.frame && passes) stats.frame.importBatches=passes.pacing.used
    if(painted!=="refining") passes=undefined
    if (painted) {
      if (stats?.frame) {
        stats.frame.kind=painted
        stats.frame.tiles={built:first ? 0 : navigation.builds,retained:navigation.count}
      }
      // Progressive SVG passes schedule their next frame after the GPU
      // flush, once the full submission time is known.
      if (painted==="refining" && !passes?.pacing.used && (!fallback || !keyboardTimer && !atlasWork)) refresh()
      if (!denseInk && !(fallback && painted==="refining") && !hand && tool!=="hand" && (active || selected.size)) {
        for (const shape of roots ?? []) {
          if (shape.type==="vector" && !shape.hidden && visible?.has(shape) &&
              (shape===active || selected.size && hasSelection(shape,selected))) maskedOutlines.push(shape)
        }
      }
    } else if (layer?.members.size===doc.objects.length) render(ctx,layer.roots[0])
    else roots?.forEach(item=>render(ctx,item))
    rasters.report()
    if (painted!=="refining" || !fallback) discardRelease()
    if (layer || released) {
      if (layer && comments.highlighted.size) {
        ctx.save()
        layer.concat(ctx)
        for (const shape of layer.members) if (comments.highlighted.has(shape.id)) comments.collect(shape,ctx,ratio)
        ctx.restore()
      }
      drawGuides(ctx,guides)
      const single=singleBlock()
      if (single) {
        paint.setStyle(kit.PaintStyle.Stroke)
        paint.setStrokeWidth(1/z)
        paint.setColor(pink)
        drawBlockFrame(kit,ctx,layer ? layer.outline(single) : single,z,paint)
      } else {
        if (released?.whole && !releaseFrame) {
          const box=bounds(targets().map(n=>n.p))
          releaseFrame=[box.a,box.b,box.c,box.d].map(p=>({p}))
        }
        const points=layer ? layer.extent().map(p=>({p})) : releaseFrame ?? targets()
        if (points.length>1) drawSelectionFrame(ctx,points,z)
      }
      if (controls && panel) controls.show(single?.type==="text" ? single : undefined,undefined,canvas.clientHeight,layer?.project)
      if (state().frames.size) frames?.show(visibleItems(),single?.type==="frame" ? single : undefined,layer)
      ctx.restore()
      return
    }
    if (time!==undefined) {
      if (previewing && controls && panel) controls.show(shownText,autoKey.matrix(),canvas.clientHeight)
      if (!shownText) animatedText=undefined
      if (autoKey.selection()?.width || !paintKeys.draw(kit,ctx,paint,autoKey.matrix())) autoKey.draw(ctx,paint)
      drawGuides(ctx,autoKey.guides())
      if (previewing) drawInspection(ctx,true)
      ctx.restore()
      return
    }
    // Selection ink must never contribute to the mask's alpha.
    for (const shape of maskedOutlines) {
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setStrokeWidth(1/z)
      paint.setColor(pink)
      const rect=plainRect(shape)
      if (rect) ctx.drawRect(rect,paint)
      else {
        const path=paths.get(shape,pointer===undefined ? version : undefined)
        if (path) ctx.drawPath(path,paint)
      }
    }
    const isolated = isolation && state().groups.get(isolation)
    if (isolated && (isolated.operation || isolated.vectorEffect)) {
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setStrokeWidth(1/z)
      for (const child of groups.get(isolated.id) ?? []) {
        if (child.hidden || child.type!=="vector") continue
        paint.setColor(child===active ? pink : kit.Color(120,98,155,.65))
        const outline=paths.get(child,pointer===undefined ? version : undefined)
        if (outline) ctx.drawPath(outline,paint)
      }
    }
    if (isolated && pointer===undefined) {
      const outline=kit.Path.MakeFromSVGString(framePath(isolated))!
      ctx.save()
      ctx.clipPath(outline,kit.ClipOp.Difference,true)
      ctx.drawColor(kit.Color(248,248,250,.55))
      ctx.restore()
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setColor(pink)
      paint.setStrokeWidth(1/z)
      ctx.drawPath(outline,paint)
      outline.delete()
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
    if (!hand && tool==="width") {
      widthTool.draw(kit,ctx,paint,z,active && inScope(active) ? active : undefined,preview ? widthTargets(preview) : [],preview)
      ctx.restore()
      return
    }
    if (!hand && tool==="knife") {
      paint.setColor(pink)
      if (blade) {
        paint.setStyle(kit.PaintStyle.Stroke)
        paint.setStrokeWidth(1.5/z)
        ctx.drawLine(blade.start.x,blade.start.y,blade.end.x,blade.end.y,paint)
      }
      paint.setStyle(kit.PaintStyle.Fill)
      for (const {p} of blade?.hits ?? (preview ? bladeHits(preview,preview) : [])) ctx.drawCircle(p.x,p.y,4/z,paint)
    }
    if (preview && !hand && tool === "brush") {
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setStrokeWidth(1 / z)
      paint.setColor(pink)
      ctx.drawCircle(preview.x, preview.y, diameter / 2, paint)
    }
    if (!end && preview && !hand && ["pen", "rectangle", "ellipse","star","polygon","line","arrow"].includes(tool)) magnet(preview, live)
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
        if (item.type!=="vector" || !inScope(item) || visible && !visible.has(item)) continue
        if (item.parentId && item.parentId!==isolation && item!==active && !(selected.size && hasSelection(item,selected))) continue
        for (const path of item.paths) for (const node of path.nodes) anchors.push(node)
      }
      const handles=!marquee && tool==="move" && selected.size && !blocks.size && z>=1 ?
        visibleCorners(shapes,z) : []
      drawMarkers(kit,ctx,paint,anchors,selected,hovered,view,z,pink,ink,handles)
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
    for (const {p} of primitiveHandles()?.handles ?? []) {
      paint.setStyle(kit.PaintStyle.Fill)
      paint.setColor(pink)
      ctx.drawCircle(p.x,p.y,5/z,paint)
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setColor(kit.WHITE)
      paint.setStrokeWidth(1.5/z)
      ctx.drawCircle(p.x,p.y,5/z,paint)
    }
    if (highlightedCorner && !hand && cornerSelection().includes(highlightedCorner)) {
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setStrokeWidth(2/z)
      paint.setColor(pink)
      ctx.drawCircle(highlightedCorner.p.x,highlightedCorner.p.y,9/z,paint)
    }
    const framePoints=!marquee && !hand && tool==="move" ? targets() : []
    if (framePoints.length>1) drawSelectionFrame(ctx,framePoints,z)
    effectHandles(groups)?.overlay.draw(kit,ctx,paint)
    drawInspection(ctx)
    ctx.restore()
  }

  function drawSelectionFrame(ctx:Canvas,framePoints:Anchor[],z:number) {
    paint.setStyle(kit.PaintStyle.Stroke)
    paint.setColor(pink)
    const gizmo = frame(framePoints, z)
    const rect = gizmo.bounds
    paint.setStrokeWidth(0.7 / z)
    ctx.drawRect(kit.XYWHRect(rect.x, rect.y, rect.width, rect.height), paint)
    for (const { position: p } of gizmo.corners) {
      ctx.drawRect(kit.XYWHRect(p.x - 3/z, p.y - 3/z, 6/z, 6/z), paint)
    }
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
      const d = item.type==="vector" ? pathData(item,batch?.project) : "M"+extent(item).map(p=>batch ? batch.project(p) : p).map(p=>p.x+" "+p.y).join("L")+"Z"
      size+=d.length
      if (size>12000 || paths.length>=32) break
      if (d) paths.push(d)
    }
    return paths
  }

  // Only vertex checkpoints carry exact row indices. A single selection
  // is a candidate for other edits, subject to full unchanged-span checks.
  function packageCheckpoint() {
    if (!sharedReady() || previewing || !checkpoint) throw Error("Finish the current edit or preview first.")
    let candidates:Checkpoint["vertices"]
    const item=blocks.size===1 ? blocks.values().next().value : !blocks.size ? active : undefined
    if (!checkpointVertices && checkpointFrom && item) {
      let index=doc.objects.indexOf(item)
      if (index>=0) {
        if (doc.book) for (const page of doc.book.pages) {
          if (page===doc.book.current) break
          index+=page.objects.length
        }
        candidates={from:checkpointFrom,indices:[index]}
      }
    }
    return {session,version,content:checkpoint,vertices:checkpointVertices,candidates,id:doc.id,name:doc.name,assets:doc.assets}
  }

  async function packageThumbnail(snapshot:ReturnType<typeof packageCheckpoint>,signal:AbortSignal,
    update:(text:string,fraction:number)=>void,encode?:(pixels:Uint8Array)=>Promise<Uint8Array>) {
    function check() {
      signal.throwIfAborted()
      if (session!==snapshot.session || version!==snapshot.version || !sharedReady() || previewing)
        throw Error("The document changed. Save the package again.")
    }
    async function progress(fraction:number) {
      update("Rendering preview…",fraction)
      // Normal-priority tasks let input and timers run between batches.
      // Boosted scheduler.yield continuations can starve other page tasks.
      await new Promise<void>(resolve=>{
        if(!fraction || typeof MessageChannel==="undefined"){setTimeout(resolve,0);return}
        const {port1,port2}=new MessageChannel()
        port1.onmessage=()=>{port1.close();port2.close();resolve()}
        port2.postMessage(null)
      })
      check()
    }
    async function waitForComposite(){
      const gl=canvas.getContext?.("webgl2")
      const fence=gl?.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      if(!gl || !fence) return progress(.5)
      try {
        gl.flush()
        const start=performance.now()
        await progress(.5)
        while(performance.now()-start<100 && gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
          await new Promise(resolve=>setTimeout(resolve,1))
          check()
        }
      } finally {gl.deleteSync(fence)}
    }
    check()
    if (previewCache?.version===version && previewCache.session===session) return previewCache.bytes
    await progress(0)
    let items:Item[]=[],offset=0,pageId=""
    let rows:Map<string,number>|undefined
    for (const page of scenes(doc)) {
      const expanded=portableItems(doc,page.objects,typography?.reflow)
      const {hidden}=layerState(expanded)
      items=expanded.filter(item=>!hidden.has(item.id))
      if (items.length) {
        pageId=page.id
        if (expanded===page.objects && !items.some(i=>i.type==="group" && (i.vectorEffect || i.operation || i.maskId)))
          rows=new Map(page.objects.map((item,i)=>[item.id,offset+i]))
        break
      }
      offset+=page.objects.length
    }
    let next:Thumbnail
    try {
      next=await thumbnailPNG(kit,items,pageId,rows,snapshot,previewCache?.session===session ? previewCache : undefined,
        staticPainter,typography,progress,
        pageId===activePage(doc) && doc.objects.length>=200 && !inkCache &&
          items.some(i=>i.type==="vector" || i.type==="text") ?
          (w,h,x,y,scale)=>navigation.thumbnail(w,h,x,y,scale,waitForComposite) : undefined,encode)
    } catch (error) {
      check()
      console.warn("Package preview failed",error)
      notify("Could not render the preview. Saving the package without it.", "error")
      return
    }
    check()
    previewCache=next
    return next.bytes
  }

  function exportFile() {
    if (pointer !== undefined) return
    const reuse=checkpoint && !doc.assets.length && sharedReady() && !previewing && history.colors(checkpoint)
    return { name: doc.name, content: reuse ? checkpoint! : serializeDocument(doc) }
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
    installFile(next)
  }

  async function openPackage(drawing:Drawing,signal:AbortSignal,progress:(done:number,total:number)=>void) {
    const original=version
    const next=parseDocument(drawing.content,drawing.assets)
    const seen=new Set<Uint8Array>()
    let last=performance.now()
    const yieldUI=async()=>{
      await new Promise(resolve=>setTimeout(resolve,0))
      last=performance.now()
      signal.throwIfAborted()
    }
    try {
      if (next.assets.length) {
        progress(0,next.assets.length)
        await yieldUI()
      }
      // CanvasKit may defer decoding until the first read. Force it in
      // bounded strips before switching documents or releasing old images.
      for (const [i,asset] of next.assets.entries()) {
        signal.throwIfAborted()
        const data=assetPayload(asset)
        if (typeof data==="string") throw Error("Expected a binary original.")
        if (seen.has(data)) continue
        seen.add(data)
        const image=cache.get(asset)
        const width=image.width(),height=image.height()
        const [expectedWidth,expectedHeight]=imageDimensions(data)
        if (width!==expectedWidth || height!==expectedHeight) throw Error("Unexpected image dimensions.")
        const rows=Math.max(1,Math.floor(262144/width))
        for(let y=0;y<height;y+=rows){
          const decoded=image.readPixels(0,y,{width,height:Math.min(height-y,rows),colorType:kit.ColorType.RGBA_8888,
            alphaType:kit.AlphaType.Unpremul,colorSpace:kit.ColorSpace.SRGB})
          if(!decoded) throw Error("Could not decode a package image.")
          if(performance.now()-last>12){
            progress(i+y/height,next.assets.length)
            await yieldUI()
          }
        }
      }
      signal.throwIfAborted()
      if(version!==original || !sharedReady() || previewing) throw Error("Document changed. Open the package again.")
      installFile(next)
    } catch(error) {
      cache.retain(doc.assets)
      throw error
    }
  }

  function installFile(next:typeof doc,svg?:SVGCommit) {
    endText()
    cache.retain(next.assets)
    const previous = save(!!svg)
    switchScene(next,{})
    timelineView = undefined
    clipDraft = undefined
    select()
    marquee = undefined
    choose("move")
    commit(previous,false,false,svg)
  }

  function target(id:string) {
    const item = doc.objects.find(o=>o.id===id)
    if (!item) throw new Error("Missing animation owner")
    return item
  }
  const animation = {
    focusLayer: undefined as ((id:string)=>void)|undefined,
    autoKey(next?:Parameters<typeof autoKey.configure>[0]) {
      const {scopes}=state()
      if (next?.members && scopes.size) {
        const scope=scopes.get(next.id)
        next={...next,members:new Set([...next.members].filter(id=>scopes.get(id)===scope))}
      }
      autoKey.configure(next)
    },
    widthMode:()=>tool==="width",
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
      displayedTime=undefined
      updateCursor()
    },
    revision: () => revision,
    timing: () => doc.timeline ?? defaultTimeline,
    timelines: (id="") => timelineScopes(state().filter(doc.objects),doc.timeline ?? defaultTimeline,id),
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
        if (owner) delete owner.timeline
        else doc.timeline = undefined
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
      return state().filter(doc.objects).map((item, index) => ({
        clip: item.type==="frame" && (item.timeline || parents.has(item.id)) ?
          {id:item.id,timing:scopes.get(item.id)!.timing,playback:item.playback ?? normalPlayback,
            remap:item.timeline && !item.remapMuted ? item.tracks?.find(t=>t.path[0]==="timeRemap") : undefined} : undefined,
        id: item.id, selected: picked.has(item), animated: !!item.tracks?.length, autoOrient: !!item.autoOrient,
        label: (index + 1) + " · " + layerName(item)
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
  return { changePreset, changeMeshSize, toggleMesh, resetMesh, effectSelection, applyEffect, distributeBlend, alignBlend, changeEffect, effectAction, pathOperands, pathOperation, selectedBoolean, booleanAction, pageGuides, guideVisibility, changeGuide, gridFrame, changeGrid, styleUsage, styleEntries:()=>doc.library?.entries ?? [], styleSelection, styleAction, layoutSelection, enableLayout, changeLayout, changeSizing, constraintSelection, changeConstraint, nestedVariants, variantSelection, variantAction, selectedInstance, swapOptions, overrideTargets, setOverride, replaceInstanceImage, resetOverrides,
    overrideImage:(id:string)=>doc.assets.find(a=>a.id===id)?.data, componentLibrary, componentAction, goToComponent, selectionProperties, changeProperty, alignSelection, groupSelection, primitiveSelection, changePrimitive, expandPrimitive, highlightCorner, cornerSelection, changeCorner, resetCorners, pointActions, pointAction, maskAction, selectedMask, exitGroup, isolatedGroup:()=>!previewing && isolation ? state().groups.get(isolation) : undefined,
    layerItems:()=>doc.objects, selectLayers, updateLayer, layerSelection,
    pageAction, pageId:()=>activePage(doc), pages:()=>scenes(doc).map(({id,name})=>({id,name})),
    down, draw(...args:Parameters<typeof draw>) {
      draw(...args)
      displayedTime=args[2]
    }, frameSubmitted(ms:number){
      const plan=passes
      if(!plan || !plan.pacing.used) return
      plan.pacing.submitted(ms)
      // Let input run between expensive submissions, without deferring
      // light frames that can still meet the next display deadline.
      if(ms>=24) setTimeout(()=>{if(passes===plan) refresh()},0)
      else refresh()
    }, navigationPending:()=>!!released || navigation.previewing || navigation.refining, clearRasterCache(){batch?.clearImage();discardRelease();navigation.clear();rasters.clear()},
    viewportBytes:()=>navigation.bytes,
    animation, copyImage, prepareExport, exportArtwork, exportName:()=>doc.name, exportFile, openFile, importSVG, openPackage, packageCheckpoint, packageThumbnail, watchDocument, comments, sharedSelection, sharedReady, applyShared, gesturePaths, fileSession: () => session }
}
