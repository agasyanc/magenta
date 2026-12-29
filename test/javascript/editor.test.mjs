import { test } from "node:test"
import assert from "node:assert/strict"
import { build } from "esbuild"

const result = await build({
  stdin: { contents: `
    export { publishColor, readPublication } from "./app/javascript/shared_colors"
    export { planExport, rasterSize } from "./app/javascript/export_plan"
    export { thumbnailPNG } from "./app/javascript/thumbnail"
    export { RenderStats } from "./app/javascript/render_stats"
    export { navigationPreview } from "./app/javascript/navigation_preview"
    export { viewportTiles } from "./app/javascript/viewport_tiles"
    export { Rectangle } from "@agasyanc/palka/geometry"
    export { rasterCache } from "./app/javascript/raster_cache"
    export { imageCache } from "./app/javascript/images"
    export { importPasses, importPacing, pathCache, sceneIndex, around } from "./app/javascript/render_cache"
    export { trimHistory, historyCodec, restoreVertices, shareAssets } from "./app/javascript/history"
    export { transformPreview } from "./app/javascript/transform_preview"
    export { drawMarkers } from "./app/javascript/markers"
    export { mergeDrawing, EditConflict } from "./app/javascript/files/merge"
    export { drawingDelta, applyDelta } from "./app/javascript/files/delta"
    export { commentScene } from "./app/javascript/comment_anchors"
    export { distances } from "./app/javascript/distances"
    export { sharedLayers, decodeAppearance } from "./app/javascript/appearance"
    export { recordChanges } from "./app/javascript/auto_key"
    export * from "./app/javascript/animation"
    export * from "./app/javascript/timing"
    export * from "./app/javascript/keyframes"
    export { widthPreset, applyWidthPreset, widthAt } from "./app/javascript/width_profile"
    export { profileOutline, EditorStroke } from "./app/javascript/strokes"
    export * from "./app/javascript/geometry"
    export * from "./app/javascript/document"
    export { layerState, layerRows, moveLayers } from "./app/javascript/layers"
    export { changePage } from "./app/javascript/pages"
    export * from "./app/javascript/text"
    export * from "./app/javascript/text_runs"
    export * from "./app/javascript/outlines"
    export * from "./app/javascript/files"
    export * from "./app/javascript/files/formats"
    export * from "./app/javascript/files/storage"
    export { DraftManager } from "./app/javascript/files/drafts"
    export * from "./app/javascript/knots"
    export * from "./app/javascript/contours"
    export * from "./app/javascript/knife"
    export * from "./app/javascript/curves"
    export * from "./app/javascript/selection"
    export * from "./app/javascript/corners"
    export * from "./app/javascript/keys"
    export { createEditor } from "./app/javascript/editor"
    export { Camera } from "@agasyanc/palka/camera"
    export { Point } from "@agasyanc/palka/geometry"
  `, resolveDir: process.cwd() },
  bundle: true, write: false, format: "esm", platform: "node"
})
const { publishColor, readPublication, importPasses, importPacing, vectorChunks, snapshotContent, pageDocument, firstPage, imageCache, planExport, rasterSize, thumbnailPNG, layerState, layerRows, moveLayers, changePage, pruneImages, RenderStats, navigationPreview, viewportTiles, Rectangle, rasterCache, pathCache, sceneIndex, around, trimHistory, historyCodec, restoreVertices, shareAssets, transformPreview, drawMarkers, distances, drawingDelta, applyDelta, mergeDrawing, EditConflict, commentScene, DraftManager, recordChanges, paintChanges, textChanges, editTracks, offsetKeys, playbackTime, snapTime, frameTimes, timelineScopes, localTime, clipTime, defaultTimeline, sampleObject, animationProperties, validateTracks, pruneTracks, reverse, sharedLayers, decodeAppearance, editorFormats, ServerStorageAdapter, pathData, outlineText, registerFont, replaceText, commonStyle, formatRange, textLayout, textBlock, bindDocumentFiles, newDocument, vector, serializeDocument, parseDocument, removePoints, knots, handle, markerAt, shapeMarkerAt, translation, curvePull, selectedParts, edgeKnots, breakEdge, connect, segmentAt, toggleSmooth, frameHit,
  widthPreset, applyWidthPreset, widthAt, profileOutline, EditorStroke, roundedPath, knifeHits, cutPaths, createEditor, Camera, binding, Point, box, corners, roundDrag, frame, frameDrag, references, extrude, insertAt, transformNodes, brush } =
  await import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].contents).toString("base64"))

const key = (code, mods, tool = "move") => binding({ code, ...mods }, tool)
const shift = { shiftKey: true }
const rectangle = () => box(new Point(0, 0), new Point(100, 50), false, false, false)
const coords = path => path.nodes.map(n => [n.p.x, n.p.y])

test("modified tool keys do not switch tools", () => {
  assert.equal(key("KeyR").tool, "rectangle")
  assert.equal(key("KeyL").tool, "ellipse")
  assert.equal(key("KeyR", shift).action, "transform")
  assert.equal(key("KeyB", shift).action, "break")
  assert.equal(key("KeyV", { metaKey: true }), undefined)
  assert.equal(key("KeyP", { altKey: true }), undefined)
  assert.equal(key("KeyZ", { ctrlKey: true, ...shift }).redo, true)
})
test("nudge and brush vs stroke increments", () => {
  assert.equal(key("ArrowUp").y, -1)
  assert.equal(key("ArrowRight", shift).x, 10)
  assert.equal(key("ArrowLeft", { ...shift, metaKey: true }).x, -100)
  assert.equal(key("BracketLeft", {}, "brush").delta, -5)
  assert.equal(key("BracketRight", shift, "brush").delta, 10)
  assert.equal(key("BracketRight").delta, 2)
})
test("shift+alt shape uses a fixed center", () => {
  const shape = box(new Point(50, 50), new Point(80, 65), false, true, true)
  assert.deepEqual(coords(shape), [[20,20],[80,20],[80,80],[20,80]])
})
test("live scale modifiers recompute from the press, including handles", () => {
  const path = box(new Point(), new Point(100, 50), true, false, false)
  const start = frame(knots(path), 1).corners.find(h => h.axis === "se").position
  const drag = frameDrag(knots(path), start, 1, false)
  const p = start.add(new Point(50, 0))
  const length = path.nodes[0].right.length()
  drag(p, { ...shift, altKey: true })
  assert.deepEqual(coords(path), [[50,-25],[150,25],[50,75],[-50,25]])
  assert.ok(Math.abs(path.nodes[0].right.length() - length * 2) < 1e-10)
  drag(p, {})
  assert.deepEqual(coords(path), [[75,0],[150,25],[75,50],[0,25]])
})
test("rotation snaps to 45 degrees and skew fixes the opposite edge", () => {
  const path = rectangle()
  const controls = frame(path.nodes, 1)
  const top = controls.sides.find(h => h.axis === "n").position
  frameDrag(path.nodes, top, 1, true)(top.add(new Point(25,0)), {})
  assert.ok(Math.abs(path.nodes[0].p.x - 25) < 1e-6)
  assert.equal(path.nodes[2].p.x, 100)
  const rect = rectangle()
  const knob = controls.rotations[0].position
  frameDrag(rect.nodes, knob, 1, false)(knob.rotate(Math.PI/2, controls.bounds.center), shift)
  assert.ok(rect.nodes[0].p.distance(new Point(75,-25)) < 1e-6)
})
test("quarter turns on multiple shapes share a pivot", () => {
  const a = rectangle(), b = rectangle()
  b.nodes.forEach(n => n.p.x += 200)
  transformNodes([...a.nodes,...b.nodes], "KeyR", false)
  assert.deepEqual(coords(a)[0], [175,-125])
  assert.deepEqual(coords(b)[0], [175,75])
})
test("references include segment centers but exclude moving anchors", () => {
  const path = rectangle()
  const resolver = references([{ paths: [path] }], new Set([path.nodes[0]]))
  assert.equal(resolver.snapPoint(new Point(53, 48), 6).point.x, 50)
  assert.equal(resolver.snapPoint(new Point(53, 48), 2).point.x, 53)
})
test("extrusion keeps stationary corners on both sides of a selected edge", () => {
  const path = rectangle()
  const moving = new Set(path.nodes.slice(0, 2))
  extrude([{ paths: [path] }], moving)
  for (const n of moving) n.p = n.p.add(new Point(0,-20))
  assert.deepEqual(coords(path), [[0,0],[0,-20],[100,-20],[100,0],[100,50],[0,50]])
})
test("pen projects a split onto the cubic", () => {
  const path = { closed: false, nodes: [
    { p: new Point(), right: new Point(0,100) },
    { p: new Point(100,0), left: new Point(0,100) }
  ] }
  const n = insertAt(path, new Point(50,74), 3)
  assert.equal(path.nodes.length, 3)
  assert.deepEqual(n.p, new Point(50,75))
  assert.equal(n.left.x, -25)
  assert.equal(n.right.x, 25)
})
test("brush preserves endpoints during fitting", () => {
  const samples = [new Point(), new Point(30,60), new Point(60,40), new Point(100,10)]
  const path = brush(samples, 1)
  assert.deepEqual(path[0].p, samples[0])
  assert.deepEqual(path.at(-1).p, samples.at(-1))
})
test("corner radius follows Shift and restores original topology on return", () => {
  const path = rectangle()
  const original = path.nodes[0]
  const selected = new Set([original])
  const handles = corners([{ paths: [path] }], selected, 1)
  const drag = roundDrag(handles, handles[0].center, selected, 1)
  drag(new Point(28, 28), shift)
  assert.equal(path.nodes.length, 5)
  assert.ok(path.nodes[0].p.distance(new Point(0,30)) < 1e-6)
  assert.equal(selected.size, 4)
  drag(handles[0].center, {})
  assert.equal(path.nodes.length, 4)
  assert.ok(selected.has(original))
})

// Exercise the actual editor listeners with a minimal canvas host. Read the
// resulting geometry via Copy, without depending on WebGL or private state.
function scene(t, canvasKit, fonts, stats) {
  const host = new EventTarget()
  const canvas = Object.assign(new EventTarget(), {
    style: {}, focus() {}, setPointerCapture() {}, clientWidth: 800, clientHeight: 600
  })
  const environment = {
    window: host, HTMLElement: class {},
    document: { querySelector: () => ({}), querySelectorAll: () => [], createElement: () => ({ getContext: () => ({}) }) },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {}
  }
  for (const [key, value] of Object.entries(environment)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    globalThis[key] = value
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key])
  }
  const kit = canvasKit ?? {
    Paint: class { setAntiAlias() {} setStrokeCap() {} setStrokeJoin() {} },
    StrokeCap: {}, StrokeJoin: {}, Color() {}
  }
  const input = {
    value: "", focus() {}, blur() {},
    setSelectionRange(start,end) { this.selectionStart=start; this.selectionEnd=end }
  }
  class Control extends EventTarget {
    classList = { add() {} }
    selectedIndex = 0
    setAttribute() {}
    getAttribute() { return null }
    get options() { return [{ value: this.value, matches: () => false }] }
  }
  const family = new Control(), bold = new Control(), sizing = new Control()
  const size = Object.assign(new Control(), {
    name: "size", type: "text", value: "", dataset: { min: "1", max: "4096", step: "1" }
  })
  const panel = {
    querySelector: key => key === "select" ? family : key === "[name=sizing]" ? sizing : bold,
    querySelectorAll: key => key === "input" ? [size] : []
  }
  if (fonts) document.querySelector = key => key === "#text-input" ? input : key === "#text-panel" ? panel : {}
  const camera = new Camera()
  const editor = createEditor(kit, camera, canvas, () => {}, fonts, undefined, stats)
  const key = (code, mods = {}) => host.dispatchEvent(Object.assign(new Event("keydown"), { code, ...mods }))
  const pointer = (type, x, y, props = {}, outside = false) => {
    const event = () => Object.assign(new Event(type), {
      pointerId: 7, pointerType: "mouse", button: 0, clientX: x, clientY: y, ...props
    })
    if (type === "pointerdown") return editor.down(event())
    if (type !== "lostpointercapture") host.dispatchEvent(event())
    if (!outside) canvas.dispatchEvent(event())
  }
  function geometry(raw = false) {
    let svg = ""
    host.dispatchEvent(Object.assign(new Event("copy"), {
      clipboardData: { setData: (_, value) => { svg = value } }
    }))
    return raw ? svg : svg.match(/ d="([^"]+)"/)?.[1]
  }
  key("KeyR")
  pointer("pointerdown", 100, 100)
  pointer("pointerup", 250, 250)
  return { key, pointer, geometry, editor, host, canvas, camera, input, family, bold, sizing, size }
}

test("capture loss before release outside the canvas commits the final point once", t => {
  const { key, pointer, geometry } = scene(t)
  const initial = geometry()
  assert.match(initial, /^M100 100/)
  pointer("pointerdown", 100, 100)
  pointer("pointermove", 120, 130)
  pointer("lostpointercapture", 120, 130)
  pointer("pointerup", 145, 150, {}, true)
  pointer("lostpointercapture", 145, 150)
  assert.match(geometry(), /^M145 150/)
  key("KeyZ", { metaKey: true })
  assert.equal(geometry(), initial)
  key("KeyZ", { metaKey: true, shiftKey: true })
  assert.match(geometry(), /^M145 150/)
})

test("owner cancellation rolls back, ignores late release and allows another drag", t => {
  const { pointer, geometry } = scene(t)
  const initial = geometry()
  pointer("pointerdown", 100, 100)
  pointer("pointermove", 150, 155)
  pointer("pointercancel", 150, 155, {}, true)
  pointer("pointerup", 160, 165)
  assert.equal(geometry(), initial)
  pointer("pointerdown", 100, 100)
  pointer("pointerup", 130, 140)
  assert.match(geometry(), /^M130 140/)
})

test("a stationary release preserves the preview despite missing modifier flags", t => {
  const { pointer, geometry, key } = scene(t)
  pointer("pointerdown", 100, 100)
  pointer("pointermove", 150, 110, { shiftKey: true })
  pointer("pointercancel", 150, 110, { pointerId: 8 })
  pointer("pointerup", 150, 110)
  key("KeyA", { metaKey: true })
  assert.match(geometry(), /^M[\d.]+ 100L/)
})

test("a shape drawn across capture loss survives a late cancel and undoes once", t => {
  const { key, pointer, geometry } = scene(t)
  const initial = geometry()
  key("KeyR")
  pointer("pointerdown", 300, 300)
  pointer("lostpointercapture", 300, 300)
  pointer("pointermove", 420, 350, { shiftKey: true }, true)
  pointer("pointerup", 420, 350, {}, true)
  pointer("pointercancel", 420, 350)
  assert.match(geometry(), /^M300 300L300 420L420 420/)
  key("KeyZ", { ctrlKey: true })
  assert.equal(geometry(), initial)
})

const circle = () => box(new Point(), new Point(100, 100), true, false, false)
const shapesOf = path => [{ paths: [path], fill: true }]

test("single handle keeps its identity and Alt is reversible", () => {
  const n = { p: new Point(), left: new Point(-10,0), right: new Point(20,0) }
  const h = handle(n, "right")
  const move = translation([h])
  move(new Point(-20,20))
  assert.ok(n.left.distance(new Point(0,-10)) < 1e-6)
  move(new Point(-20,20), true)
  assert.deepEqual(n.left, new Point(-10,0))
  move(new Point())
  assert.equal(handle(n,"right"), h)
  assert.deepEqual(h.p, new Point(20,0))
  assert.equal(n.free, undefined)
})

test("a collapsed partner grows symmetrically and restores on return", () => {
  const n = { p: new Point(), left: new Point(-0.2,0), right: new Point(10,0) }
  const move = translation([handle(n,"right")])
  move(new Point(0,9), false, true)
  assert.ok(n.right.add(n.left).length() < 1e-6)
  assert.ok(Math.abs(n.right.x - n.right.y) < 1e-6)
  move(new Point())
  assert.deepEqual(n.left, new Point(-0.2,0))
})

test("single smooth handle rotates its anchor around the straight neighbour", () => {
  const n = { p: new Point(10,0), right: new Point(5,0) }
  const path = { nodes: [{ p: new Point() }, n], closed: false }
  const h = handle(n,"right")
  const move = translation([h], shapesOf(path))
  move(new Point(-15,15))
  assert.ok(n.p.distance(new Point(0,10)) < 1e-6)
  assert.deepEqual(h.p, new Point(0,15))
  move(new Point(-15,15), true)
  assert.deepEqual(n.p, new Point(10,0))
  assert.deepEqual(h.p, new Point(0,15))
})

test("moving anchors with their handles applies the translation once", () => {
  const all = knots(circle())
  const delta = new Point(14,32)
  const expected = all.map(n => n.p.add(delta))
  translation(all)(delta)
  all.forEach((n,i) => assert.ok(n.p.distance(expected[i]) < 1e-6))
})

test("pair body and outer rotation grips use screen tolerance", () => {
  const { nodes } = rectangle()
  assert.equal(frameHit(nodes.slice(0,2), new Point(50,1), 2).type, "body")
  for (const grip of frame(nodes,2).rotations) assert.equal(frameHit(nodes,grip.position,2).type, "rotate")
})

test("merge uses screen distance and preserves the first selected anchor", () => {
  const path = rectangle()
  const [a,b] = path.nodes
  b.p = new Point(3,0)
  const selected = new Set([b,a])
  assert.equal(connect(shapesOf(path), selected, true, 3), false)
  assert.equal(connect(shapesOf(path), selected, true, 2), true)
  assert.deepEqual([...selected], [b])
  assert.deepEqual(coords(path)[0], [3,0])
})

test("break requires one complete cubic including controls", () => {
  const path = circle()
  const [a,b] = path.nodes
  const [shape] = shapesOf(path)
  assert.equal(breakEdge(shape, new Set([a,b])), false)
  assert.equal(breakEdge(shape, new Set(knots(path))), false)
  const selected = new Set(edgeKnots(a,b))
  assert.equal(breakEdge(shape, selected), true)
  assert.equal(path.closed, false)
  assert.equal(path.nodes[0], b)
  assert.equal(a.right, undefined)
  assert.equal(b.left, undefined)
  assert.deepEqual([...selected], [a,b])
})

test("deleting an inserted anchor restores the source cubic", () => {
  const path = { closed: false, nodes: [
    { p: new Point(), right: new Point(0,100) },
    { p: new Point(100,0), left: new Point(0,100) }
  ] }
  removePoints(path, new Set([insertAt(path, new Point(50,75), 2)]))
  assert.equal(path.nodes.length, 2)
  assert.deepEqual(path.nodes[0].right, new Point(0,100))
  assert.deepEqual(path.nodes[1].left, new Point(0,100))
})

test("copy keeps closing edges together without bridging gaps", () => {
  const path = rectangle()
  const [a,,c,d] = path.nodes
  const copy = items => selectedParts(shapesOf(path), new Set(items))[0].paths
  assert.deepEqual(copy([a,d])[0].nodes, [d,a])
  assert.deepEqual(copy([a,c]).map(p => p.nodes.length), [1,1])
})

test("Shift pulls four selected arcs symmetrically", () => {
  const path = circle()
  const leader = segmentAt(path, new Point(85,15), 3)
  const pull = curvePull(shapesOf(path), new Set(knots(path)), leader)
  assert.equal(pull.count, 4)
  const before = path.nodes[0].right.length()
  pull.apply(new Point(10,-10), true)
  const size = path.nodes[0].right.length()
  assert.ok(size > before)
  for (const n of path.nodes) assert.ok(Math.abs(n.right.length()-size) < 0.001)
})

test("a circle can be squared and restored with a shared radius grip", () => {
  const path = circle(), selected = new Set(knots(path))
  assert.equal(corners(shapesOf(path), selected, 0.9).length, 0)
  const handles = corners(shapesOf(path), selected, 1)
  assert.equal(handles.length, 4)
  const start = handles[0].center
  const drag = roundDrag(handles, start, selected, 1)
  drag(start.add(new Point(100,0)), {})
  assert.equal(knots(path).length, 4)
  drag(start, {})
  assert.equal(knots(path).length, 12)
  assert.equal(selected.size, 12)
})

test("rounding a corner trims an adjacent cubic and restores its handles", () => {
  const path = rectangle()
  const [a,b] = path.nodes
  a.right = new Point(20,10)
  b.left = new Point(-20,0)
  b.free = true
  const selected = new Set([b])
  const handles = corners(shapesOf(path), selected, 1)
  const start = handles[0].center
  const drag = roundDrag(handles, start, selected, 1)
  drag(start.add(new Point(-6,6)), {})
  assert.equal(path.nodes.length, 5)
  assert.ok(path.nodes[0].right.x < 20)
  assert.ok(path.nodes[1].p.y > 0)
  drag(start, {})
  assert.equal(path.nodes[0], a)
  assert.deepEqual(a.right, new Point(20,10))
})

test("returning from stroke mode allows breaking the selected edge again", t => {
  const { pointer, key, geometry } = scene(t)
  key("KeyX", shift)
  key("KeyX", shift)
  pointer("pointerdown", 100, 175)
  pointer("pointerup", 100, 175)
  key("KeyB", shift)
  key("KeyA", { ctrlKey: true })
  assert.equal(geometry(), "M100 250L250 250L250 100L100 100")
})

test("marquee selection survives nudge, undo and redo", t => {
  const { pointer, key, geometry } = scene(t)
  pointer("pointerdown", 80, 80)
  pointer("pointermove", 120, 270)
  pointer("pointerup", 120, 270)
  assert.equal(geometry(), "M100 100L100 250")
  key("ArrowRight", shift)
  assert.equal(geometry(), "M110 100L110 250")
  key("KeyZ", { metaKey: true })
  assert.equal(geometry(), "M100 100L100 250")
  key("KeyZ", { metaKey: true, shiftKey: true })
  assert.equal(geometry(), "M110 100L110 250")
})

test("copy emits separate SVG paths for disconnected anchors", t => {
  const { pointer, geometry } = scene(t)
  pointer("pointerdown", 100, 100)
  pointer("pointerup", 100, 100)
  pointer("pointerdown", 250, 250, shift)
  pointer("pointerup", 250, 250, shift)
  const paths = [...geometry(true).matchAll(/ d="([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(paths.sort(), ["M100 100","M250 250"])
})

test("document round trip restores compound paths, handles, flags and paint order", () => {
  const doc = newDocument("Эскиз")
  const curve = circle()
  curve.nodes[1].free = true
  doc.objects.push(vector({ paths: [rectangle(),curve], fill: true, evenOdd: true }),
    vector({ paths: [{ nodes: [{ p: new Point(2,3) }], closed: false }], fill: false, width: 24 }))
  const loaded = parseDocument(serializeDocument(doc))
  assert.deepEqual(JSON.parse(serializeDocument(loaded)), JSON.parse(serializeDocument(doc)))
  assert.ok(loaded.objects[0].paths[1].nodes[0].right instanceof Point)
  assert.ok(Math.abs(loaded.objects[1].paths[0].nodes[0].p.length() - Math.sqrt(13)) < 1e-12)
})

test("document IDs survive edits and history while duplicates get fresh IDs", t => {
  const { editor, key } = scene(t)
  const read = () => JSON.parse(editor.exportFile().content)
  const original = read()
  key("KeyA", { metaKey: true })
  assert.deepEqual(read(), original)
  key("KeyD", { metaKey: true })
  key("ArrowRight")
  const copy = read()
  assert.equal(copy.id, original.id)
  assert.deepEqual(copy.objects[0], original.objects[0])
  assert.notEqual(copy.objects[0].id, copy.objects[1].id)
  assert.equal(copy.objects[1].paths[0].nodes[0].p.x, 101)
  key("KeyZ", { metaKey: true })
  key("KeyZ", { metaKey: true })
  assert.deepEqual(read(), original)
  key("KeyZ", { metaKey: true, shiftKey: true })
  assert.equal(read().objects[1].id, copy.objects[1].id)
})

test("opening a file is undoable and restores the previous point selection", t => {
  const { editor, pointer, key, geometry } = scene(t)
  pointer("pointerdown", 100,100)
  pointer("pointerup", 100,100)
  const doc = newDocument("Second")
  doc.objects.push(vector({ paths: [circle()], fill: true }))
  editor.openFile(serializeDocument(doc))
  assert.equal(editor.exportFile().name, "Second")
  assert.equal(geometry(), undefined)
  key("KeyZ", { ctrlKey: true })
  assert.equal(geometry(), "M100 100")
  key("KeyZ", { ctrlKey: true, shiftKey: true })
  assert.equal(editor.exportFile().name, "Second")
  key("KeyA", { ctrlKey: true })
  key("ArrowRight")
  assert.match(geometry(), /^M51 0C/)
})

test("invalid files leave the current document and undo stack untouched", t => {
  const { editor, key } = scene(t)
  const before = editor.exportFile()
  for (const change of [
    d => d.version++,
    d => d.objects.push(d.objects[0]),
    d => d.objects[0].paths[0].nodes[0].p.x = null,
    d => d.objects[0].paths = [],
    d => d.objects[0].type = "unknown",
    d => d.assets.push({})
  ]) {
    const doc = JSON.parse(before.content)
    change(doc)
    assert.throws(() => editor.openFile(JSON.stringify(doc)))
    assert.deepEqual(editor.exportFile(), before)
  }
  assert.throws(() => editor.openFile("{"))
  key("KeyZ", { ctrlKey: true })
  assert.equal(JSON.parse(editor.exportFile().content).objects.length, 0)
})

test("a pending shape cannot leak into a file or be replaced during a drag", t => {
  const { editor, pointer, key } = scene(t)
  const before = editor.exportFile()
  key("KeyR")
  pointer("pointerdown", 350,350)
  assert.equal(editor.exportFile(), undefined)
  assert.throws(() => editor.openFile(before.content))
  pointer("pointercancel", 350,350)
  assert.deepEqual(JSON.parse(editor.exportFile().content), JSON.parse(before.content))
})

test("browser file shortcuts download and reopen the same local document", async t => {
  const { editor, key } = scene(t)
  bindDocumentFiles(editor)
  const expected = JSON.parse(editor.exportFile().content)
  let link, picker
  document.createElement = tag => {
    const element = { click() { if (tag === "a") link = this; else picker = this } }
    return element
  }
  t.mock.method(globalThis, "setTimeout", () => 0)
  key("KeyS", { metaKey: true })
  assert.equal(link.download, "Untitled.magenta")
  t.after(() => URL.revokeObjectURL(link.href))
  const file = await (await fetch(link.href)).blob()
  assert.deepEqual(JSON.parse(await file.text()), expected)
  key("ArrowDown")
  key("KeyO", { ctrlKey: true })
  assert.equal(picker.accept, ".magenta")
  await picker.onchange()
  assert.notDeepEqual(JSON.parse(editor.exportFile().content), expected)
  picker.files = [new File([file],link.download)]
  await picker.onchange()
  assert.deepEqual(JSON.parse(editor.exportFile().content), expected)
})

import initCanvasKit from "canvaskit-wasm"
const skia = await initCanvasKit()

function rasterScene(t, stats) {
  const sceneState = scene(t, skia, undefined, stats)
  const { host, canvas, editor, pointer } = sceneState
  const source = skia.MakeSurface(100,50)
  source.getCanvas().clear(skia.RED)
  const snapshot = source.makeImageSnapshot()
  const file = new File([snapshot.encodeToBytes()], "sample.png", { type: "image/png" })
  snapshot.delete()
  source.dispose()
  const read = () => JSON.parse(editor.exportFile().content)
  async function insert(type = "paste", files = [file]) {
    const data = { files, getData: () => "" }
    const event = Object.assign(new Event(type, { cancelable: true }),
      { clipboardData: data, dataTransfer: data, clientX: 310, clientY: 210 })
    const target = type === "paste" ? host : canvas
    target.dispatchEvent(event)
    assert.equal(event.defaultPrevented, true)
    await new Promise(resolve => setImmediate(resolve))
  }
  function drag(x,y,u,v,mods = {}) {
    pointer("pointerdown", x,y,mods)
    pointer("pointermove", u,v,mods)
    pointer("pointerup", u,v,mods)
  }
  return { ...sceneState, read, insert, drag, file }
}

test("paste centers a PNG, draws pixels, and keeps vectors in paint order", async t => {
  const { editor, insert, read } = rasterScene(t)
  await insert()
  const doc = read()
  assert.deepEqual(doc.objects.map(o => o.type), ["vector","image"])
  assert.deepEqual(doc.objects[1].center, {x:400,y:300})
  assert.equal(doc.objects[1].width,100)
  assert.equal(doc.objects[1].height,50)
  const surface = skia.MakeSurface(800,600)
  const ctx = surface.getCanvas()
  editor.draw(ctx,1)
  const pixels = ctx.readPixels(400,300,{ width:1, height:1, colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul, colorSpace:skia.ColorSpace.SRGB })
  assert.deepEqual([...pixels],[255,0,0,255])
  surface.dispose()
})

test("drop places images at pointer, shares assets and supports delete and undo", async t => {
  const { insert, read, file, key } = rasterScene(t)
  await insert("drop",[file,file])
  const doc = read()
  assert.deepEqual(doc.objects[1].center,{x:310,y:210})
  assert.equal(doc.assets.length,1)
  assert.equal(doc.objects[1].assetId,doc.objects[2].assetId)
  assert.notEqual(doc.objects[1].id,doc.objects[2].id)
  key("Delete")
  assert.equal(read().assets.length,1)
  key("KeyZ",{ctrlKey:true})
  assert.deepEqual(read(),doc)
  key("KeyZ",{ctrlKey:true})
  assert.equal(read().assets.length,0)
  key("KeyZ",{ctrlKey:true,shiftKey:true})
  assert.deepEqual(read(),doc)
})

test("move, corner scale, rotate, resize in rotated axes, reopen and undo", async t => {
  const { insert, read, drag, editor, key } = rasterScene(t)
  await insert()
  const item = () => read().objects[1]
  drag(400,300,450,350)
  assert.deepEqual(item().center,{x:450,y:350})
  drag(500,375,600,425,shift)
  assert.equal(item().width,200)
  assert.equal(item().height,100)
  assert.deepEqual(item().center,{x:500,y:375})
  drag(604,429,446,479,shift)
  assert.ok(Math.abs(item().rotation - Math.PI/2) < 1e-6)
  drag(500,475,500,525)
  assert.ok(Math.abs(item().width - 250) < 1e-6)
  assert.ok(Math.abs(item().height - 100) < 1e-6)
  const transformed = read()
  key("Delete")
  assert.equal(read().assets.length,0)
  editor.openFile(JSON.stringify(transformed))
  assert.deepEqual(read(),transformed)
  drag(500,400,520,450)
  assert.deepEqual(item().center,{x:520,y:450})
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),transformed)
})

test("image cancellation, duplication, keyboard nudges and invalid resources", async t => {
  const { insert, read, pointer, editor, key } = rasterScene(t)
  await insert()
  const doc = read()
  pointer("pointerdown",400,300)
  pointer("pointermove",450,350)
  pointer("pointercancel",450,350)
  assert.deepEqual(read(),doc)
  key("KeyD",{ctrlKey:true})
  key("ArrowUp",shift)
  assert.equal(read().objects[2].center.y,290)
  assert.equal(read().objects[1].center.y,300)
  assert.equal(read().assets.length,1)
  const current = read()
  doc.assets[0].data = "YWJj"
  assert.throws(() => editor.openFile(JSON.stringify(doc)))
  doc.assets = []
  assert.throws(() => editor.openFile(JSON.stringify(doc)))
  assert.deepEqual(read(),current)
})

test("v1 vector documents open in the new editor", t => {
  const { editor } = scene(t)
  const doc = JSON.parse(editor.exportFile().content)
  editor.openFile(JSON.stringify({ ...doc, version: 1 }))
  assert.deepEqual(JSON.parse(editor.exportFile().content),doc)
})

test("image resize supports center scaling and crossing the opposite side", async t => {
  const { insert, read, drag, key } = rasterScene(t)
  await insert()
  drag(450,300,480,300,{altKey:true})
  const centered = read().objects[1]
  assert.deepEqual(centered.center,{x:400,y:300})
  assert.equal(centered.width,160)
  drag(400,325,400,225)
  const flipped = read().objects[1]
  assert.equal(flipped.flipY,true)
  assert.equal(flipped.height,50)
  assert.equal(flipped.rotation,0)
  key("KeyZ",{ctrlKey:true})
  assert.deepEqual(read().objects[1],centered)
})

test("clipboard item fallback reads screenshots and releases the final asset on deletion", async t => {
  const { host, read, file, key } = rasterScene(t)
  const clipboardData = { files: [], items: [{ kind:"file", getAsFile: () => file }], getData: () => "" }
  host.dispatchEvent(Object.assign(new Event("paste"),{ clipboardData }))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(read().objects[1].type,"image")
  key("Delete")
  assert.equal(read().assets.length,0)
  key("KeyZ",{ctrlKey:true})
  assert.equal(read().assets.length,1)
})

test("Alt-drag duplicates an image, keeping its original and shared resource", async t => {
  const { insert, read, drag, key } = rasterScene(t)
  await insert()
  const original = read()
  drag(400,300,460,340,{altKey:true})
  const copy = read()
  assert.deepEqual(copy.objects[1], original.objects[1])
  assert.deepEqual(copy.objects[2].center,{x:460,y:340})
  assert.equal(copy.assets.length,1)
  assert.equal(copy.objects[1].assetId,copy.objects[2].assetId)
  key("KeyZ",{ctrlKey:true})
  assert.deepEqual(read(),original)
})

test("marquee and Alt-drag copy vectors and images together in paint order", async t => {
  const { insert, read, drag, key } = rasterScene(t)
  await insert()
  const original = read()
  drag(70,70,480,350)
  drag(400,300,900,700,{altKey:true})
  const copy = read()
  assert.deepEqual(copy.objects.map(s=>s.type),["vector","image","vector","image"])
  assert.deepEqual(copy.objects.slice(0,2),original.objects)
  assert.deepEqual(copy.objects[2].paths[0].nodes[0].p,{x:600,y:500})
  assert.deepEqual(copy.objects[3].center,{x:900,y:700})
  assert.equal(copy.assets.length,1)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
  key("KeyZ",{metaKey:true,...shift})
  key("Delete")
  assert.deepEqual(read(),original)
})

test("select all and rotate a mixed frame around its shared center", async t => {
  const { insert, read, drag, key } = rasterScene(t)
  await insert()
  const original = read()
  key("KeyA",{ctrlKey:true})
  drag(454,329,158.5,391.5,shift)
  const [vector,image] = read().objects
  assert.ok(Math.abs(image.rotation - Math.PI/2) < 1e-6)
  assert.ok(Math.abs(image.center.x-187.5)<1e-6 && Math.abs(image.center.y-337.5)<1e-6)
  const p = vector.paths[0].nodes[0].p
  assert.ok(Math.abs(p.x-387.5)<1e-6 && Math.abs(p.y-37.5)<1e-6)
  key("KeyZ",{ctrlKey:true})
  assert.deepEqual(read(),original)
  key("KeyR",shift)
  assert.deepEqual(read().objects[1].center,{x:187.5,y:337.5})
})

test("Shift-click toggles images alongside selected points and supports multiple images", async t => {
  const { insert, read, drag, key } = rasterScene(t)
  await insert()
  await insert("drop")
  drag(100,100,100,100)
  drag(400,300,400,300,shift)
  drag(310,210,310,210,shift)
  key("ArrowDown",shift)
  const [vector,first,second] = read().objects
  assert.equal(vector.paths[0].nodes[0].p.y,110)
  assert.equal(vector.paths[0].nodes[1].p.y,250)
  assert.equal(first.center.y,310)
  assert.equal(second.center.y,220)
  drag(310,220,310,220,shift)
  key("ArrowRight",shift)
  assert.equal(read().objects[1].center.x,410)
  assert.equal(read().objects[2].center.x,310)
})

test("cancelling Alt-drag restores the mixed selection and leaves no extra objects", async t => {
  const { insert, read, pointer, key } = rasterScene(t)
  await insert()
  key("KeyA",{ctrlKey:true})
  const original = read()
  pointer("pointerdown",400,300,{altKey:true})
  pointer("pointermove",500,400,{altKey:true})
  key("Escape")
  pointer("pointerup",500,400)
  assert.deepEqual(read(),original)
  key("KeyD",{ctrlKey:true})
  assert.equal(read().objects.length,4)
  assert.equal(read().assets.length,1)
})

test("nonuniform group scaling preserves a rotated image through a file round trip", async t => {
  const { insert, read, drag, editor, key } = rasterScene(t)
  await insert()
  drag(454,329,418,359,shift)
  key("KeyA",{ctrlKey:true})
  const right = 400 + 75/Math.sqrt(2)
  drag(right,220,right+100,220)
  const scaled = read()
  assert.ok(Math.abs(scaled.objects[1].shear) > 0.1)
  const surface = skia.MakeSurface(800,600)
  editor.draw(surface.getCanvas(),1)
  surface.dispose()
  editor.openFile(JSON.stringify(scaled))
  assert.deepEqual(read(),scaled)
})

import { readFileSync } from "node:fs"
function textScene(t) {
  const fonts = skia.TypefaceFontProvider.Make()
  for (const [family,dir] of [["Inter","inter"],["NotoSerif","noto-serif"]]) {
    for (const weight of ["400Regular","700Bold"]) {
      const file = `node_modules/@expo-google-fonts/${dir}/${weight}/${family}_${weight}.ttf`
      registerFont(fonts,new Uint8Array(readFileSync(file)).buffer, family + (weight === "700Bold" ? "Bold" : ""))
    }
  }
  t.after(() => fonts.delete())
  const state = scene(t,skia,fonts)
  const {key,pointer,input,editor} = state
  const read = () => JSON.parse(editor.exportFile().content)
  function write(text) {
    input.value = text
    input.oninput()
    input.onkeydown({ key:"Escape", preventDefault() {} })
  }
  function create(text, width=0) {
    key("KeyT")
    pointer("pointerdown",350,300)
    pointer("pointerup",350+width,300)
    write(text)
    return read().objects.at(-1)
  }
  return { ...state, fonts, read, write, create }
}

test("T creates editable Cyrillic text, and undo removes the entire new block", t => {
  const { create, read, key, write, editor } = textScene(t)
  const item = create("Привет, Магента!")
  assert.equal(item.type,"text")
  assert.equal(item.column,undefined)
  assert.ok(item.width>200)
  assert.equal(item.center.x-item.width/2,350)
  key("KeyZ",{metaKey:true})
  assert.equal(read().objects.length,1)
  key("KeyZ",{metaKey:true,...shift})
  key("Enter")
  write("Изменения")
  assert.equal(read().objects[1].text,"Изменения")
  key("KeyZ",{ctrlKey:true})
  assert.deepEqual(read().objects[1],item)
  const content = editor.exportFile().content
  key("Delete")
  editor.openFile(content)
  assert.deepEqual(read().objects[1],item)
})

test("text box side reflows and corner scales the type, Alt-drag duplicates", t => {
  const {create,pointer,read} = textScene(t)
  const block = create("Текст с переносом на новую строку",180)
  assert.equal(block.column,180)
  assert.ok(block.height>50)
  pointer("pointerdown",530,block.center.y)
  pointer("pointerup",900,block.center.y)
  const wider = read().objects[1]
  assert.equal(wider.column,550)
  assert.ok(wider.height<block.height)
  pointer("pointerdown",900,300+wider.height)
  pointer("pointerup",1450,300+2*wider.height)
  assert.equal(read().objects[1].size,64)
  pointer("pointerdown",500,330,{altKey:true})
  pointer("pointerup",600,430,{altKey:true})
  const [,a,b]=read().objects
  assert.notEqual(a.id,b.id)
  assert.equal(a.text,b.text)
  assert.equal(b.center.x,a.center.x+100)
})

test("batch shaping resets prior text and rich styles and matches isolated layout",t=>{
  const {fonts}=textScene(t)
  const engine=textLayout(skia,fonts),reference=textLayout(skia,fonts)
  const items=["Первая","WWW","i","Next"].map(text=>({...textBlock(new Point()),text}))
  items[0].runs=[{end:6,size:60,bold:true,family:"Inter",leading:120,tracking:0}]
  items[3].bold=true
  const metrics=layout=>[layout.width,layout.height,layout.paragraph.getLongestLine()]
  const actual=engine.batch(()=>items.map(item=>engine.layout(item)))
  assert.deepEqual(actual.map(metrics),items.map(item=>metrics(reference.layout(item))))
  engine.retain(new Set())
  reference.retain(new Set())
})

test("paragraph renders local fonts, selection and caret in CanvasKit", t => {
  const {fonts} = textScene(t)
  const engine = textLayout(skia,fonts)
  const item = textBlock(new Point(),250)
  item.text = "Привет, мир!"
  item.family = "NotoSerif"
  item.bold = true
  item.align = "Center"
  item.leading = 150
  item.tracking = 2
  engine.reflow(item,new Point())
  const surface = skia.MakeSurface(300,200)
  const canvas = surface.getCanvas()
  engine.draw(canvas,item,1,{selectionStart:0,selectionEnd:6})
  engine.draw(canvas,item,1,{selectionStart:2,selectionEnd:2})
  assert.equal(engine.layout(item).paragraph.unresolvedCodepoints().length,0)
  assert.ok(engine.indexAt(item,new Point(125,20))>0)
  engine.retain(new Set())
  surface.dispose()
})

test("empty text is discarded and invalid typography cannot replace a drawing", t => {
  const {read,create,editor} = textScene(t)
  create("")
  assert.equal(read().objects.length,1)
  create("Магента")
  const doc = read()
  doc.objects[1].size = -1
  assert.throws(() => editor.openFile(JSON.stringify(doc)))
  assert.equal(read().objects[1].size,32)
})

test("editing after scaling a mixed selection preserves the new type size", t => {
  const {create,key,read,pointer,write} = textScene(t)
  const item = create("Текст",200)
  key("KeyA",{ctrlKey:true})
  const bottom = 300 + item.height
  pointer("pointerdown",550,bottom)
  pointer("pointerup",1000,100+2*(bottom-100),shift)
  const scaled = read().objects[1]
  assert.equal(scaled.size,64)
  key("Escape")
  pointer("pointerdown",scaled.center.x,scaled.center.y)
  pointer("pointerup",scaled.center.x,scaled.center.y)
  key("Enter")
  write("Слова")
  const edited = read().objects[1]
  assert.equal(edited.size,64)
  assert.equal(edited.width,scaled.width)
  assert.equal(edited.height,scaled.height)
})

test("overlapping styles merge equivalent runs and preserve independent attributes", () => {
  const block = textBlock(new Point())
  block.text = "Один два три"
  formatRange(block,5,8,{bold:true})
  formatRange(block,5,12,{size:60})
  assert.deepEqual(block.runs.map(r=>[r.end,r.bold,r.size]),[[5,false,32],[8,true,60],[12,false,60]])
  assert.equal(commonStyle(block,5,12).bold,undefined)
  assert.equal(commonStyle(block,5,12).size,60)
  formatRange(block,0,12,{bold:false})
  assert.deepEqual(block.runs.map(r=>r.end),[5,12])
  formatRange(block,0,12,{size:32})
  assert.equal(block.runs,undefined)
})

test("replacement, deletion and repeated letters track the edited UTF-16 range", () => {
  const t = textBlock(new Point())
  t.text = "🍎ааа"
  formatRange(t,3,4,{bold:true})
  replaceText(t,"🍎аааа",4,3)
  assert.deepEqual(t.runs.map(r=>r.end),[4,5,6])
  replaceText(t,"🍎ааББа",6,4)
  assert.deepEqual(t.runs.map(r=>r.end),[4,6,7])
  replaceText(t,"🍎ааа",4,4)
  assert.equal(t.runs,undefined)
})

test("mixed Cyrillic styles affect CanvasKit glyph metrics and persist in files", t => {
  const {fonts} = textScene(t)
  const engine = textLayout(skia,fonts)
  const block = textBlock(new Point())
  block.text = "Дом мир"
  engine.reflow(block)
  const width = block.width
  formatRange(block,4,7,{family:"NotoSerif",bold:true,size:72,tracking:8})
  engine.reflow(block)
  assert.ok(block.width>width)
  const {paragraph} = engine.layout(block)
  assert.equal(paragraph.unresolvedCodepoints().length,0)
  const height = i => {
    const [,top,,bottom] = paragraph.getGlyphInfoAt(i).graphemeLayoutBounds
    return bottom-top
  }
  assert.ok(height(5)>height(1))
  const doc = newDocument()
  doc.objects.push(block)
  const loaded = parseDocument(serializeDocument(doc))
  assert.deepEqual(loaded.objects[0].runs,block.runs)
  block.runs[1].end = 3
  assert.throws(()=>parseDocument(serializeDocument(doc)))
  engine.retain(new Set())
})

test("panel formatting and text edits undo independently before closing the session", t => {
  const {create,key,input,bold,family,read} = textScene(t)
  create("Лето зима")
  key("Enter")
  input.setSelectionRange(5,9)
  bold.dispatchEvent(new Event("click"))
  family.value = "NotoSerif"
  family.dispatchEvent(new Event("change"))
  const styled = read().objects[1]
  assert.deepEqual(styled.runs.map(r=>[r.end,r.family,r.bold]),[[5,"Inter",false],[9,"NotoSerif",true]])
  input.onbeforeinput({inputType:"insertText"})
  input.value = "Лето снег"
  input.setSelectionRange(9,9)
  input.oninput()
  assert.deepEqual(read().objects[1].runs,styled.runs)
  const mod = (code,shiftKey=false) => input.onkeydown({code,metaKey:true,shiftKey,preventDefault(){}})
  mod("KeyZ")
  assert.deepEqual(read().objects[1],styled)
  mod("KeyZ")
  assert.equal(read().objects[1].runs[1].family,"Inter")
  mod("KeyZ",true)
  assert.deepEqual(read().objects[1],styled)
  input.onkeydown({key:"Escape",preventDefault(){}})
  key("KeyZ",{ctrlKey:true})
  assert.equal(read().objects[1].runs,undefined)
})

test("caret formatting applies to new characters without changing surrounding text", t => {
  const {create,key,input,read} = textScene(t)
  create("abc")
  key("Enter")
  input.setSelectionRange(1,1)
  input.onkeydown({code:"KeyB",ctrlKey:true,preventDefault(){}})
  assert.equal(read().objects[1].runs,undefined)
  input.onbeforeinput({inputType:"insertText"})
  input.value="aXbc"
  input.setSelectionRange(2,2)
  input.oninput()
  assert.deepEqual(read().objects[1].runs.map(r=>[r.end,r.bold]),[[1,false],[2,true],[4,false]])
})

test("mixed text scales with its block and duplicated styles remain independent", t => {
  const {create,key,input,bold,read,pointer} = textScene(t)
  create("Лето зима",240)
  key("Enter")
  input.setSelectionRange(5,9)
  bold.dispatchEvent(new Event("click"))
  input.onkeydown({key:"Escape",preventDefault(){}})
  const item = read().objects[1]
  pointer("pointerdown",590,300+item.height)
  pointer("pointerup",830,300+2*item.height)
  assert.deepEqual(read().objects[1].runs.map(r=>r.size),[64,64])
  key("KeyD",{ctrlKey:true})
  key("Enter")
  bold.dispatchEvent(new Event("click"))
  const [,original,copy] = read().objects
  assert.deepEqual(original.runs.map(r=>r.bold),[false,true])
  assert.equal(copy.bold,true)
  assert.equal(copy.runs,undefined)
})

test("legacy v3 text opens with a uniform style", t => {
  const { create,editor,read } = textScene(t)
  const original = create("Старая версия")
  editor.openFile(JSON.stringify({...read(),version:3}))
  assert.deepEqual(read().objects[1],original)
})

test("Mod+Shift+O yields editable glyphs, preserves counters and undoes in one step", t => {
  const {create,key,read,pointer} = textScene(t)
  create("О Б")
  const text = read()
  key("KeyO",{metaKey:true,shiftKey:true})
  const converted = read()
  assert.equal(converted.objects.length,3)
  const [,o,b] = converted.objects
  assert.equal(o.type,"vector")
  assert.equal(o.paths.length,2)
  assert.ok(o.paths.every(path => path.closed && path.nodes.some(n => n.left && n.right)))
  assert.equal(b.type,"vector")
  const {x,y} = o.paths[0].nodes[0].p
  pointer("pointerdown",x,y)
  pointer("pointerup",x-40,y-50,{ctrlKey:true})
  const moved = read()
  assert.deepEqual(moved.objects[2],b)
  assert.deepEqual(moved.objects[1].paths[0].nodes[0].p,{x:x-40,y:y-50})
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),converted)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),text)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.deepEqual(read(),converted)
})

test("outlining while typing converts the full block and restores the edited text", t => {
  const {create,read,key,input,bold} = textScene(t)
  create("AБ")
  key("Enter")
  input.setSelectionRange(1,2)
  bold.dispatchEvent(new Event("click"))
  const styled = read()
  key("KeyO",{ctrlKey:true,shiftKey:true})
  assert.equal(read().objects.length,3)
  assert.ok(read().objects.every(s=>s.type==="vector"))
  key("KeyZ",{ctrlKey:true})
  assert.deepEqual(read(),styled)
})

test("outlines preserve shaped, transformed and mixed-style text at pixel level", t => {
  const {fonts} = textScene(t)
  const engine = textLayout(skia,fonts)
  const block = textBlock(new Point(),310)
  block.text = "Огонь AV\nёж fi"
  block.align = "Center"
  block.size = 46
  formatRange(block,2,7,{family:"NotoSerif",bold:true,size:58,tracking:3})
  formatRange(block,9,14,{family:"NotoSerif",size:64})
  engine.reflow(block,new Point(100,80))
  block.rotation=0.25
  block.shear=0.15
  block.flipY=true
  block.width*=1.1
  const glyphs = outlineText(block,engine.layout(block),fonts)
  const surface = skia.MakeSurface(1200,900)
  const ctx=surface.getCanvas()
  const paint=new skia.Paint()
  paint.setAntiAlias(true)
  paint.setColor(skia.BLACK)
  const pixels=()=>ctx.readPixels(0,0,{width:1200,height:900,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})
  ctx.clear(skia.TRANSPARENT)
  ctx.scale(2,2)
  engine.draw(ctx,block,2)
  const original=pixels()
  ctx.clear(skia.TRANSPARENT)
  for(const glyph of glyphs) {
    const path = skia.Path.MakeFromSVGString(pathData(glyph))
    ctx.drawPath(path,paint)
    path.delete()
  }
  const outlined=pixels()
  let ink=0, diff=0
  for(let i=3;i<outlined.length;i+=4) {
    ink+=original[i]
    diff+=Math.abs(original[i]-outlined[i])
  }
  paint.delete()
  surface.dispose()
  engine.retain(new Set())
  assert.ok(ink>0 && diff/ink<0.08, "relative alpha difference " + diff/ink)
})

test("mixed selection converts only text and preserves surrounding objects and undo", t => {
  const {create,key,read} = textScene(t)
  create("О")
  create("  ")
  create("Ё")
  key("KeyA",{ctrlKey:true})
  const original=read()
  key("KeyO",{ctrlKey:true,shiftKey:true})
  const doc=read()
  assert.deepEqual(doc.objects[0],original.objects[0])
  assert.deepEqual(doc.objects[2],original.objects[2])
  assert.deepEqual(doc.objects.map(o=>o.type),["vector","vector","text","vector"])
  key("KeyZ",{ctrlKey:true})
  assert.deepEqual(read(),original)
})

test("opening a local copy with the same ID detaches the destination, undo restores it", t => {
  const {editor,key} = scene(t)
  const server = editor.fileSession()
  editor.openFile(editor.exportFile().content)
  assert.notEqual(editor.fileSession(),server)
  key("KeyZ",{metaKey:true})
  assert.equal(editor.fileSession(),server)
})

test("TXT becomes editable text, exports as SVG outlines and saves natively", async t => {
  const {fonts} = textScene(t)
  const formats = editorFormats(skia,fonts)
  const content = await formats.read({ name:"Макет.TXT", blob:new Blob(["Тест\r\nПривет"]) })
  const doc = parseDocument(content)
  assert.equal(doc.name,"Макет")
  assert.equal(doc.objects[0].text,"Тест\nПривет")
  assert.equal(formats.write({name:doc.name,content}).name,"Макет.magenta")
  const svg = formats.write({name:doc.name,content},"svg")
  assert.match(await svg.blob.text(),/<path .*d="M/)
  assert.throws(()=>formats.write({name:doc.name,content},"txt"))
  assert.throws(()=>formats.read({name:"x.psd",blob:new Blob()}))
})

test("raster file adapter keeps original bytes and embeds them in SVG", async t => {
  const {file} = rasterScene(t)
  const formats = editorFormats(skia)
  const content = await formats.read({name:"picture.PNG",blob:file})
  const doc = parseDocument(content)
  assert.equal(doc.objects[0].type,"image")
  assert.equal(doc.assets[0].data,Buffer.from(await file.arrayBuffer()).toString("base64"))
  const svg = formats.write({name:doc.name,content},"svg")
  assert.ok((await svg.blob.text()).includes("data:image/png;base64,"+doc.assets[0].data))
})

test("Rails adapter uses the loaded revision and reports conflicts", async t => {
  const requests=[]
  t.mock.method(globalThis,"fetch",async (url,options)=>{
    requests.push({url,...options})
    return options.method === "GET" ? Response.json({id:9,name:"A",lock_version:4,content:"{}"}) :
      new Response(null,{status:409})
  })
  const server = new ServerStorageAdapter("/server_files","csrf")
  const source = await server.read({id:9,name:"A",lock_version:2})
  assert.equal(await source.blob.text(),"{}")
  await assert.rejects(server.write(source,source.current),/newer version/)
  assert.equal(requests[1].method,"PATCH")
  assert.equal(requests[1].headers["X-CSRF-Token"],"csrf")
  assert.equal(JSON.parse(requests[1].body).lock_version,4)
  const blob=new Blob(["x".repeat(256*1024)])
  await assert.rejects(server.write({name:"Плюс +%.magenta",blob},source.current,"retry"),/newer version/)
  assert.equal(requests[2].body,blob)
  assert.equal(requests[2].headers["X-Magenta-Revision"],"4")
  assert.equal(decodeURIComponent(requests[2].headers["X-Magenta-Name"]),"Плюс +%")
  assert.equal(requests[2].headers["Idempotency-Key"],"retry")
  assert.equal(requests[2].headers["Content-Type"],"application/octet-stream")
})

test("T previews the rectangle while dragging backwards and preserves both dimensions during input", t => {
  const {key,pointer,editor,read,write} = textScene(t)
  key("KeyT")
  pointer("pointerdown",620,490)
  pointer("pointermove",320,310)
  const surface=skia.MakeSurface(800,600)
  const canvas=surface.getCanvas()
  canvas.clear(skia.TRANSPARENT)
  editor.draw(canvas,1)
  const pixel=canvas.readPixels(350,310,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})
  assert.ok(pixel[3]>0)
  surface.dispose()
  pointer("pointerup",320,310)
  write("Первый ряд\nВторой ряд")
  const item=read().objects[1]
  assert.deepEqual(item.center,{x:470,y:400})
  assert.equal(item.column,300)
  assert.equal(item.fixedHeight,180)
  assert.equal(item.height,180)
  assert.equal(item.size,32)
  editor.openFile(editor.exportFile().content)
  assert.deepEqual(read().objects[1],item)
})

test("vertical edge resizes the frame and edge double-click restores automatic dimensions", t => {
  const {create,pointer,read,canvas,key} = textScene(t)
  const original=create("тест",240)
  const double=(x,y)=>canvas.dispatchEvent(Object.assign(new Event("dblclick"),{clientX:x,clientY:y}))
  pointer("pointerdown",410,300+original.height)
  pointer("pointerup",410,460)
  const fixed=read().objects[1]
  assert.equal(fixed.height,160)
  assert.equal(fixed.size,32)
  assert.equal(fixed.center.y,380)
  pointer("pointerdown",350,380)
  pointer("pointerup",300,380)
  assert.equal(read().objects[1].height,160)
  double(411,460)
  const auto=read().objects[1]
  assert.equal(auto.fixedHeight,undefined)
  assert.equal(auto.column,290)
  assert.equal(auto.height,original.height)
  double(590,auto.center.y)
  assert.equal(read().objects[1].column,undefined)
  assert.ok(read().objects[1].width<150)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read().objects[1],auto)
})

test("fixed blocks resize from the top and corner without stretching glyphs", t => {
  const {create,pointer,read,fonts,key} = textScene(t)
  const item=create("Тест",190)
  const engine=textLayout(skia,fonts)
  const height=engine.layout(item).paragraph.getHeight()
  pointer("pointerdown",405,300)
  pointer("pointerup",405,210)
  const top=read().objects[1]
  assert.equal(top.height,height+90)
  assert.equal(top.center.y+top.height/2,300+height)
  pointer("pointerdown",540,300+height)
  pointer("pointerup",700,230)
  const corner=read().objects[1]
  assert.equal(corner.height,20)
  assert.equal(corner.width,350)
  assert.equal(corner.size,item.size)
  assert.equal(engine.layout(corner).paragraph.getHeight(),height)
  assert.equal(engine.layout(corner).height,20)
  key("KeyZ",{ctrlKey:true})
  assert.deepEqual(read().objects[1],top)
  engine.retain(new Set())
})

test("edge drag during text entry can be cancelled and committed",t=>{
  const {create,key,pointer,read,write}=textScene(t)
  const item=create("текст",300)
  key("Enter")
  const bottom=300+item.height
  pointer("pointerdown",400,bottom)
  pointer("pointermove",400,500)
  pointer("pointercancel",400,500)
  assert.deepEqual(read().objects[1],item)
  pointer("pointerdown",400,bottom)
  pointer("pointerup",400,500)
  write("новый текст")
  assert.equal(read().objects[1].height,200)
})

test("Palka number edits apply to each selected size and undo in one step", t => {
  const {create,key,input,size,read} = textScene(t)
  create("abc")
  key("Enter")
  const enter = value => {
    size.value = value
    size.dispatchEvent(new Event("input"))
    size.dispatchEvent(new Event("blur"))
  }
  input.setSelectionRange(0,1)
  enter("52")
  input.setSelectionRange(0,3)
  const sizes = () => read().objects.at(-1).runs.map(run => run.size)
  assert.deepEqual(sizes(), [52,32])
  enter("+=2")
  assert.deepEqual(sizes(), [54,34])
  input.onkeydown({code:"KeyZ",metaKey:true,preventDefault(){}})
  assert.deepEqual(sizes(), [52,32])
})

test("appearance order, opacity, visibility, stroke and SVG survive document reload", async t => {
  const {editor,read,fonts} = textScene(t)
  const file = read()
  const layer = {id:"base",kind:"fill",visible:true,blendMode:"normal",color:"#ff0000"}
  file.objects[0].appearance = [layer, {...layer,id:"blue",color:"rgba(0,0,255,0.5)"},
    {...layer,id:"edge",kind:"stroke",width:12,color:"#00ff00"},
    {...layer,id:"hidden",visible:false,color:"#000000"}]
  const content = serializeDocument(parseDocument(JSON.stringify(file)))
  editor.openFile(content)
  assert.equal(editor.exportFile().content, content)
  const surface = skia.MakeSurface(800,600)
  t.after(() => surface.dispose())
  const canvas = surface.getCanvas()
  canvas.clear(skia.TRANSPARENT)
  editor.draw(canvas,1)
  const pixel = (x,y) => Array.from(canvas.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB}))
  assert.deepEqual(pixel(97,150),[0,255,0,255])
  const [r,g,b,a] = pixel(150,150)
  assert.ok(Math.abs(r-128)<=1 && !g && Math.abs(b-128)<=1 && a===255)
  const svg = await editorFormats(skia,fonts).write({content,name:"Test"},"svg").blob.text()
  assert.match(svg,/fill="#ff0000".*fill="#0000ff" opacity="0.5".*stroke="#00ff00" stroke-width="12"/)
  assert.doesNotMatch(svg,/#000000/)
  for (const invalid of [{blendMode:"url(bad)"},{color:"rgba(300,0,0,1)"},{kind:"stroke",width:-1},{id:"blue"}]) {
    file.objects[0].appearance[0] = {...layer,...invalid}
    assert.throws(() => parseDocument(JSON.stringify(file)))
  }
})

test("text fragment colors follow glyph clusters through outline conversion and undo", t => {
  const {create,editor,read,key} = textScene(t)
  create("Аб")
  const doc = parseDocument(editor.exportFile().content)
  formatRange(doc.objects[1],0,1,{color:"#ff0000"})
  formatRange(doc.objects[1],1,2,{color:"rgba(0,0,255,0.5)"})
  editor.openFile(serializeDocument(doc))
  key("KeyA",{ctrlKey:true})
  const original = read()
  key("KeyO",{ctrlKey:true,shiftKey:true})
  assert.deepEqual(read().objects.slice(1).map(o=>o.appearance[0].color),["rgba(255, 0, 0, 1)","rgba(0, 0, 255, 0.5)"])
  key("KeyZ",{ctrlKey:true})
  assert.deepEqual(read(),original)
})

test("different stacks match fills and strokes from the top without changing their order", () => {
  const stack = kinds => decodeAppearance(kinds.map((kind,i) => ({
    kind, id: String(i), width: 4, color: "#333", visible: true, blendMode: "normal"
  })))
  assert.deepEqual(sharedLayers([stack(["stroke","fill","stroke"]),stack(["stroke","fill"])]), {
    mixed: true, rows: [{kind:"stroke",indices:[2,0]},{kind:"fill",indices:[1,1]}]
  })
  assert.deepEqual(sharedLayers([stack(["fill"]),stack(["stroke"])]),{mixed:true,rows:[]})
})

test("G edits linear handles and stops with one undo per gesture and safe deletion", t => {
  const {key,pointer,editor} = scene(t)
  const read = () => JSON.parse(editor.exportFile().content).objects[0].appearance[0].gradient
  key("KeyG")
  assert.equal(read().kind,"linear")
  pointer("pointerdown",175,175)
  pointer("pointermove",180,195)
  pointer("pointerup",205,195)
  assert.equal(read().stops.length,3)
  assert.equal(read().stops[2].offset,0.7)
  assert.equal(read().stops[2].color,"rgba(149, 147, 153, 1)")
  key("KeyZ",{ctrlKey:true})
  assert.equal(read().stops.length,2)
  key("KeyZ",{ctrlKey:true,shiftKey:true})
  assert.equal(read().stops.length,3)
  pointer("pointerdown",205,195)
  pointer("pointerup",130,195)
  assert.ok(Math.abs(read().stops[2].offset-.2)<1e-6)
  key("Delete")
  key("Backspace")
  assert.equal(read().stops.length,2)
  pointer("pointerdown",250,175)
  pointer("pointerup",250,250)
  assert.deepEqual(read().end,{x:1,y:1})
  pointer("pointerdown",250,250)
  pointer("pointermove",180,230)
  pointer("pointercancel",180,230)
  assert.deepEqual(read().end,{x:1,y:1})
  key("Escape")
  key("Delete")
  assert.equal(JSON.parse(editor.exportFile().content).objects.length,0)
})

test("all gradient shaders render in CanvasKit and export with editable SVG paths", async t => {
  const {key,editor,read,fonts} = textScene(t)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const pixel = (x,y) => canvas.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[0]
  key("KeyG")
  const doc = read()
  const item = doc.objects[0].appearance[0]
  const stops = item.gradient.stops
  stops[0].color="#000000"
  stops[1].color="#ffffff"
  const center = {x:.5,y:.5}
  for (const gradient of [item.gradient,{kind:"radial",center,radius:.5,stops},{kind:"conic",center,angle:Math.PI/2,stops}]) {
    item.gradient = gradient
    editor.openFile(JSON.stringify(doc))
    const {content} = editor.exportFile()
    assert.equal(serializeDocument(parseDocument(content)),content)
    canvas.clear(skia.TRANSPARENT)
    editor.draw(canvas,1)
    if (gradient.kind==="linear") assert.ok(pixel(115,175)<40 && pixel(235,175)>215)
    if (gradient.kind==="radial") assert.ok(pixel(175,175)<10 && pixel(245,175)>220)
    if (gradient.kind==="conic") assert.ok(pixel(125,175)<75 && pixel(225,175)>180)
    const svg = await editorFormats(skia,fonts).write({content,name:"Gradient"},"svg").blob.text()
    assert.match(svg,/<path fill="url\(#magenta-gradient-/)
    assert.ok(svg.includes(gradient.kind==="conic"?"data:image/png;base64,":"<"+gradient.kind+"Gradient"))
  }
})

async function texturedScene(t) {
  const state = rasterScene(t)
  await state.insert()
  const file = state.read()
  const asset = file.assets[0].id
  const transform = {a:1,b:0,c:0,d:1,tx:0,ty:0}
  const source = file.objects.pop()
  const surface = skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas = surface.getCanvas()
  function open(texture,extra={},shared=false) {
    file.objects[0].appearance = [{id:"bitmap",kind:"fill",visible:true,blendMode:"normal",
      texture:{asset,transform,...texture},...extra}]
    state.editor.openFile(JSON.stringify({...file,objects:shared?[...file.objects,source]:file.objects}))
  }
  function draw() {
    canvas.clear(skia.TRANSPARENT)
    state.editor.draw(canvas,1)
  }
  function pixel(x,y) {
    return Array.from(canvas.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB}))
  }
  return {...state,open,draw,pixel,asset,transform}
}

test("image fit, texture opacity and bitmap strokes use the clipped Skia shader", async t => {
  const {open,draw,pixel} = await texturedScene(t)
  for (const fit of ["cover","contain","stretch","none"]) {
    open({kind:"image",fit})
    draw()
    assert.deepEqual(pixel(175,175),[255,0,0,255])
    assert.equal(pixel(175,115)[3],["cover","stretch"].includes(fit)?255:0)
    assert.equal(pixel(110,175)[3],fit==="none"?0:255)
    assert.equal(pixel(255,175)[3],0)
  }
  open({kind:"image",fit:"cover"},{opacity:.5})
  draw()
  assert.ok(Math.abs(pixel(175,175)[3]-128)<=1)
  open({kind:"pattern",repeat:"repeat",width:40,height:20},{kind:"stroke",width:12})
  draw()
  assert.equal(pixel(97,150)[3],255)
  assert.equal(pixel(175,175)[3],0)
})

test("pattern repeat axes, placement and SVG embedded resource",async t=>{
  const {open,draw,pixel,editor,read} = await texturedScene(t)
  for (const repeat of ["repeat","repeat-x","repeat-y","no-repeat"]) {
    open({kind:"pattern",repeat,width:40,height:20})
    draw()
    assert.equal(pixel(175,175)[3],255)
    assert.equal(pixel(125,175)[3],["repeat","repeat-x"].includes(repeat)?255:0)
    assert.equal(pixel(175,128)[3],["repeat","repeat-y"].includes(repeat)?255:0)
    const file=editor.exportFile()
    const svg=await editorFormats(skia).write(file,"svg").blob.text()
    assert.ok(svg.includes("data:image/png;base64,"+read().assets[0].data))
    assert.match(svg,/patternTransform="matrix\(0.4 0 0 0.4 155 165\)"/)
    assert.equal(serializeDocument(parseDocument(file.content)),file.content)
  }
})

test("pattern canvas gestures move, scale, rotate, cancel and undo without moving the path",async t=>{
  const {open,read,drag,key,pointer,draw} = await texturedScene(t)
  open({kind:"pattern",repeat:"repeat",width:80,height:40})
  key("KeyA",{ctrlKey:true})
  const original=read()
  const matrix=()=>read().objects[0].appearance[0].texture.transform
  key("KeyI")
  draw()
  drag(175,175,195,185)
  assert.equal(matrix().tx,20)
  assert.equal(matrix().ty,10)
  drag(235,205,275,225,{altKey:true})
  assert.equal(matrix().a,2)
  assert.equal(matrix().tx,20)
  drag(195,117,263,185, {shiftKey:true})
  assert.ok(Math.abs(matrix().b-2)<1e-6)
  assert.deepEqual(original.objects[0].paths,read().objects[0].paths)
  const rotated=read()
  pointer("pointerdown",195,185)
  pointer("pointermove",180,175)
  pointer("pointercancel",180,175)
  assert.deepEqual(read(),rotated)
  for (let i=0;i<3;i++) key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
})

test("a bitmap referenced by a fill survives deleting its image until the last reference is removed",async t=>{
  const {open,read,pointer,key,editor} = await texturedScene(t)
  open({kind:"image",fit:"cover"},{},true)
  pointer("pointerdown",400,300)
  pointer("pointerup",400,300)
  key("Delete")
  const original=read()
  assert.equal(original.objects.length,1)
  assert.equal(original.assets.length,1)
  assert.throws(()=>editor.openFile(JSON.stringify({...original,assets:[]})))
  key("KeyA",{metaKey:true})
  key("Delete")
  assert.equal(read().assets.length,0)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
})

function strokeScene(t) {
  const {editor,read,fonts} = textScene(t)
  const doc = read()
  const shape = doc.objects[0]
  const surface = skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas = surface.getCanvas()
  function draw(options,effects=[]) {
    shape.appearance = [{id:"ink",kind:"stroke",visible:true,blendMode:"normal",color:"#123456",width:20,...options},...effects]
    editor.openFile(JSON.stringify(doc))
    canvas.clear(skia.TRANSPARENT)
    editor.draw(canvas,1)
  }
  const alpha = (x,y) => canvas.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  const svg = () => editorFormats(skia,fonts).write(editor.exportFile(),"svg").blob.text()
  return {draw,alpha,shape,svg,editor,canvas}
}

test("inside and outside strokes clip compound contours and SVG uses the same fill rule",async t=>{
  const {draw,alpha,shape,svg} = strokeScene(t)
  const points = [[145,145],[205,145],[205,205],[145,205]]
  shape.evenOdd = true
  shape.paths.push({closed:true,nodes:points.map(([x,y])=>({p:{x,y}}))})
  const samples = () => [84,96,104,116,132,158].map(x=>alpha(x,175))
  draw({position:"center"})
  assert.deepEqual(samples(),[0,255,255,0,0,0])
  draw({position:"inside"})
  assert.deepEqual(samples(),[0,0,255,255,255,0])
  assert.match(await svg(),/<clipPath .*clip-rule="evenodd".*stroke-width="40".*clip-path="url\(#magenta-stroke-/)
  draw({position:"outside"})
  assert.deepEqual(samples(),[255,255,0,0,0,255])
  assert.match(await svg(),/<mask .*fill-rule="evenodd".*stroke-width="40".*mask="url\(#magenta-stroke-/)
})

test("caps on open paths, dash intervals, phase and dots match Skia and survive SVG export",async t=>{
  const {draw,alpha,shape,svg} = strokeScene(t)
  shape.paths = [{closed:false,nodes:[{p:{x:100,y:100}},{p:{x:250,y:100}}]}]
  draw({cap:"butt",position:"outside"})
  assert.equal(alpha(92,100),0)
  assert.equal(alpha(124,94),255)
  assert.equal(alpha(124,106),255)
  assert.doesNotMatch(await svg(),/<mask/)
  draw({cap:"square"})
  assert.equal(alpha(92,92),255)
  draw({cap:"round"})
  assert.equal(alpha(92,92),0)
  assert.equal(alpha(92,100),255)
  draw({cap:"butt",dash:[20,10],dashOffset:10})
  assert.deepEqual([105,115,125].map(x=>alpha(x,100)),[255,0,255])
  draw({cap:"round",dash:[0,40],dashOffset:0})
  assert.deepEqual([119,140,159].map(x=>alpha(x,100)),[0,255,0])
  draw({cap:"square",dash:[20,12,4,12],dashOffset:-3})
  assert.match(await svg(),/stroke-linecap="square".*stroke-dasharray="20 12 4 12" stroke-dashoffset="-3"/)
})

test("join geometry, miter limits and alignment survive Palka layer updates",async t=>{
  const {draw,alpha,svg,editor} = strokeScene(t)
  draw({join:"miter",miterLimit:4})
  assert.equal(alpha(91,91),255)
  assert.match(await svg(),/stroke-linejoin="miter".*stroke-miterlimit="4"/)
  draw({join:"bevel"})
  assert.equal(alpha(94,94),0)
  draw({join:"round"})
  assert.equal(alpha(94,94),255)
  draw({join:"miter",miterLimit:1})
  assert.equal(alpha(91,91),0)
  draw({position:"outside",dash:[10,5,3],dashOffset:-2,cap:"butt",join:"bevel"})
  const doc = parseDocument(editor.exportFile().content)
  const item = doc.objects[0]
  item.appearance = item.appearance.update("ink",{width:8,paint:"#00ffff"})
  const restored = parseDocument(serializeDocument(doc)).objects[0].appearance.get("ink")
  assert.equal(restored.position,"outside")
  assert.deepEqual(restored.dash,[10,5,3])
  assert.equal(restored.width,8)
  for (const invalid of [{position:"other"},{dash:[0,0]},{dash:[1,-1]},{join:"x"},{cap:"x"},{miterLimit:0}]) {
    assert.throws(()=>draw(invalid))
  }
})

test("aligned dotted lines keep circular caps and export the original editable centerline",async t=>{
  const {draw,alpha,svg} = strokeScene(t)
  for (const position of ["inside","outside"]) {
    draw({position,dash:[0,40],cap:"round",join:"miter"})
    const y = position==="outside" ? 90 : 110
    const dots = Array.from({length:100},(_,i)=>alpha(i+125,y))
    const start = dots.findIndex((a,i)=>i>0 && dots[i-1]<100 && a>160)
    assert.ok(start>0)
    assert.ok(dots[start+17]>200 && dots[start+23]===0)
    assert.ok(alpha(125+start+1,position==="outside"?98:101)<80)
    const result = await svg()
    assert.match(result,/stroke-width="20".*data-magenta-path="M100 100/)
  }
})

const shadow = {kind:"effect",id:"fx",visible:true,type:"shadow",color:"#ff0000",x:20,y:0,blur:0}
test("drop shadow and blur follow the painted silhouette, preserve order and export to SVG",async t=>{
  const {draw,alpha,svg,editor} = strokeScene(t)
  const blur = {...shadow,type:"blur",id:"soft",blur:12}
  draw({},[shadow])
  assert.equal(alpha(122,175),255)
  assert.equal(alpha(136,175),0)
  draw({},[{...shadow,visible:false}])
  assert.equal(alpha(122,175),0)
  draw({},[shadow,blur])
  assert.ok(alpha(133,175)>0 && alpha(133,175)<128)
  const output = await svg()
  assert.match(output,/<filter .*<feOffset .*<feGaussianBlur .*<g filter=/)
  assert.deepEqual(JSON.parse(editor.exportFile().content).objects[0].appearance.map(e=>e.id),["ink","fx","soft"])
})

test("inner shadow darkens the interior edge only, including with a soft radius",async t=>{
  const {draw,alpha,canvas,svg} = strokeScene(t)
  const red = x => canvas.readPixels(x,175,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[0]
  const inner = {...shadow,type:"inner"}
  draw({kind:"fill"},[inner])
  assert.equal(alpha(95,175),0)
  assert.equal(red(105),255)
  assert.equal(red(135),18)
  draw({kind:"fill"},[{...inner,blur:12}])
  assert.ok(red(120)>50 && red(120)<210)
  assert.equal(alpha(95,175),0)
  assert.match(await svg(),/operator="out".*operator="atop"/)
})

test("invalid effects are rejected when loading documents",()=>{
  for (const patch of [{type:"unknown"},{x:Infinity},{blur:-2},{color:null}]) {
    assert.throws(()=>decodeAppearance([{...shadow,...patch}]))
  }
})

const tween = (path,from,to,easing="linear") => ({path,keys:[{time:0,value:from,easing},{time:2,value:to}]})

test("Palka tracks independently animate anchors and relative handles without mutating geometry",()=>{
  const shape = vector({paths:[rectangle()],fill:true})
  const path = shape.paths[0], node = path.nodes[1]
  const target = ["node",node.id]
  shape.tracks = validateTracks(shape,[
    tween([...target,"p","x"],100,200),
    tween([...target,"left","x"],0,-60,"easeIn"),
    tween([...target,"right","y"],0,80,[.42,0,.58,1]),
    tween(["path",path.id,"closed"],true,false),
    tween(["transform","rotation"],0,1,"hold")
  ])
  const before = JSON.stringify(shape)
  const {item,pose} = sampleObject(shape,1)
  const n = item.paths[0].nodes[1]
  assert.equal(n.p.x,150)
  assert.ok(n.left.x<0 && n.left.x>-30)
  assert.ok(Math.abs(n.right.y-40)<.001)
  assert.equal(pose.rotation,0)
  assert.equal(item.paths[0].closed,true)
  assert.equal(sampleObject(shape,2).item.paths[0].closed,false)
  assert.equal(JSON.stringify(shape),before)
  assert.match(pathData(item),/C/)
  reverse(path,shape)
  const reversed = sampleObject(shape,1).item.paths[0].nodes.find(n=>n.id===node.id)
  assert.deepEqual(reversed.left,n.right)
  assert.deepEqual(reversed.right,n.left)
  path.nodes.splice(path.nodes.indexOf(node),1)
  pruneTracks(shape)
  assert.equal(shape.tracks.length,2)
})

test("animated shape appearance samples gradient stops, stroke and shadow including after reopening",()=>{
  const doc = newDocument()
  const shape = vector({paths:[rectangle()],fill:true})
  const fill = {id:"f",kind:"fill",visible:true,blendMode:"normal",gradient:{kind:"linear",start:{x:0,y:0},end:{x:1,y:0},
    stops:[{id:"s",color:"#000000",offset:0},{id:"z",color:"#ffffff",offset:1}]}}
  shape.appearance = decodeAppearance([fill,{kind:"stroke",id:"line",color:"#ffffff",width:2,visible:true,blendMode:"normal"},shadow])
  doc.objects.push(shape)
  shape.tracks = [
    tween(["layer","f","gradient","stop","s","color"],"#000000","#ffffff"),
    tween(["layer","f","gradient","end","x"],1,3),
    tween(["layer","line","width"],2,10),
    tween(["layer","line","opacity"],0,1),
    tween(["layer","fx","blur"],0,20)
  ]
  const loaded = parseDocument(serializeDocument(doc))
  const stack = sampleObject(loaded.objects[0],1).item.appearance
  assert.equal(stack.get("f").paint.stops[0].color.r,128)
  assert.equal(stack.get("f").paint.end.x,2)
  assert.equal(stack.get("line").width,6)
  assert.equal(stack.get("line").opacity,.5)
  assert.equal(stack.get("fx").blur,10)
  assert.equal(shape.appearance.get("f").paint.end.x,1)
})

test("animation is undoable, cloned by duplication and rendered separately from base frames",t=>{
  const {editor,read,key} = textScene(t)
  const shape = read().objects[0]
  const {animation} = editor
  const tracks = [tween(["transform","x"],0,300),tween(["transform","opacity"],1,0)]
  animation.replace(shape.id,tracks)
  assert.deepEqual(animation.tracks(shape.id),tracks)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(animation.tracks(shape.id),[])
  key("KeyZ",{metaKey:true,shiftKey:true})
  const content = editor.exportFile().content
  const surface = skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas = surface.getCanvas()
  canvas.clear(skia.TRANSPARENT)
  animation.drawFrame(canvas,1,1)
  const alpha = x=>canvas.readPixels(x,175,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  assert.equal(alpha(110),0)
  assert.ok(Math.abs(alpha(270)-128)<=1)
  assert.equal(editor.exportFile().content,content)
  key("KeyA",{metaKey:true})
  key("KeyD",{metaKey:true})
  const copy = read().objects[1]
  assert.deepEqual(copy.tracks,tracks)
  animation.replace(copy.id,[])
  assert.deepEqual(animation.tracks(shape.id),tracks)
})

test("text, image and run properties support numeric, color and discrete animation",()=>{
  const text = textBlock(new Point(10,20))
  text.text = "abc"
  text.tracks = [tween(["text"],"abc","xyz"),tween(["tracking"],0,4)]
  assert.equal(sampleObject(text,2).item.text,"xyz")
  delete text.tracks
  formatRange(text,1,2,{bold:true})
  const id = text.runs[1].id
  text.tracks = [tween(["run",id,"size"],20,40)]
  assert.equal(sampleObject(text,1).item.runs[1].size,30)
  const image = {type:"image",id:"pic",assetId:"a",center:new Point(10,20),rotation:0,width:20,height:30,
    tracks:[tween(["center","y"],20,60),tween(["flipY"],false,true)]}
  assert.equal(sampleObject(image,1).item.center.y,40)
  assert.equal(sampleObject(image,1).item.flipY,false)
  assert.equal(sampleObject(image,2).item.flipY,true)
})

test("untrusted tracks cannot address arbitrary fields, share targets or supply invalid values",()=>{
  const doc = newDocument()
  const item = vector({paths:[rectangle()],fill:true})
  doc.objects.push(item)
  const good = tween(["transform","opacity"],0,1)
  for (const tracks of [[good,good],[tween(["__proto__","x"],1,2)],[tween(["transform","opacity"],1,2)],
    [{...good,keys:[]}],[{...good,keys:[good.keys[0],good.keys[0]]}],[tween(["transform","x"],"a","b")],
    [tween(["transform","x"],1,2,"bogus")],[tween(["node","missing","p","x"],1,2)]]) {
    item.tracks = tracks
    assert.throws(()=>parseDocument(serializeDocument(doc)))
  }
  delete item.tracks
  item.paths[0].nodes[1].id=item.paths[0].nodes[0].id
  assert.throws(()=>parseDocument(serializeDocument(doc)))
})

test("individual keys are sorted, updated and removed through the editor API",t=>{
  const {editor,read} = textScene(t)
  const {animation} = editor
  const shape = read().objects[0]
  const path = ["node",shape.paths[0].nodes[0].id,"p","x"]
  assert.ok(animation.properties(shape.id).some(f=>JSON.stringify(f.path)===JSON.stringify(path)))
  animation.setKey(shape.id,path,{time:1,value:20})
  animation.setKey(shape.id,path,{time:0,value:5,easing:"hold"})
  animation.setKey(shape.id,path,{time:0,value:8})
  assert.deepEqual(animation.tracks(shape.id)[0].keys,[{time:0,value:8,easing:"hold"},{time:1,value:20}])
  animation.removeKey(shape.id,path,0)
  animation.removeKey(shape.id,path,1)
  assert.equal(read().objects[0].tracks,undefined)
})

test("joining copies preserves animation on distinct local anchors",()=>{
  const a = vector({paths:[{closed:false,nodes:[{p:new Point(0,0)},{p:new Point(20,0)}]}]})
  const b = vector(structuredClone({paths:a.paths}))
  const last = b.paths[0].nodes[1]
  b.tracks = [tween(["node",last.id,"p","y"],0,50)]
  assert.ok(connect([a,b],new Set([a.paths[0].nodes[1],b.paths[0].nodes[0]]),false,1))
  assert.equal(new Set(a.paths[0].nodes.map(n=>n.id)).size,4)
  const frame = sampleObject(a,1).item
  assert.equal(frame.paths[0].nodes[1].p.y,0)
  assert.equal(frame.paths[0].nodes[3].p.y,25)
})

test("texture animation retains assets referenced only by keys and validates references",async t=>{
  const {open,read,editor,asset} = await texturedScene(t)
  open({kind:"pattern",repeat:"repeat",width:40,height:20})
  const doc = read()
  doc.assets.push({...doc.assets[0],id:"second"})
  const item = doc.objects[0]
  const prefix = ["layer","bitmap","texture"]
  item.tracks = [tween([...prefix,"asset"],asset,"second"),tween([...prefix,"transform","tx"],0,80)]
  editor.openFile(JSON.stringify(doc))
  assert.equal(read().assets.length,2)
  const loaded = parseDocument(editor.exportFile().content)
  assert.equal(sampleObject(loaded.objects[0],2).item.appearance.get("bitmap").paint.asset,"second")
  assert.equal(sampleObject(loaded.objects[0],1).item.appearance.get("bitmap").paint.transform.tx,40)
  assert.throws(()=>editor.animation.replace(item.id,[tween([...prefix,"asset"],asset,"unknown")]))
  editor.animation.replace(item.id,[])
  assert.equal(read().assets.length,1)
})

function pngClipboard(t) {
  const writes = []
  const environment = {
    ClipboardItem: class { constructor(data) { this.data=data } },
    navigator: { clipboard: { async write(items) { writes.push(items[0].data["image/png"]) } } }
  }
  for (const [name,value] of Object.entries(environment)) {
    const old = Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>old ? Object.defineProperty(globalThis,name,old) : delete globalThis[name])
  }
  async function image() {
    const png = await writes.at(-1)
    assert.equal(png?.type,"image/png")
    const bitmap = skia.MakeImageFromEncoded(new Uint8Array(await png.arrayBuffer()))
    t.after(()=>bitmap.delete())
    const pixel = (x,y)=>Array.from(bitmap.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB}))
    return {width:bitmap.width(),height:bitmap.height(),pixel}
  }
  return {writes,image}
}

test("Cmd/Ctrl+Shift+C writes a transparent PNG of only selected objects in document coordinates",async t=>{
  const {key,insert,read,geometry} = rasterScene(t)
  const {writes,image} = pngClipboard(t)
  await insert()
  const original = read()
  key("KeyC",{metaKey:true})
  key("KeyC",{ctrlKey:true,shiftKey:true,repeat:true})
  assert.equal(writes.length,0)
  key("KeyC",{metaKey:true,shiftKey:true})
  const single = await image()
  assert.deepEqual([single.width,single.height],[100,50])
  assert.deepEqual(single.pixel(0,0),[255,0,0,255])
  key("KeyA",{ctrlKey:true})
  key("KeyC",{ctrlKey:true,shiftKey:true})
  const both = await image()
  assert.deepEqual([both.width,both.height],[350,225])
  assert.deepEqual(both.pixel(0,0),[42,38,51,255])
  assert.deepEqual(both.pixel(310,180),[255,0,0,255])
  assert.equal(both.pixel(220,100)[3],0)
  assert.match(geometry(true),/<svg/)
  assert.deepEqual(read(),original)
})

test("copy image rasterizes text, strokes and exterior shadows without selection handles",async t=>{
  const {key,create,editor,read} = textScene(t)
  const {image} = pngClipboard(t)
  create("Магента")
  const doc = read()
  const item = doc.objects[0]
  item.appearance = [{kind:"stroke",id:"s",color:"#123456",width:10,position:"outside",visible:true,blendMode:"normal"},shadow]
  editor.openFile(JSON.stringify(doc))
  key("KeyA",{metaKey:true})
  key("KeyC",{metaKey:true,shiftKey:true})
  const mixed = await image()
  assert.ok(mixed.width>340 && mixed.height>210)
  assert.deepEqual(mixed.pixel(5,70),[18,52,86,255])
  assert.deepEqual(mixed.pixel(185,70),[255,0,0,255])
  assert.equal(mixed.pixel(70,70)[3],0)
})

test("F adopts enclosed art, moving by label moves children, resizing only changes the frame",t=>{
  const {key,drag,read} = rasterScene(t)
  key("KeyF")
  drag(60,60,300,300)
  const [frame,shape]=read().objects
  assert.equal(frame.type,"frame")
  assert.equal(frame.clip,true)
  assert.equal(shape.parentId,frame.id)
  assert.deepEqual(frame.center,{x:180,y:180})
  drag(79,48,119,78)
  const [moved,child]=read().objects
  assert.deepEqual(moved.center,{x:220,y:210})
  assert.deepEqual(child.paths[0].nodes[0].p,{x:140,y:130})
  drag(340,210,270,210)
  const [resized,inside]=read().objects
  assert.equal(resized.width,170)
  assert.deepEqual(inside,child)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read().objects,[moved,child])
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read().objects,[frame,shape])
})

test("wrap selection, duplicate nested frames, delete and unframe preserve child IDs and history",async t=>{
  const {key,read,insert,editor} = rasterScene(t)
  await insert()
  const wrap=()=>key("KeyG",{ctrlKey:true,altKey:true})
  key("KeyA",{ctrlKey:true})
  wrap()
  wrap()
  const nested=read()
  const [outer,inner,art,photo]=nested.objects
  assert.deepEqual(nested.objects.map(i=>i.type),["frame","frame","vector","image"])
  assert.equal(inner.parentId,outer.id)
  assert.equal(art.parentId,inner.id)
  assert.equal(photo.parentId,inner.id)
  key("KeyD",{metaKey:true})
  key("ArrowRight")
  const [a,b,c,d]=read().objects.slice(4)
  assert.notEqual(a.id,outer.id)
  assert.equal(b.parentId,a.id)
  assert.equal(c.parentId,b.id)
  assert.equal(d.parentId,b.id)
  assert.equal(c.paths[0].nodes[0].p.x,101)
  assert.equal(d.center.x,401)
  key("Delete")
  assert.deepEqual(read(),nested)
  key("KeyA",{metaKey:true})
  key("KeyG",{metaKey:true,shiftKey:true})
  assert.equal(read().objects[0].id,inner.id)
  assert.equal(read().objects[0].parentId,undefined)
  key("KeyZ",{ctrlKey:true})
  assert.deepEqual(read(),nested)
  editor.openFile(JSON.stringify(nested))
  assert.deepEqual(read(),nested)
})

test("frame clipping applies to canvas, PNG copy and SVG while unclipped children can overflow",async t=>{
  const {key,pointer,read,editor,fonts} = textScene(t)
  const {image}=pngClipboard(t)
  key("KeyF")
  pointer("pointerdown",60,60)
  pointer("pointerup",300,300)
  const doc=read()
  doc.objects[0].width=100
  editor.openFile(JSON.stringify(doc))
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const alpha=x=>canvas.readPixels(x,175,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  canvas.clear(skia.TRANSPARENT)
  editor.animation.drawFrame(canvas,1,0)
  assert.deepEqual([alpha(110),alpha(145),alpha(240)],[0,255,0])
  const svg=await editorFormats(skia,fonts).write(editor.exportFile(),"svg").blob.text()
  assert.match(svg,/clip-path="url\(#magenta-frame-/)
  key("KeyA",{metaKey:true})
  key("KeyC",{metaKey:true,shiftKey:true})
  const png=await image()
  assert.deepEqual([png.width,png.height],[100,240])
  assert.deepEqual(png.pixel(50,90),[42,38,51,255])
  doc.objects[0].clip=false
  editor.openFile(JSON.stringify(doc))
  canvas.clear(skia.TRANSPARENT)
  editor.animation.drawFrame(canvas,1,0)
  assert.equal(alpha(110),255)
})

test("moving art through a frame boundary updates ownership without changing world coordinates",t=>{
  const {key,drag,read}=rasterScene(t)
  key("KeyF")
  drag(330,50,620,300)
  drag(175,175,475,175)
  const [frame,item]=read().objects
  assert.equal(item.parentId,frame.id)
  assert.equal(item.paths[0].nodes[0].p.x,400)
  drag(475,175,175,175)
  assert.equal(read().objects[1].parentId,undefined)
})

test("frame hierarchy rejects dangling, non-frame and cyclic parents",t=>{
  const {key,drag,read}=rasterScene(t)
  key("KeyF")
  drag(60,60,300,300)
  const doc=read()
  for (const id of ["missing",doc.objects[1].id,doc.objects[0].id]) {
    doc.objects[0].parentId=id
    assert.throws(()=>parseDocument(JSON.stringify(doc)))
  }
})

test("copy and cut preserve editable frame children, remap assets and paste into a new tree",async t=>{
  const {key,read,host,insert}=rasterScene(t)
  await insert()
  key("KeyA",{metaKey:true})
  key("KeyG",{metaKey:true,altKey:true})
  const original=read()
  const data = new Map()
  const clipboardData={setData:(k,v)=>data.set(k,v),getData:k=>data.get(k) ?? "",files:[]}
  const send=kind=>host.dispatchEvent(Object.assign(new Event(kind,{cancelable:true}),{clipboardData}))
  send("copy")
  send("paste")
  const [frame,shape,image]=read().objects.slice(3)
  assert.equal(shape.parentId,frame.id)
  assert.equal(image.parentId,frame.id)
  assert.notEqual(frame.id,original.objects[0].id)
  assert.equal(read().assets.length,1)
  assert.equal(image.assetId,original.assets[0].id)
  send("cut")
  assert.deepEqual(read(),original)
})

test("rotating a frame rotates its contents, while drawing inside assigns the new parent",t=>{
  const {key,read,drag}=rasterScene(t)
  key("KeyF")
  drag(320,100,620,400)
  key("KeyR")
  drag(360,150,460,200)
  const [outside,frame,item]=read().objects
  assert.equal(item.parentId,frame.id)
  drag(350,88,370,108)
  const moved=read().objects
  assert.deepEqual(moved[0],outside)
  assert.deepEqual(moved[2].paths[0].nodes[0].p,{x:380,y:170})
  key("KeyR",{shiftKey:true})
  const rotated=read().objects
  assert.notDeepEqual(rotated[2].paths[0].nodes[0].p,moved[2].paths[0].nodes[0].p)
  assert.deepEqual(rotated[0],outside)
})

test("the editable Bloom example opens and exports the repository cover",async t=>{
  const {editor,fonts,read} = textScene(t)
  editor.openFile(readFileSync("examples/bloom.magenta","utf8"))
  const {objects} = read()
  assert.equal(objects[0].type,"frame")
  assert.ok(objects.some(item=>item.type==="text" && item.text==="Magenta"))
  assert.ok(objects.some(item=>item.type==="vector"))
  const svg = await editorFormats(skia,fonts).write(editor.exportFile(),"svg").blob.text()
  assert.equal(svg,readFileSync("docs/cover.svg","utf8").trim())
})

test("document playback uses frame steps and loops within the work range", () => {
  assert.equal(snapTime(1.02,defaultTimeline),31/30)
  assert.equal(snapTime(-1,defaultTimeline),0)
  assert.deepEqual(playbackTime(3,1,3,defaultTimeline),{time:1,done:false})
  assert.deepEqual(playbackTime(7.51,1,3,defaultTimeline),{time:1.5,done:false})
  assert.deepEqual(playbackTime(3.1,1,3,{...defaultTimeline,loop:false}),{time:3,done:true})
})

test("timeline edits are undoable and never rescale keys", t => {
  const {editor,read,key} = textScene(t)
  const {animation} = editor
  const id = read().objects[0].id
  const tracks = [tween(["transform","x"],0,300)]
  animation.replace(id,tracks)
  assert.equal(animation.startPreview(),true)
  const settings = {duration:2,fps:24,loop:false}
  animation.setTiming(settings)
  assert.deepEqual(parseDocument(editor.exportFile().content).timeline,settings)
  assert.deepEqual(animation.tracks(id),tracks)
  key("Delete")
  assert.equal(read().objects[0].id,id)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(animation.timing(), defaultTimeline)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.deepEqual(animation.timing(),settings)
  animation.endPreview()
})

test("frame timing survives a round trip independently of document settings", () => {
  const doc = newDocument()
  doc.timeline = defaultTimeline
  const timing = {duration:3,fps:24,loop:false}
  doc.objects.push({id:"frame",type:"frame",center:new Point(0,0),width:50,height:50,
    rotation:0,name:"Scene",color:"#ffffff",clip:true,timeline:timing})
  assert.deepEqual(parseDocument(serializeDocument(doc)).objects[0].timeline,timing)
  for (const bad of [null,{...timing,fps:1.5},{...timing,duration:0},{...timing,loop:1}]) {
    assert.throws(()=>parseDocument(serializeDocument({...doc,timeline:bad})),/timeline/)
  }
})

test("key insertion samples the interpolated property and preserves base geometry",t=>{
  const {editor,read} = textScene(t)
  const {animation} = editor
  const shape = read().objects[0]
  const x = ["transform","x"]
  assert.equal(animation.valueAt(shape.id,x,0),0)
  animation.replace(shape.id,[tween(x,0,300)])
  const value = animation.valueAt(shape.id,x,1)
  assert.equal(value,150)
  animation.setKey(shape.id,x,{time:1,value})
  assert.equal(animation.valueAt(shape.id,x,.5),75)
  assert.deepEqual(read().objects[0].paths,shape.paths)
})

test("moving keys across owners is atomic and undoable in one step",t=>{
  const {editor,read,key,create} = textScene(t)
  const {animation} = editor
  const first = read().objects[0].id, second = create("Test").id
  const path = ["transform","x"]
  const group = [first,second].map(id=>({id,path,key:{time:1,value:20,easing:"easeOut"}}))
  const batch = editTracks(animation.tracks,[],group)
  animation.replaceMany(batch)
  const moved = offsetKeys(group,2,5)
  animation.replaceMany(editTracks(animation.tracks,group,moved))
  for (const id of [first,second]) assert.equal(animation.tracks(id)[0].keys[0].time,3)
  key("KeyZ",{metaKey:true})
  for (const id of [first,second]) assert.deepEqual(animation.tracks(id)[0].keys,[group[0].key])
  const invalid = editTracks(animation.tracks,group,moved)
  invalid.get(second)[0].keys[0].value = "bad"
  assert.throws(()=>animation.replaceMany(invalid))
  assert.equal(animation.tracks(first)[0].keys[0].time,1)
})

test("a group keeps spacing at boundaries and cannot overwrite unrelated keys",()=>{
  const path = ["transform","x"]
  const track = tween(path,10,20)
  const refs = track.keys.map(key=>({id:"object",path,key}))
  const read = ()=>[track]
  const moved = offsetKeys(refs,10,4)
  assert.deepEqual(moved.map(k=>k.key.time),[2,4])
  assert.deepEqual(editTracks(read,refs,moved).get("object")[0].keys,moved.map(k=>k.key))
  assert.throws(()=>editTracks(read,[],moved),/already exists/)
  assert.deepEqual(editTracks(read,refs,[]).get("object"),[])
  assert.deepEqual(track.keys.map(k=>k.time),[0,2])
})

function autoScene(t, prepare) {
  const scene = textScene(t)
  const {editor,read} = scene
  const doc = read()
  const id = doc.objects[0].id
  if (prepare) {
    prepare(doc)
    editor.openFile(JSON.stringify(doc))
  }
  const surface = skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const animation = editor.animation
  animation.startPreview()
  function show(time) {
    animation.autoKey({id,time,select(){}})
    animation.drawFrame(surface.getCanvas(),1,time)
  }
  const track = name=>animation.tracks(id).find(t=>t.path[1]===name)?.keys
  return {...scene,animation,show,track}
}

test("Auto Key records a gesture once, leaves artwork unchanged and ignores late releases",t=>{
  const {show,read,pointer,key,track} = autoScene(t)
  show(2)
  const original = read()
  pointer("pointerdown",175,175,{isPrimary:true})
  pointer("pointermove",185,195)
  show(2)
  assert.deepEqual(read(),original)
  pointer("pointercancel",185,195)
  pointer("pointerup",185,195)
  assert.deepEqual(read(),original)
  show(2)
  pointer("pointerdown",175,175,{isPrimary:true})
  pointer("pointermove",190,180)
  pointer("pointerup",235,205,{},true)
  assert.deepEqual(track("x"),[{time:0,value:0},{time:2,value:60}])
  assert.deepEqual(track("y"),[{time:0,value:0},{time:2,value:30}])
  assert.deepEqual(read().objects[0].paths,original.objects[0].paths)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
})

test("Auto Key starts from the sampled pose and preserves easing on replacement",t=>{
  const {show,pointer,track} = autoScene(t,doc=>{
    doc.objects[0].tracks=[tween(["transform","x"],0,200)]
  })
  show(1)
  pointer("pointerdown",275,175,{isPrimary:true})
  pointer("pointerup",325,175)
  assert.deepEqual(track("x").map(k=>k.value),[0,150,200])
  assert.equal(track("y"),undefined)
  show(0)
  pointer("pointerdown",175,175,{isPrimary:true})
  pointer("pointerup",205,175)
  assert.deepEqual(track("x")[0],{time:0,value:30,easing:"linear"})
})

test("Auto Key compensates for the opposite corner when resizing and snaps rotation",t=>{
  const {show,pointer,track} = autoScene(t)
  show(1)
  pointer("pointerdown",175,175,{isPrimary:true})
  pointer("pointerup",175,175)
  pointer("pointerdown",250,250,{isPrimary:true})
  pointer("pointerup",325,325)
  assert.equal(track("scaleX")[1].value,1.5)
  assert.equal(track("scaleY")[1].value,1.5)
  assert.equal(track("x")[1].value,37.5)
  assert.equal(track("y")[1].value,37.5)
  show(1)
  pointer("pointerdown",212.5,77,{isPrimary:true})
  pointer("pointerup",350,217,{shiftKey:true})
  assert.equal(track("rotation")[1].value,Math.PI/2)
})

test("Auto Key resolves child translation in an animated frame's coordinate system",t=>{
  const {show,pointer,track,read} = autoScene(t,doc=>{
    doc.objects[0].parentId="parent"
    doc.objects.unshift({type:"frame",name:"Parent",id:"parent",center:{x:175,y:175},
      width:200,height:200,rotation:0,color:"#ffffff",clip:true,
      tracks:[tween(["transform","rotation"],0,Math.PI/2),tween(["transform","x"],0,180)]})
  })
  show(2)
  pointer("pointerdown",355,175,{isPrimary:true})
  pointer("pointerup",355,235)
  assert.equal(track("x")[1].value,60)
  assert.equal(track("y"),undefined)
  assert.equal(read().objects[0].tracks.length,2)
})

test("point Auto Key edits a sampled anchor without touching base artwork or handle offsets",t=>{
  const {read,show,pointer,key} = autoScene(t,doc=>{
    const item = doc.objects[0]
    const node = item.paths[0].nodes[0]
    node.right = {x:30,y:0}
    node.left = {x:-30,y:0}
    item.tracks = [tween(["node",node.id,"p","x"],100,200)]
  })
  const before = read()
  show(1)
  pointer("pointerdown",150,100,{isPrimary:true})
  pointer("pointermove",155,105)
  show(1)
  assert.deepEqual(read(),before)
  pointer("pointerup",170,135,{},true)
  const shape = read().objects[0]
  assert.deepEqual(shape.paths,before.objects[0].paths)
  assert.equal(shape.tracks.length,2)
  assert.deepEqual(shape.tracks[0].keys.map(k=>k.value),[100,170,200])
  assert.deepEqual(shape.tracks[1].keys,[{time:0,value:100},{time:1,value:135}])
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),before)
})

test("smooth handle Auto Key records the affected partner, Alt detaches and cancel discards",t=>{
  const {read,show,pointer,key} = autoScene(t,doc=>{
    const node = doc.objects[0].paths[0].nodes[0]
    node.left = {x:-40,y:0}
    node.right = {x:30,y:0}
  })
  const original = read()
  function drag(altKey, cancel=false) {
    show(2)
    pointer("pointerdown",130,100,{isPrimary:true,altKey})
    pointer("pointermove",130,130,{altKey})
    show(2)
    if (cancel) pointer("pointercancel",130,130)
    pointer("pointerup",130,130,{altKey})
  }
  drag(false,true)
  assert.deepEqual(read(),original)
  drag(false)
  const tracks = read().objects[0].tracks
  assert.deepEqual(tracks.map(k=>k.path.slice(2)),[["left","x"],["left","y"],["right","y"]])
  assert.ok(Math.abs(tracks[1].keys[1].value+40/Math.sqrt(2)) < 1e-8)
  key("KeyZ",{metaKey:true})
  drag(true)
  const detached = read().objects[0].tracks
  assert.deepEqual(detached.map(k=>k.path.slice(2)),[["right","y"],["free"]])
  assert.deepEqual(detached[1].keys,[{time:0,value:false},{time:2,value:true}])
})

test("point Auto Key supports multi-selection and creating handles on a corner",t=>{
  const {read,show,pointer,key,animation} = autoScene(t)
  show(1)
  pointer("pointerdown",100,100,{isPrimary:true})
  pointer("pointerup",100,100)
  pointer("pointerdown",250,100,{isPrimary:true,shiftKey:true})
  pointer("pointerup",250,100,{shiftKey:true})
  pointer("pointerdown",100,100,{isPrimary:true})
  pointer("pointerup",120,102,{shiftKey:true})
  const group = read().objects[0].tracks
  assert.deepEqual(group.map(t=>t.path.slice(2)),[["p","x"],["p","x"]])
  assert.deepEqual(group.map(t=>t.keys[1].value),[100+Math.hypot(20,2),250+Math.hypot(20,2)])
  key("KeyZ",{ctrlKey:true})
  animation.autoKey()
  show(1)
  pointer("pointerdown",100,100,{isPrimary:true,altKey:true})
  pointer("pointerup",140,100,{altKey:true})
  const handles = read().objects[0].tracks
  assert.deepEqual(handles.map(t=>t.path.slice(2)),[["left","x"],["right","x"]])
  assert.deepEqual(handles.map(t=>t.keys.map(k=>k.value)),[[0,-40],[0,40]])
})

test("point edits invert the sampled object scale and parent rotation",t=>{
  const {show,pointer,read} = autoScene(t,doc=>{
    doc.objects[0].parentId="parent"
    doc.objects[0].tracks=[tween(["transform","scaleX"],1,.5),tween(["transform","scaleY"],1,.5)]
    doc.objects.unshift({type:"frame",name:"Parent",id:"parent",center:{x:175,y:175},
      width:200,height:200,rotation:0,color:"#ffffff",clip:true,
      tracks:[tween(["transform","rotation"],0,Math.PI/2),tween(["transform","x"],0,180)]})
  })
  show(2)
  pointer("pointerdown",392.5,137.5,{isPrimary:true})
  pointer("pointerup",392.5,147.5)
  const tracks = read().objects[1].tracks
  assert.equal(tracks.length,3)
  assert.deepEqual(tracks[2].path.slice(2),["p","x"])
  assert.equal(tracks[2].keys[1].value,120)
})

test("Animate switches between body, overlapping point and segment without mode changes",t=>{
  const {show,pointer,read,track} = autoScene(t)
  show(2)
  pointer("pointerdown",175,175,{isPrimary:true})
  pointer("pointerup",205,175)
  assert.equal(track("x")[1].value,30)
  show(2)
  pointer("pointerdown",130,100,{isPrimary:true,shiftKey:true})
  pointer("pointerup",130,120,{shiftKey:true})
  assert.equal(track("scaleY"),undefined)
  const shape = read().objects[0]
  assert.deepEqual(shape.tracks[1].path,["node",shape.paths[0].nodes[0].id,"p","y"])
  assert.equal(shape.tracks[1].keys[1].value,120)
  show(2)
  pointer("pointerdown",205,250,{isPrimary:true})
  pointer("pointerup",205,265)
  const after = read().objects[0]
  assert.deepEqual(after.tracks.slice(2).map(t=>t.keys[1].value),[265,265])
  assert.deepEqual(after.paths,shape.paths)
})

test("Animate pulls a curved segment with the same handle constraints as Move",t=>{
  const {show,pointer,read,key} = autoScene(t,doc=>{
    const nodes = doc.objects[0].paths[0].nodes
    nodes[3].right = {x:0,y:-60}
    nodes[0].left = {x:0,y:-60}
  })
  const before = read()
  show(1)
  pointer("pointerdown",175,55,{isPrimary:true})
  pointer("pointerup",175,35)
  const tracks = read().objects[0].tracks
  assert.deepEqual(tracks.map(t=>t.path.slice(2)),[["left","y"],["right","y"]])
  assert.deepEqual(tracks.map(t=>t.keys[1].value),[-80,-80])
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),before)
})

test("appearance recording separates structural changes from continuous properties and reopens",()=>{
  const doc = newDocument()
  const shape = vector({paths:[rectangle()],fill:true})
  const base = {id:"f",kind:"fill",visible:true,blendMode:"normal",color:"#222222"}
  const gradient = {id:"f",kind:"fill",visible:true,blendMode:"normal",gradient:{
    kind:"linear",start:{x:0,y:0},end:{x:1,y:0},stops:[{id:"a",offset:0,color:"#000000"},{id:"b",offset:1,color:"#ffffff"}]}}
  const line = {id:"s",kind:"stroke",visible:true,color:"#ff0000",width:2,blendMode:"normal"}
  shape.appearance=decodeAppearance([base])
  doc.objects.push(shape)
  const edit = (time,stack)=>{
    const before = sampleObject(shape,time).item
    const changes = paintChanges(before,{...before,appearance:decodeAppearance(stack)})
    shape.tracks=validateTracks(shape,recordChanges(shape.tracks ?? [],time,changes))
  }
  edit(0,[gradient,line,shadow])
  const next=structuredClone(gradient)
  next.gradient.stops[0].color="#ffffff"
  next.gradient.stops[0].offset=.5
  next.gradient.end.x=3
  edit(2,[next,{...line,width:10},{...shadow,blur:20}])
  edit(3,[base])
  const saved = parseDocument(serializeDocument(doc)).objects[0]
  assert.equal(saved.appearance.items.length,1)
  const sample = sampleObject(saved,1).item.appearance
  assert.equal(sample.get("fx").blur,10)
  assert.equal(sample.get("s").width,6)
  assert.equal(sample.get("f").paint.stops[0].color.r,128)
  assert.equal(sample.get("f").paint.stops[0].offset,.25)
  assert.equal(sample.get("f").paint.end.x,2)
  assert.equal(sampleObject(saved,3).item.appearance.items.length,1)
  assert.throws(()=>validateTracks(saved,[tween(["appearance"],"invalid","[]")]))
})

test("Auto Key side drag wraps a paragraph without scaling and undo restores the base",t=>{
  const {create,editor,read,pointer,key} = textScene(t)
  const block = create("Текст с переносом на новую строку",240)
  const original = read()
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const a=editor.animation
  a.startPreview()
  function draw() {
    a.autoKey({id:block.id,time:2,select(){}})
    a.drawFrame(surface.getCanvas(),1,2)
  }
  draw()
  pointer("pointerdown",590,block.center.y,{isPrimary:true})
  pointer("pointermove",500,block.center.y)
  draw()
  pointer("pointerup",470,block.center.y)
  const tracks=a.tracks(block.id)
  assert.deepEqual(tracks.map(t=>t.path),[["width"]])
  assert.deepEqual(tracks[0].keys,[{time:0,value:240},{time:2,value:120}])
  const item=sampleObject(parseDocument(editor.exportFile().content).objects[1],1).item
  assert.equal(item.column,180)
  assert.equal(item.size,block.size)
  assert.equal(read().objects[1].column,240)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
})

test("variable axes change actual glyph metrics and persist on animated text and runs",t=>{
  const {fonts}=textScene(t)
  for(const family of ["Inter","NotoSerif"]) for(const italic of [false,true]) {
    const bytes=readFileSync("app/assets/fonts/"+family+(italic?"-Italic":"")+"-Variable.ttf")
    registerFont(fonts,Uint8Array.from(bytes).buffer,family+(italic?"Italic":"")+"Variable")
  }
  const engine=textLayout(skia,fonts)
  const block=textBlock(new Point())
  block.text="Текст Variable"
  function width(style) {
    Object.assign(block,style)
    engine.reflow(block)
    return block.width
  }
  assert.notEqual(width({weight:100}),width({weight:900}))
  assert.notEqual(width({opticalSize:14}),width({opticalSize:32}))
  assert.ok(width({family:"NotoSerif",fontWidth:65})<width({fontWidth:100}))
  const next={...block,weight:400,fontWidth:70,italic:true,vertical:"Bottom"}
  block.tracks=recordChanges([],2,textChanges(block,next))
  const doc=newDocument()
  doc.objects.push(block)
  const saved=parseDocument(serializeDocument(doc)).objects[0]
  const middle=sampleObject(saved,1).item
  assert.equal(middle.weight,650)
  assert.equal(middle.fontWidth,85)
  assert.equal(middle.italic,false)
  const final=sampleObject(saved,2).item
  assert.equal(final.vertical,"Bottom")
  assert.equal(final.italic,true)
  engine.reflow(final)
  assert.ok(outlineText(final,engine.layout(final),fonts).length>5)
  delete block.tracks
  formatRange(block,0,5,{weight:225,italic:true})
  assert.equal(parseDocument(serializeDocument(doc)).objects[0].runs[0].weight,225)
  block.weight=901
  assert.throws(()=>parseDocument(serializeDocument(doc)))
})

test("editing an outgoing curve preserves adjacent keys and undo restores linear timing",t=>{
  const {editor,read,key} = textScene(t)
  const {animation} = editor
  const id = read().objects[0].id
  const path = ["transform","x"]
  animation.replace(id,[{path,keys:[{time:0,value:0},{time:2,value:100,easing:"hold"},{time:4,value:150}]}])
  const easing = [.25,1.5,.75,1.5]
  animation.setKey(id,path,{time:0,value:0,easing})
  assert.ok(Math.abs(animation.valueAt(id,path,1)-125)<1e-5)
  assert.equal(animation.valueAt(id,path,3),100)
  assert.deepEqual(animation.tracks(id)[0].keys[0].easing,easing)
  key("KeyZ",{metaKey:true})
  assert.equal(animation.valueAt(id,path,1),50)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.deepEqual(animation.tracks(id)[0].keys[0].easing,easing)
})

test("motion paths use distance along a cubic, share easing and round-trip in native files",t=>{
  const {editor,read} = textScene(t)
  const {animation} = editor
  const id = read().objects[0].id
  const x = ["transform","x"], y = ["transform","y"]
  const horizontal = tween(x,0,120)
  horizontal.keys[0].motion = [0,-100,0,-100]
  animation.replace(id,[horizontal,tween(y,0,0)])
  assert.ok(Math.abs(animation.valueAt(id,x,1)-60)<.01)
  assert.ok(Math.abs(animation.valueAt(id,y,1)+75)<.01)
  const saved = parseDocument(JSON.stringify(read())).objects[0]
  assert.deepEqual(saved.tracks[0].keys[0].motion,[0,-100,0,-100])
  assert.equal(sampleObject(saved,1).pose.y,animation.valueAt(id,y,1))
  animation.setKey(id,y,{time:0,value:0,easing:"easeIn"})
  assert.equal(animation.tracks(id)[0].keys[0].easing,"easeIn")
  assert.ok(animation.valueAt(id,x,1)<60)
  animation.setKey(id,x,{time:0,value:0,easing:"hold"})
  assert.equal(animation.valueAt(id,x,1),0)
  assert.equal(animation.valueAt(id,y,1),0)
  assert.equal(animation.valueAt(id,x,2),120)
})

test("inserting a position key splits the path and timing in one undo step",t=>{
  const {editor,read,key} = textScene(t)
  const {animation} = editor
  const id = read().objects[0].id
  const x = ["transform","x"], y = ["transform","y"]
  const horizontal = tween(x,0,300,"easeInOut")
  horizontal.keys[0].motion = [100,-125,-100,0]
  animation.replace(id,[horizontal,tween(y,0,0,"easeInOut")])
  const sample = ()=>[.2,.7,1,1.5,1.9].flatMap(time=>[x,y].map(axis=>animation.valueAt(id,axis,time)))
  const before = sample()
  animation.setKey(id,x,{time:.7,value:animation.valueAt(id,x,.7)})
  const tracks = animation.tracks(id)
  assert.deepEqual(tracks.map(track=>track.keys.map(k=>k.time)),[[0,.7,2],[0,.7,2]])
  assert.ok(tracks[0].keys[1].motion)
  sample().forEach((value,i)=>assert.ok(Math.abs(value-before[i])<.05))
  key("KeyZ",{metaKey:true})
  assert.deepEqual(sample(),before)
})

test("motion handles reject invalid values and non-position tracks",()=>{
  const shape = vector({paths:[rectangle()],fill:true})
  for (const [axis,motion] of [["y",[1,2,3,4]],["rotation",[1,2,3,4]],["x",[1,2,3]],["x",[0,0,NaN,0]]]) {
    const track = tween(["transform",axis],0,1)
    track.keys[0].motion = motion
    assert.throws(()=>validateTracks(shape,[track]),/Invalid motion handles/)
  }
})

test("auto orientation follows a cubic tangent even at eased stops and adds rotation only once",()=>{
  const shape = vector({paths:[rectangle()],fill:true,autoOrient:true})
  const horizontal = tween(["transform","x"],0,120,"easeInOut")
  horizontal.keys[0].motion = [0,-100,0,-100]
  shape.tracks = validateTracks(shape,[horizontal,tween(["transform","y"],0,0,"easeInOut"),
    tween(["transform","rotation"],.1,.3)])
  for (const [time,angle] of [[0,-Math.PI/2+.1],[1,.2],[2,Math.PI/2+.3],[3,Math.PI/2+.3]])
    assert.ok(Math.abs(sampleObject(shape,time).pose.rotation-angle)<1e-5)
  assert.equal(sampleObject({...shape,autoOrient:false},1).pose.rotation,.2)
})

test("orientation resolves an outgoing corner, a pause and a reversal independently of seek order",()=>{
  const shape = vector({paths:[rectangle()],fill:true,autoOrient:true})
  const track = (axis,values)=>({path:["transform",axis],keys:values.map((value,time)=>({time,value,easing:"easeInOut"}))})
  shape.tracks = validateTracks(shape,[track("x",[0,0,0,-40,-40]),track("y",[0,100,100,100,0])])
  for (const [time,angle] of [[4,-Math.PI/2],[1.5,Math.PI/2],[0,Math.PI/2],[2,Math.PI],[3,-Math.PI/2],[1,Math.PI/2]])
    assert.ok(Math.abs(sampleObject(shape,time).pose.rotation-angle)<1e-5)
  shape.tracks = validateTracks(shape,[tween(["transform","x"],0,100,"hold")])
  assert.equal(sampleObject(shape,1).pose.rotation,0)
})

test("auto orientation belongs to the object, survives file loading and undo, and creates no rotation keys",t=>{
  const {editor,read,key} = textScene(t)
  const {animation} = editor
  const id = read().objects[0].id
  animation.replace(id,[tween(["transform","y"],0,-120)])
  animation.setAutoOrient(id,true)
  const doc = read()
  const item = parseDocument(JSON.stringify(doc)).objects[0]
  assert.equal(item.autoOrient,true)
  assert.equal(item.tracks.length,1)
  assert.equal(sampleObject(item,1).pose.rotation,-Math.PI/2)
  assert.equal(animation.valueAt(id,["transform","rotation"],1),0)
  key("KeyZ",{metaKey:true})
  assert.equal(animation.owners()[0].autoOrient,false)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.equal(animation.owners()[0].autoOrient,true)
  doc.objects[0].autoOrient="true"
  assert.throws(()=>parseDocument(JSON.stringify(doc)))
})

test("orientation follows reversed progress after overshoot and independently eased axes",()=>{
  const shape = vector({paths:[rectangle()],fill:true,autoOrient:true})
  const horizontal = tween(["transform","x"],0,120,[.25,1.5,.75,1.5])
  horizontal.keys[0].motion = [40,0,-40,0]
  shape.tracks = validateTracks(shape,[horizontal,tween(["transform","y"],0,0)])
  assert.equal(sampleObject(shape,.5).pose.rotation,0)
  assert.equal(Math.abs(sampleObject(shape,1.9).pose.rotation),Math.PI)
  shape.tracks = validateTracks(shape,[tween(["transform","x"],0,120,"easeIn"),
    tween(["transform","y"],0,120,"easeOut")])
  assert.ok(sampleObject(shape,.5).pose.rotation>Math.PI/4)
  assert.ok(sampleObject(shape,1.5).pose.rotation<Math.PI/4)
})

test("nested clocks sample each parent frame, inherit through containers, loop and hold",()=>{
  const outer = {id:"outer",type:"frame",name:"Scene",timeline:{duration:3,fps:4,loop:true}}
  const group = {id:"group",type:"frame",name:"Group",parentId:"outer"}
  const inner = {id:"inner",type:"frame",name:"Card",parentId:"group",timeline:{duration:1,fps:10,loop:true}}
  const peer = {id:"peer",type:"frame",name:"Still",timeline:{duration:1.15,fps:10,loop:false}}
  const items = [outer,group,inner,{id:"art",type:"vector",parentId:"inner"},peer]
  const times = frameTimes(items,4.49)
  assert.deepEqual([...times.values()],[4.49,1.25,1.25,.2,1.15])
  assert.equal(localTime(.3,{duration:.1,fps:30,loop:true}),0)
  assert.deepEqual([...timelineScopes(items,defaultTimeline).members],["outer","peer"])
  const local = timelineScopes(items,defaultTimeline,"outer")
  assert.deepEqual([...local.members],["group","inner"])
  assert.equal(local.scopes.get("group").timing,outer.timeline)
  assert.equal(local.scopes.get("inner").label,"Scene / Group / Card")
  const isolated = frameTimes(items,1,{id:"inner",frozen:times})
  assert.deepEqual([...isolated.values()],[4.49,1.25,1.25,1,1.15])
  const inside = frameTimes(items,2.5,{id:"outer",frozen:times})
  assert.deepEqual([...inside.values()],[4.49,2.5,2.5,.5,1.15])
})

test("frame timing edits and inheritance have their own undo and preserve child keys",t=>{
  const {editor,key,read} = textScene(t)
  const {animation} = editor
  const scene = read(), child = scene.objects[0]
  child.parentId = "container"
  child.tracks = [tween(["transform","x"],0,300)]
  scene.objects.unshift({id:"container",type:"frame",name:"Scene",width:500,height:400,
    center:{x:250,y:200},rotation:0,clip:true,color:"#ffffff"})
  editor.openFile(JSON.stringify(scene))
  const timing = {duration:1,fps:12,loop:false}
  animation.setTiming(timing,"container")
  assert.deepEqual(animation.timing(),defaultTimeline)
  assert.deepEqual(animation.timelines().scopes.get("container").timing,timing)
  assert.deepEqual(animation.tracks(child.id),child.tracks)
  assert.throws(()=>animation.setTiming(timing,child.id))
  animation.setTiming(undefined,"container")
  assert.equal(read().objects[0].timeline,undefined)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read().objects[0].timeline,timing)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(animation.timelines().scopes.get("container").timing,defaultTimeline)
})

test("rendering keeps the frame on the parent clock and samples content at the local playhead",t=>{
  const {editor} = textScene(t)
  const doc = newDocument()
  const block = {type:"frame",name:"Box",width:500,height:300,center:new Point(260,175),
    rotation:0,clip:true,color:"#ffffff"}
  doc.objects.push({...block,id:"parent",timeline:{duration:1,fps:4,loop:true},
    tracks:[tween(["transform","x"],0,80)]},
    {...block,id:"child",parentId:"parent",center:new Point(100,175),width:20,height:20,color:"#000000",
      tracks:[tween(["transform","x"],0,400)]})
  editor.openFile(serializeDocument(doc))
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const red=x=>canvas.readPixels(x,175,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[0]
  const a=editor.animation
  a.drawFrame(canvas,1,1.4)
  assert.deepEqual([red(206),red(236),red(436)],[0,255,255])
  a.startPreview()
  assert.equal(a.previewTimeline("parent",1.4),.25)
  a.drawFrame(canvas,1,1)
  assert.deepEqual([red(206),red(356)],[255,0])
  a.previewTimeline("",1)
  a.drawFrame(canvas,1,1.4)
  assert.equal(red(206),0)
})

test("the nested timeline example runs three independent cycles",()=>{
  const doc = parseDocument(readFileSync("docs/nested-timelines.magenta","utf8"))
  const poses = time=>{
    const clocks = frameTimes(doc.objects,time)
    return doc.objects.map(item=>sampleObject(item,clocks.get(item.parentId ?? "")).pose)
  }
  const [stage,card,tile] = poses(1.5)
  assert.ok(stage.x>0 && stage.x<120)
  assert.equal(card.x,180)
  assert.ok(Math.abs(tile.rotation-Math.PI)<1e-6)
  assert.deepEqual(poses(3).map(p=>p.x),[120,0,0])
  assert.equal(poses(3)[2].rotation,0)
})

test("parent clip offset, speed and reverse use local frames and hold at both boundaries",()=>{
  const timing = {duration:3,fps:10,loop:false}
  const playback = {start:1,speed:2,reverse:false}
  const samples = p=>[0,1,1.14,2,2.5,4].map(t=>clipTime(t,timing,p))
  assert.deepEqual(samples(playback),[0,0,.2,2,3,3])
  assert.deepEqual(samples({...playback,reverse:true}),[3,3,2.8,1,0,0])
  assert.equal(clipTime(0,timing,{start:-.5,speed:.5,reverse:false}),.2)
  assert.equal(clipTime(2.5,{...timing,loop:true},playback),0)
  assert.equal(clipTime(2.5,{...timing,loop:true},{...playback,reverse:true}),3)
})

test("retiming composes down the tree while local editing bypasses only the active clip",()=>{
  const items = [
    {id:"outer",type:"frame",timeline:defaultTimeline,playback:{start:1,speed:2,reverse:true}},
    {id:"inner",type:"frame",parentId:"outer",timeline:defaultTimeline,playback:{start:1,speed:.5,reverse:false}},
    {id:"peer",type:"frame",timeline:defaultTimeline}
  ]
  const frozen = frameTimes(items,2)
  assert.deepEqual([...frozen.values()],[2,3,1,2])
  assert.deepEqual([...frameTimes(items,4,{id:"outer",frozen}).values()],[2,4,1.5,2])
  assert.deepEqual([...frameTimes(items,5,{id:"inner",frozen}).values()],[2,3,5,2])
  const draft={id:"outer",timing:defaultTimeline,playback:{start:1,speed:1,reverse:false}}
  assert.deepEqual([...frameTimes(items,2,undefined,draft).values()],[2,1,0,2])
  assert.deepEqual([...frameTimes(items,2).values()],[2,3,1,2])
})

test("retiming an inherited frame is undoable, survives save, and never rewrites local keys",t=>{
  const {editor,read,key} = textScene(t)
  const {animation} = editor
  const scene = parseDocument(readFileSync("docs/nested-timelines.magenta","utf8"))
  delete scene.objects[1].timeline
  editor.openFile(serializeDocument(scene))
  const before = read()
  const playback = {start:-.75,speed:1.5,reverse:true}
  animation.setPlayback("card",playback)
  const saved = parseDocument(editor.exportFile().content)
  assert.deepEqual(saved.objects[1].timeline,scene.objects[0].timeline)
  assert.deepEqual(saved.objects[1].playback,playback)
  assert.deepEqual(saved.objects.map(o=>o.tracks),scene.objects.map(o=>o.tracks))
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),before)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.deepEqual(read().objects[1].playback,playback)
  animation.setTiming(undefined,"card")
  assert.equal(read().objects[1].playback,undefined)
  for (const bad of [{speed:0},{speed:-1},{start:"2"},{reverse:1}]) {
    const invalid = {...playback,...bad}
    assert.throws(()=>animation.setPlayback("card",invalid),/playback/)
    saved.objects[1].playback=invalid
    assert.throws(()=>parseDocument(serializeDocument(saved)),/playback/)
  }
})

test("time remapping samples Palka easing in parent seconds, including holds, rewinds and endpoints",()=>{
  const doc = parseDocument(readFileSync("docs/nested-timelines.magenta","utf8"))
  const stage = doc.objects[0]
  stage.playback = {start:4,speed:2,reverse:true}
  const keys = [
    {time:0,value:0,easing:[.42,0,1,1]},
    {time:2,value:3,easing:"hold"},
    {time:3,value:3},{time:4,value:1},{time:5,value:1}
  ]
  stage.tracks = validateTracks(stage,[...stage.tracks,{path:["timeRemap"],keys}])
  const at=t=>frameTimes(doc.objects,t).get("stage")
  assert.equal(at(0),0)
  assert.ok(at(1)>0 && at(1)<1.5)
  assert.deepEqual([2,2.5,3,3.5,4,5,6].map(at),[3,3,3,2,1,1,1])
  assert.equal(frameTimes(doc.objects,3.75).get("card"),.5)
  const frozen=frameTimes(doc.objects,2)
  assert.equal(frameTimes(doc.objects,.25,{id:"stage",frozen}).get("stage"),.25)
  const draft={...stage,tracks:[tween(["timeRemap"],1,2)]}
  assert.equal(frameTimes(doc.objects,1,undefined,undefined,draft).get("stage"),1.5)
  assert.equal(at(2),3)
  assert.equal(sampleObject(stage,3).pose.x,120)
})

test("Time Remap restores clip settings when muted and retains custom keys across saves and undo",t=>{
  const {editor,key,read} = textScene(t)
  const a=editor.animation
  editor.openFile(readFileSync("docs/nested-timelines.magenta","utf8"))
  a.setPlayback("stage",{start:1,speed:2,reverse:true})
  const path=["timeRemap"]
  a.setTimeRemap("stage",true)
  assert.deepEqual(a.tracks("stage").at(-1),{path,keys:[{time:1,value:3},{time:2.5,value:0}]})
  a.setKey("stage",path,{time:2,value:2.5,easing:"easeOut"})
  a.setTimeRemap("stage",false)
  const muted = parseDocument(editor.exportFile().content)
  assert.equal(frameTimes(muted.objects,2).get("stage"),1)
  key("KeyZ",{metaKey:true})
  assert.equal(frameTimes(read().objects,2).get("stage"),2.5)
  editor.openFile(serializeDocument(muted))
  a.setTimeRemap("stage",true)
  assert.equal(a.valueAt("stage",path,2),2.5)
  assert.equal(a.tracks("stage").at(-1).keys[1].easing,"easeOut")
  assert.deepEqual(read().objects[0].playback,muted.objects[0].playback)
})

test("remap is frame-only and clamps overshoot to the local duration without wrapping",t=>{
  const {editor,read} = textScene(t)
  const id = read().objects[0].id
  assert.throws(()=>editor.animation.setTimeRemap(id,true))
  assert.throws(()=>editor.animation.setKey(id,["timeRemap"],{time:0,value:0}))
  const doc = parseDocument(readFileSync("docs/nested-timelines.magenta","utf8"))
  const frame = doc.objects[0]
  frame.tracks = validateTracks(frame,[tween(["timeRemap"],0,3,[.25,1.5,.75,1.5])])
  assert.equal(frameTimes(doc.objects,1).get(frame.id),3)
  assert.throws(()=>validateTracks(frame,[tween(["timeRemap"],-1,2)]))
})

function recoveryScene(t,overrides={}) {
  const scene = textScene(t)
  const records = new Map()
  const store = {
    tab:"test",
    async put(draft,{content,assets}) { records.set(draft.id,{draft,content,assets}) },
    async remove(id) { records.delete(id) },
    ...overrides
  }
  const manager = new DraftManager(store,()=>{})
  scene.editor.watchDocument(state=>manager.change(state))
  return {...scene,manager,records}
}

test("dirty tracking follows edits and history without saving selection or cancelled gestures",async t=>{
  const {manager,records,pointer,key} = recoveryScene(t)
  assert.equal(manager.dirty(),false)
  pointer("pointerdown",175,175)
  pointer("pointermove",180,181)
  pointer("pointercancel",180,181)
  assert.equal(records.size,0)
  key("ArrowDown")
  assert.equal(manager.dirty(),true)
  await Promise.resolve()
  assert.equal(manager.atRisk(),false)
  assert.equal(records.size,1)
  key("KeyZ",{metaKey:true})
  assert.equal(manager.dirty(),false)
  assert.equal(records.size,0)
  key("KeyZ",{metaKey:true,shiftKey:true})
  manager.flush()
  assert.equal(manager.dirty(),true)
  const state=manager.checkpoint()
  manager.saved(state,"Untitled",false)
  assert.equal(manager.dirty(),false)
  assert.equal(records.size,0)
})

test("opening a file flushes the old draft, including unfinished text, and undo keeps sessions separate",t=>{
  const {manager,records,editor,key,pointer,input} = recoveryScene(t)
  key("KeyT")
  pointer("pointerdown",350,300)
  pointer("pointerup",350,300)
  input.value="Текст"
  input.oninput()
  manager.flush()
  const id=manager.currentId()
  assert.equal(JSON.parse(records.get(id).content).objects.at(-1).text,"Текст")
  input.value="Текст до смены файла"
  input.oninput()
  editor.openFile(serializeDocument(newDocument()))
  assert.notEqual(manager.currentId(),id)
  assert.equal(manager.dirty(),false)
  assert.equal(JSON.parse(records.get(id).content).objects.at(-1).text,"Текст до смены файла")
  key("KeyZ",{metaKey:true})
  assert.equal(manager.currentId(),id)
  assert.equal(manager.dirty(),true)
  manager.flush()
})

test("an older server save only clears the exact checkpoint it wrote",t=>{
  const {manager,editor,records,read} = recoveryScene(t)
  const id=read().objects[0].id
  const path=["transform","rotation"]
  editor.animation.setKey(id,path,{time:1,value:1})
  const request = manager.checkpoint()
  editor.animation.setKey(id,path,{time:1,value:2})
  manager.saved(request,"Server copy",true)
  manager.flush()
  assert.equal(manager.dirty(),true)
  const {draft,content}=records.get(manager.currentId())
  assert.equal(draft.server,true)
  assert.equal(draft.name,"Server copy")
  assert.equal(JSON.parse(content).objects[0].tracks[0].keys[0].value,2)
  manager.saved(manager.checkpoint(),"Server copy",true)
  assert.equal(records.size,0)
})

test("a failed IndexedDB write leaves unsaved work at risk and can be retried",async t=>{
  let blocked=true
  const {manager,key} = recoveryScene(t,{async put(){ if (blocked) throw new Error("Quota exceeded") }})
  key("ArrowDown")
  await Promise.resolve()
  assert.equal(manager.atRisk(),true)
  blocked=false
  manager.flush()
  await Promise.resolve()
  assert.equal(manager.atRisk(),false)
  assert.equal(manager.dirty(),true)
})

test("comment pins follow nested transforms, clipping, frame resize and the original canvas fallback", () => {
  const camera = new Camera({zoom:1,pan:new Point(0,0)})
  const scene = commentScene({},camera)
  scene.enabled = true
  const ctx = {getTotalMatrix:()=>[2,0,0,0,2,0,0,0,1]}
  const frame = {type:"frame",name:"Frame",id:"a",center:new Point(50,50),width:100,height:100,rotation:0,clip:true}
  const image = {...frame,type:"image",parentId:"a",id:"b",width:200}
  scene.collect(frame,ctx,2)
  scene.collect(image,ctx,2)
  assert.deepEqual(scene.choices(new Point(120,50)).map(o=>o.pin.kind),["canvas"])
  const options = scene.choices(new Point(75,50))
  assert.deepEqual(options.map(o=>o.pin.kind),["object","frame","canvas"])
  frame.width = 200
  frame.rotation = Math.PI/2
  assert.ok(scene.position(options[1].pin).distance(new Point(50,100))<1e-6)
  scene.collect(image,{getTotalMatrix:()=>[0,-2,200,2,0,20,0,0,1]},2)
  assert.deepEqual(scene.position(options[0].pin),new Point(50,85))
  scene.begin()
  assert.deepEqual(scene.position(options[0].pin),new Point(75,50))
})

test("vector comments keep their node basis when reversing and moving a path",()=>{
  const scene = commentScene({Path:{MakeFromSVGString:()=>({contains:()=>true,delete(){}})}},new Camera({pan:new Point(0,0)}))
  scene.enabled = true
  const item = vector({paths:[rectangle()]})
  scene.collect(item,{getTotalMatrix:()=>[1,0,0,0,1,0,0,0,1]},1)
  const pin = scene.choices(new Point(30,20))[0].pin
  assert.equal(pin.kind,"object")
  for (const n of item.paths[0].nodes.reverse()) n.p = new Point(90-n.p.y,20+n.p.x)
  assert.ok(scene.position(pin).distance(new Point(70,50))<1e-6)
})

const drawing = doc=>({content:JSON.stringify(doc),assets:doc.assets})
test("concurrent changes to points and insertions follow IDs and preserve both authors",()=>{
  const base = newDocument()
  base.objects.push(vector({paths:[rectangle()]}))
  const a=structuredClone(base), b=structuredClone(base)
  const left=a.objects[0].paths[0].nodes, right=b.objects[0].paths[0].nodes
  left[1].p.x = 127
  right[2].p.y = 63
  right.unshift({id:"insert",p:{x:1,y:2}})
  a.objects.push(vector({paths:[rectangle()]}))
  b.objects.push(vector({paths:[rectangle()]}))
  const merged=JSON.parse(mergeDrawing(drawing(base),drawing(a),drawing(b)).content)
  assert.deepEqual(merged.objects.map(o=>o.id),[base.objects[0].id,b.objects[1].id,a.objects[1].id])
  const points=merged.objects[0].paths[0].nodes
  assert.equal(points[0].id,"insert")
  assert.equal(points[2].p.x,127)
  assert.equal(points[3].p.y,63)
  const undone=JSON.parse(mergeDrawing(drawing(a),drawing(merged),drawing(base),true).content)
  assert.deepEqual(undone,JSON.parse(drawing(b).content))
})

test("conflicting changes and concurrent delete versus edit preserve the local copy",()=>{
  const base=newDocument()
  base.objects.push(vector({paths:[rectangle()]}))
  const local=structuredClone(base), remote=structuredClone(base)
  local.objects[0].width=3
  remote.objects[0].width=7
  assert.throws(()=>mergeDrawing(drawing(base),drawing(local),drawing(remote)),EditConflict)
  const undone=mergeDrawing(drawing(local),drawing(remote),drawing(base),true)
  assert.equal(JSON.parse(undone.content).objects[0].width,7)
  remote.objects=[]
  assert.throws(()=>mergeDrawing(drawing(base),drawing(local),drawing(remote)),EditConflict)
  assert.equal(local.objects[0].width,3)
})

test("applying teammate edits retains the session, point selection and local undo and redo",t=>{
  const {editor,key,pointer}=scene(t)
  const session=editor.fileSession()
  pointer("pointerdown",100,100)
  assert.equal(editor.sharedReady(),false)
  pointer("pointerup",130,140)
  const state=()=>JSON.parse(editor.exportFile().content)
  const incoming=state()
  const original=editor.sharedSelection()
  incoming.objects.unshift(vector({paths:[rectangle()]}))
  editor.applyShared(drawing(incoming))
  assert.equal(editor.fileSession(),session)
  assert.deepEqual(editor.sharedSelection(),original)
  key("KeyZ",{metaKey:true})
  assert.equal(state().objects.length,2)
  assert.deepEqual(state().objects[1].paths[0].nodes[0].p,{x:100,y:100})
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.deepEqual(state(),JSON.parse(drawing(incoming).content))
})

test("live drawing deltas reuse bitmaps and omit unchanged objects and ordering",()=>{
  const base=newDocument()
  const image={type:"image",id:"photo",assetId:"asset",center:{x:1,y:2},width:40,height:30,rotation:0}
  base.objects.push(image,vector({paths:[rectangle()]}))
  const original=drawing(base)
  original.assets=[{id:"asset",data:"AAAA".repeat(50000)}]
  const next=structuredClone(original)
  const moved={...image,center:{x:12,y:14}}
  next.content=JSON.stringify({...base,objects:[moved,base.objects[1]]})
  const delta=drawingDelta(original,next)
  assert.deepEqual(delta,{objects:{put:[moved]}})
  assert.ok(JSON.stringify(delta).length<250)
  const result=applyDelta(original,delta,"Review")
  assert.equal(result.assets,original.assets)
  assert.equal(JSON.parse(result.content).name,"Review")
  assert.deepEqual(drawingDelta(result,next),{})
})

test("reorder, insertion, deletion and timeline changes round trip as separate fields",()=>{
  const base=newDocument()
  const a=vector({paths:[rectangle()]}), b=vector({paths:[rectangle()]}), c=vector({paths:[rectangle()]})
  base.objects=[a,b]
  const first=drawing(base)
  const reordered=drawing({...base,objects:[b,a]})
  assert.deepEqual(drawingDelta(first,reordered),{objects:{order:[b.id,a.id]}})
  const second=drawing({...base,objects:[c,b],timeline:defaultTimeline})
  const delta=drawingDelta(first,second)
  assert.deepEqual(delta.objects.remove,[a.id])
  assert.deepEqual(delta.objects.put.map(o=>o.id),[c.id])
  assert.deepEqual(delta.objects.order,[c.id,b.id])
  const result=applyDelta(first,delta,base.name)
  assert.deepEqual(JSON.parse(result.content),JSON.parse(second.content))
  const back=drawingDelta(result,first)
  assert.equal(back.timeline,null)
  assert.deepEqual(JSON.parse(applyDelta(result,back,base.name).content),JSON.parse(first.content))
  assert.throws(()=>applyDelta(first,{objects:{order:[a.id,a.id]}},base.name))
})

test("replacing or removing an asset only transfers the affected resource",()=>{
  const base=drawing(newDocument())
  base.assets=[{id:"a",data:"AAAA"},{id:"b",data:"BBBB"}]
  const next={...base,assets:[{id:"b",data:"CCCC"}]}
  const delta=drawingDelta(base,next)
  assert.deepEqual(delta,{assets:{remove:["a"],put:next.assets}})
  assert.deepEqual(applyDelta(base,delta,"New").assets,next.assets)
})

test("images snap to vector edges and Ctrl or Cmd bypasses both axes",async t=>{
  const {insert,read,drag,key}=rasterScene(t)
  await insert()
  drag(400,300,304,230)
  assert.deepEqual(read().objects[1].center,{x:300,y:225})
  for (const modifier of [{ctrlKey:true},{metaKey:true}]) {
    key("KeyZ",{metaKey:true})
    drag(400,300,304,230,modifier)
    assert.deepEqual(read().objects[1].center,{x:304,y:230})
  }
})

test("a vector point snaps to an image and a rotated image snaps by its transformed edges",async t=>{
  const {insert,read,drag,key,editor}=rasterScene(t)
  await insert()
  key("Escape")
  drag(250,250,347,272)
  assert.ok(read().objects[0].paths[0].nodes.some(n=>n.p.x===350 && n.p.y===275))
  key("KeyZ",{metaKey:true})
  const doc=read()
  doc.objects[1].rotation=Math.PI/2
  editor.openFile(JSON.stringify(doc))
  drag(400,300,279,304)
  assert.deepEqual(read().objects[1].center,{x:275,y:300})
})

test("text and frames align to each other's centers and Shift keeps movement horizontal",t=>{
  const {editor,pointer,read,key}=textScene(t)
  const frame={id:"page",type:"frame",center:{x:200,y:200},rotation:0,width:220,height:180,color:"#ffffff",clip:true,name:"Frame"}
  const text={...textBlock(new Point(500,302)),text:"Hello",width:100,height:32}
  editor.openFile(JSON.stringify({...newDocument(),objects:[frame,text]}))
  pointer("pointerdown",500,302)
  pointer("pointerup",204,302,shift)
  assert.deepEqual(read().objects[1].center,{x:200,y:302})
  key("KeyZ",{metaKey:true})
  pointer("pointerdown",110,100)
  pointer("pointerup",406,198)
  assert.deepEqual(read().objects[0].center,{x:500,y:302})
})

test("mixed selection snaps by a single offset without moving the target",async t=>{
  const {insert,read,drag,editor}=rasterScene(t)
  await insert()
  const doc=read()
  doc.objects.push({...doc.objects[1],id:"target",center:{x:650,y:500}})
  editor.openFile(JSON.stringify(doc))
  drag(70,70,480,350)
  drag(400,300,546,447)
  const [shape,image,target]=read().objects
  assert.deepEqual(image.center,{x:550,y:450})
  assert.deepEqual(shape.paths[0].nodes[0].p,{x:250,y:250})
  assert.deepEqual(target.center,{x:650,y:500})
})

test("a moving frame cannot snap to the previous position of its own children",t=>{
  const {key,drag,read}=rasterScene(t)
  key("KeyF")
  drag(60,60,300,300)
  drag(79,48,116,85)
  const [frame,child]=read().objects
  assert.deepEqual(frame.center,{x:217,y:217})
  assert.deepEqual(child.paths[0].nodes[0].p,{x:137,y:137})
})

test("Auto Key aligns to the sampled position of a neighboring frame",t=>{
  const {show,pointer,track}=autoScene(t,doc=>{
    doc.objects.push({id:"page",type:"frame",center:{x:450,y:200},rotation:0,width:100,height:80,
      color:"#ffffff",clip:true,name:"Page",tracks:[tween(["transform","x"],0,22)]})
  })
  show(1)
  pointer("pointerdown",175,175,{isPrimary:true})
  pointer("pointerup",333,196)
  assert.equal(track("x").at(-1).value,161)
  assert.equal(track("y").at(-1).value,25)
})

test("resize snaps the actual edge and Mod bypasses it",async t=>{
  const {insert,drag,key,read}=rasterScene(t)
  await insert()
  drag(349,300,253,320)
  const image=read().objects[1]
  assert.equal(image.width,200)
  assert.equal(image.center.x,350)
  assert.equal(image.height,50)
  key("KeyZ",{metaKey:true})
  drag(350,300,254,300,{metaKey:true})
  assert.equal(read().objects[1].width,196)
})

test("Shift scales proportionally and Alt can align the opposite side",async t=>{
  const {insert,drag,key,read}=rasterScene(t)
  await insert()
  drag(350,275,254,227,shift)
  const image=read().objects[1]
  assert.equal(image.width,200)
  assert.equal(image.height,100)
  assert.deepEqual(image.center,{x:350,y:275})
  key("KeyZ",{metaKey:true})
  drag(450,300,546,300,{altKey:true})
  assert.equal(read().objects[1].width,300)
  assert.deepEqual(read().objects[1].center,{x:400,y:300})
})

test("rotated side snaps along its local axis",async t=>{
  const {insert,drag,read,editor}=rasterScene(t)
  await insert()
  const doc=read()
  doc.objects[1].rotation=Math.PI/2
  editor.openFile(JSON.stringify(doc))
  drag(400,300,400,300)
  drag(375,300,254,313)
  const image=read().objects[1]
  assert.ok(Math.abs(image.height-175)<1e-8)
  assert.equal(image.width,100)
  assert.equal(image.center.x,337.5)
})

test("mixed selection scales to an image edge from one fixed corner",async t=>{
  const {insert,read,drag,editor}=rasterScene(t)
  await insert()
  const doc=read()
  doc.objects.push({...doc.objects[1],id:"target",center:{x:650,y:500}})
  editor.openFile(JSON.stringify(doc))
  drag(70,70,480,350)
  drag(450,325,596,479)
  const [shape,image,target]=read().objects
  assert.deepEqual(shape.paths[0].nodes[0].p,{x:100,y:100})
  assert.equal(image.center.x+image.width/2,600)
  assert.equal(image.center.y+image.height/2,475)
  assert.deepEqual(target.center,{x:650,y:500})
})

test("text reflows at the snapped edge without scaling glyphs",t=>{
  const {create,pointer,read}=textScene(t)
  const item=create("Hello world",120)
  pointer("pointerdown",350,item.center.y)
  pointer("pointerup",254,item.center.y)
  const text=read().objects.at(-1)
  assert.equal(text.column,220)
  assert.equal(text.size,item.size)
  assert.equal(text.center.x,360)
})

test("Auto Key scales to the sampled edge of a moving frame",t=>{
  const {show,pointer,track}=autoScene(t,doc=>{
    doc.objects.push({id:"page",type:"frame",center:{x:450,y:200},rotation:0,width:100,height:80,
      color:"#ffffff",clip:true,name:"Page",tracks:[tween(["transform","x"],0,22)]})
  })
  show(1)
  pointer("pointerdown",175,175,{isPrimary:true})
  pointer("pointerup",175,175)
  pointer("pointerdown",250,250,{isPrimary:true})
  pointer("pointerup",407,325)
  assert.equal(track("scaleX").at(-1).value,311/150)
  assert.equal(track("scaleY").at(-1).value,1.5)
})

test("frame resize ignores children and aligns to an external block",async t=>{
  const {key,drag,insert,read}=rasterScene(t)
  await insert()
  key("KeyF")
  drag(60,60,300,300)
  drag(300,180,254,180)
  const frame=()=>read().objects.find(item=>item.type==="frame")
  assert.equal(frame().width,194)
  drag(254,180,347,180)
  assert.equal(frame().width,290)
  assert.deepEqual(read().objects.find(item=>item.type==="vector").paths[0].nodes[0].p,{x:100,y:100})
})

test("equal horizontal gaps use facing edges and draw both labels only during the gesture",t=>{
  const {editor,pointer,read}=textScene(t)
  const objects=[[100,80],[500,120],[650,100]].map(([x,width])=>vector({
    paths:[box(new Point(x-width/2,275),new Point(x+width/2,325),false,false,false)],fill:true
  }))
  editor.openFile(JSON.stringify({...newDocument(),objects}))
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const ctx=surface.getCanvas()
  const labels=[]
  const draw=ctx.drawParagraph.bind(ctx)
  ctx.drawParagraph=(paragraph,x,y)=>{
    labels.push([x,y])
    draw(paragraph,x,y)
  }
  pointer("pointerdown",580,260)
  pointer("pointerup",730,360)
  pointer("pointerdown",650,300)
  pointer("pointermove",294,300)
  editor.draw(ctx,1)
  pointer("pointerup",294,300)
  assert.equal(read().objects[2].paths[0].nodes[0].p.x,240)
  assert.equal(labels.length,2)
  assert.equal(labels[1][0]-labels[0][0],200)
  labels.length=0
  editor.draw(ctx,1)
  assert.equal(labels.length,0)
})

test("vertical distribution continues a column, respects Shift and allows Mod bypass",async t=>{
  const {insert,read,drag,editor}=rasterScene(t)
  await insert()
  const doc=read()
  doc.objects=[100,190,430].map((y,i)=>({...doc.objects[1],id:"image"+i,center:{x:400,y}}))
  const original=JSON.stringify(doc)
  editor.openFile(original)
  drag(400,430,402,284,shift)
  assert.deepEqual(read().objects[2].center,{x:400,y:280})
  editor.openFile(original)
  drag(400,430,400,284,{ctrlKey:true})
  assert.equal(read().objects[2].center.y,284)
})

test("resize matches the distance on the fixed side and ignores unrelated rows",async t=>{
  const {insert,read,drag,editor}=rasterScene(t)
  await insert()
  const doc=read()
  doc.objects=[[100,300],[550,300],[250,300],[430,100]].map(([x,y],i)=>({
    ...doc.objects[1],id:"image"+i,center:{x,y}
  }))
  editor.openFile(JSON.stringify(doc))
  drag(250,300,250,300)
  drag(300,300,446,300)
  const image=read().objects[2]
  assert.equal(image.width,250)
  assert.equal(image.center.x,325)
})

test("Auto Key repeats the gap between two frames when moving a vector",t=>{
  const {show,pointer,track}=autoScene(t,doc=>{
    for (const x of [400,550]) doc.objects.push({id:"frame"+x,type:"frame",center:{x,y:175},
      rotation:0,width:100,height:100,color:"#ffffff",clip:true,name:"Frame"})
  })
  show(1)
  pointer("pointerdown",175,175,{isPrimary:true})
  pointer("pointerup",221,175)
  assert.equal(track("x").at(-1).value,50)
})

test("inspection reports diagonal gaps and perpendicular margins inside rotated frames",()=>{
  const rect=(x,y,w,h)=>box(new Point(x,y),new Point(x+w,y+h),false,false,false).nodes.map(n=>n.p)
  const points=rect(30,40,70,50)
  const values=measures=>measures.map(({gaps:[[a,b]]})=>Math.round(b-a))
  assert.deepEqual(values(distances(points,rect(120,130,80,40),false)),[20,40])
  const rotate=p=>p.rotate(Math.PI/5).add(new Point(230,110))
  assert.deepEqual(values(distances(points.map(rotate),rect(0,0,200,150).map(rotate),true)),[40,100,60,30])
})

function measureDraw(t,render) {
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const ctx=surface.getCanvas()
  const labels=[]
  const draw=ctx.drawParagraph.bind(ctx)
  ctx.drawParagraph=(paragraph,x,y)=>{
    labels.push([x,y])
    draw(paragraph,x,y)
  }
  return ()=>{
    labels.length=0
    render(ctx)
    return labels.length
  }
}

test("Alt toggles inspection at rest, follows filled paths, and disappears during duplication",t=>{
  const {pointer,host,editor,key,read}=textScene(t)
  const objects=[100,400].map(x=>vector({paths:[box(new Point(x,100),new Point(x+100,200),false,false,false)],fill:true}))
  editor.openFile(JSON.stringify({...newDocument(),objects}))
  pointer("pointerdown",70,70)
  pointer("pointerup",220,230)
  const before=read()
  const count=measureDraw(t,ctx=>editor.draw(ctx,1))
  pointer("pointermove",450,150)
  assert.equal(count(),0)
  key("AltLeft",{key:"Alt",altKey:true})
  assert.equal(count(),1)
  host.dispatchEvent(Object.assign(new Event("keyup"),{key:"Alt",altKey:false}))
  assert.equal(count(),0)
  pointer("pointermove",450,150,{altKey:true})
  assert.equal(count(),1)
  pointer("pointerleave",450,150)
  assert.equal(count(),0)
  pointer("pointermove",450,150,{altKey:true})
  host.dispatchEvent(new Event("blur"))
  assert.equal(count(),0)
  assert.deepEqual(read(),before)
  pointer("pointerdown",150,150,{altKey:true})
  pointer("pointermove",450,150,{altKey:true})
  assert.equal(count(),0)
  pointer("pointerup",450,150,{altKey:true})
  assert.equal(read().objects.length,3)
})

test("Alt over a child or the background measures all four parent frame insets",t=>{
  const {pointer,editor,read}=textScene(t)
  const frame={id:"page",type:"frame",center:{x:300,y:250},width:500,height:400,rotation:0,clip:true,color:"#ffffff",name:"Page"}
  editor.openFile(JSON.stringify({...newDocument(),objects:[frame,{...read().objects[0],parentId:frame.id}]}))
  pointer("pointerdown",175,175)
  pointer("pointerup",175,175)
  const count=measureDraw(t,ctx=>editor.draw(ctx,1))
  pointer("pointermove",175,175,{altKey:true})
  assert.equal(count(),4)
  pointer("pointermove",400,300,{altKey:true})
  assert.equal(count(),4)
  pointer("pointermove",700,300,{altKey:true})
  assert.equal(count(),0)
})

test("Alt measures the sampled position of animated objects",t=>{
  const {pointer,animation,show}=autoScene(t,doc=>{
    doc.objects.push({id:"page",type:"frame",center:{x:450,y:200},rotation:0,width:100,height:80,
      color:"#ffffff",clip:true,name:"Page",tracks:[tween(["transform","x"],0,200)]})
  })
  show(1)
  const count=measureDraw(t,ctx=>animation.drawFrame(ctx,1,1))
  pointer("pointermove",550,200,{altKey:true})
  assert.equal(count(),1)
  pointer("pointermove",450,200,{altKey:true})
  assert.equal(count(),0)
})

test("cached paths follow live geometry, winding and document replacement",()=>{
  let built=0,deleted=0
  const paths=pathCache({FillType:{EvenOdd:1},Path:{MakeFromSVGString(d){
    built++
    return {d,delete(){deleted++},setFillType(t){this.type=t}}
  }}})
  const shape=vector({paths:[rectangle()]})
  const version={}
  const first=paths.get(shape,version)
  assert.equal(paths.get(shape,version),first)
  assert.equal(paths.get(shape,{}),first)
  shape.paths[0].nodes[0].p.x+=4
  const next=paths.get(shape)
  assert.notEqual(next.d,first.d)
  shape.evenOdd=true
  assert.equal(paths.get(shape,{}).type,1)
  assert.equal(built,3)
  assert.equal(deleted,2)
  paths.retain([])
  assert.equal(deleted,3)
})

test("spatial candidates include handles and keep stack order, paint bounds include strokes",()=>{
  const front=vector({paths:[rectangle()]})
  front.paths[0].nodes[0].left=new Point(-160,0)
  const back=vector({paths:[rectangle()],width:40})
  const away=vector({paths:[rectangle()]})
  for (const n of away.paths[0].nodes) n.p.x+=1000
  const index=sceneIndex([back,away,front])
  assert.deepEqual(index.query(around(new Point(-160,0),1)),[front])
  assert.deepEqual(index.query(around(new Point(100,50),0)),[back,front])
  const visible=index.visible(around(new Point(-15,10),1))
  assert.ok(visible.has(back))
  assert.ok(!visible.has(away))
})

test("marker batches clip distant points and keep lines crossing the viewport",()=>{
  const batches=[]
  const paint={setColor(){},setStyle(){},setStrokeWidth(){},setStrokeCap(){}}
  const ctx={
    drawPoints(mode,points){batches.push(["lines",points.length])},
    drawAtlas(image,sprites,transforms){batches.push(["markers",sprites.length,transforms.length])}
  }
  const anchors=Array.from({length:1000},(_,i)=>({p:new Point(i,0)}))
  anchors.push({p:new Point(-2000,0),right:new Point(4000,0)})
  drawMarkers(skia,ctx,paint,anchors,new Set(),undefined,around(new Point(),99),1,skia.RED,skia.BLACK)
  assert.deepEqual(batches,[["lines",4],["markers",400,400]])
})

test("history budgets distinct snapshots and shares payloads without changing asset IDs",()=>{
  const original=[{id:"A",data:"abcdef"}]
  const assets=[{id:"B",data:"abcdef"}]
  shareAssets(assets,[original])
  assert.equal(assets[0].id,"B")
  const step=content=>({content,assets})
  const undo=[step("a"),step("b"),step("c")]
  const redo=[{content:"d",assets:original}]
  undo[2].expected=redo[0]
  trimHistory(undo,redo,12)
  assert.deepEqual(undo.map(s=>s.content),["b","c"])
  assert.equal(redo.length,1)
  trimHistory(undo,redo,1)
  assert.deepEqual(undo.map(s=>s.content),["c"])
  assert.equal(redo.length,1)
  const long=Array.from({length:105},(_,i)=>step(String(i)))
  trimHistory(long,[])
  assert.equal(long.length,100)
  assert.equal(long[0].content,"5")
})

test("atlas preserves the selected point, white center and constant size under zoom",t=>{
  const surface=skia.MakeSurface(100,100)
  const paint=new skia.Paint()
  t.after(()=>{paint.delete();surface.dispose()})
  const ctx=surface.getCanvas()
  const pixel=(x,y)=>Array.from(ctx.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB}))
  const pink=skia.Color(228,0,115)
  for (const z of [.5,1,4]) {
    const a={p:new Point(20/z,20/z)},b={p:new Point(50/z,50/z),right:new Point(20/z,0)}
    ctx.clear(skia.TRANSPARENT)
    ctx.save()
    ctx.scale(z,z)
    drawMarkers(skia,ctx,paint,[a,b],new Set([a]),undefined,around(new Point(),200),z,pink,skia.BLACK)
    ctx.restore()
    assert.deepEqual(pixel(20,20),[228,0,115,255])
    assert.deepEqual(pixel(50,50),[255,255,255,255])
    assert.deepEqual(pixel(70,50),[255,255,255,255])
    assert.equal(pixel(26,20)[3],0)
  }
})

test("visible geometry and atlas markers follow a move, undo and viewport resizing",t=>{
  const {editor,key,pointer,canvas}=scene(t,skia)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const ctx=surface.getCanvas()
  const pixel=(x,y)=>Array.from(ctx.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB}))
  function draw(){
    ctx.clear(skia.TRANSPARENT)
    editor.draw(ctx,1)
  }
  editor.openFile(editor.exportFile().content)
  draw()
  assert.deepEqual(pixel(100,100),[255,255,255,255])
  assert.deepEqual(pixel(150,150),[42,38,51,255])
  pointer("pointerdown",100,100)
  pointer("pointermove",150,150)
  draw()
  assert.equal(pixel(100,100)[3],0)
  pointer("pointerup",150,150)
  draw()
  assert.deepEqual(pixel(150,150),[228,0,115,255])
  key("KeyZ",{metaKey:true})
  draw()
  assert.deepEqual(pixel(100,100),[255,255,255,255])
  canvas.clientWidth=50
  draw()
  assert.equal(pixel(150,150)[3],0)
  canvas.clientWidth=800
  draw()
  assert.deepEqual(pixel(150,150),[42,38,51,255])
})

test("page navigation is local, history restores the edited scene and its clock",t=>{
  const {editor,key}=scene(t)
  const read=()=>JSON.parse(editor.exportFile().content)
  const first=editor.pageId()
  const session=editor.fileSession()
  let checkpoint
  editor.watchDocument(state=>checkpoint=state)
  assert.equal(read().version,12)
  editor.animation.setTiming({...defaultTimeline,duration:12})
  editor.pageAction("add",first)
  const second=editor.pageId()
  assert.equal(editor.animation.timing().duration,5)
  editor.animation.setTiming({...defaultTimeline,fps:24})
  const saved=checkpoint
  const content=read()
  editor.pageAction("open",first)
  assert.equal(editor.fileSession(),session)
  assert.equal(checkpoint,saved)
  assert.deepEqual(read(),content)
  assert.equal(editor.animation.timing().duration,12)
  key("KeyZ",{metaKey:true})
  assert.equal(editor.pageId(),second)
  assert.equal(editor.animation.timing().fps,30)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.deepEqual(read(),content)
  editor.pageAction("up",second)
  assert.equal(read().pages[0].id,second)
  editor.pageAction("delete",second)
  editor.pageAction("delete",first)
  assert.equal(read().pages.length,1)
  assert.equal(editor.pageId(),first)
})

test("duplicate page remaps nested frames, retains playback and shares inactive originals",()=>{
  const doc=newDocument()
  const geometry={center:{x:5,y:5},width:100,height:100,rotation:0}
  const frame={...geometry,type:"frame",name:"Card",color:"#ffffff",clip:true,timeline:defaultTimeline}
  doc.assets=[{id:"pixel",data:"AQID"}]
  const image={...geometry,id:"image",type:"image",assetId:"pixel",parentId:"nested"}
  doc.objects=[{...frame,id:"outer"},{...frame,id:"nested",parentId:"outer",
    playback:{speed:2,reverse:true,start:1}},image]
  // Exercise image retention without decoding a bitmap.
  const source=parseDocument(serializeDocument(doc))
  const copy=changePage(source,"duplicate","page-1")
  const empty=changePage(copy,"add",copy.book.current.id)
  pruneImages(empty)
  assert.equal(empty.assets.length,1)
  const value=JSON.parse(serializeDocument(empty))
  const [a,b,c,x,y,z]=value.objects
  assert.notEqual(a.id,x.id)
  assert.equal(y.parentId,x.id)
  assert.equal(z.parentId,y.id)
  assert.deepEqual(b.playback,y.playback)
  assert.equal(z.assetId,c.assetId)
  assert.equal(parseDocument(JSON.stringify(value)).book.pages.length,3)
  z.parentId=b.id
  assert.throws(()=>parseDocument(JSON.stringify(value)))
  z.parentId=y.id
  value.pages[1].id=value.pages[0].id
  assert.throws(()=>parseDocument(JSON.stringify(value)))
})

test("page deltas and three-way merge preserve concurrent changes and reject delete versus edit",t=>{
  const {editor}=scene(t)
  const read=()=>JSON.parse(editor.exportFile().content)
  const legacy=read()
  editor.pageAction("duplicate",editor.pageId())
  const base=read()
  const delta=drawingDelta(drawing(legacy),drawing(base))
  assert.deepEqual(JSON.parse(applyDelta(drawing(legacy),delta,base.name).content),base)
  const a=structuredClone(base), b=structuredClone(base)
  a.objects[0].paths[0].nodes[0].p.x=41
  b.objects[1].paths[0].nodes[0].p.x=72
  const changes=drawingDelta(drawing(base),drawing(a))
  assert.equal(changes.objects.put.length,1)
  assert.equal(changes.pages,undefined)
  const result=JSON.parse(mergeDrawing(drawing(base),drawing(a),drawing(b)).content)
  assert.deepEqual(result.objects.map(item=>item.paths[0].nodes[0].p.x),[41,72])
  const old=structuredClone(legacy)
  legacy.objects[0].paths[0].nodes[0].p.x=88
  const promoted=JSON.parse(mergeDrawing(drawing(old),drawing(legacy),drawing(base)).content)
  assert.equal(promoted.pages.length,2)
  assert.equal(promoted.objects[0].paths[0].nodes[0].p.x,88)
  editor.pageAction("delete",editor.pageId())
  assert.throws(()=>mergeDrawing(drawing(base),drawing(read()),drawing(b)),EditConflict)
})

test("layer selection, hiding and locking respect canvas history and page scope",t=>{
  const {editor,key,pointer}=scene(t)
  const read=()=>JSON.parse(editor.exportFile().content)
  const id=read().objects[0].id
  editor.selectLayers([id])
  assert.deepEqual(editor.layerSelection(),[id])
  editor.updateLayer({action:"rename",id,name:"Icon"})
  assert.equal(read().version,13)
  assert.equal(editor.animation.owners()[0].label,"1 · Icon")
  editor.updateLayer({action:"locked",id})
  const frozen=read()
  assert.equal(frozen.objects[0].locked,true)
  editor.selectLayers([id])
  assert.deepEqual(editor.layerSelection(),[])
  key("KeyA",{metaKey:true})
  key("Delete")
  pointer("pointerdown",100,100)
  pointer("pointerup",160,160)
  assert.deepEqual(read(),frozen)
  assert.equal(editor.animation.owners().length,0)
  key("KeyZ",{metaKey:true})
  assert.equal(read().objects[0].locked,undefined)
  editor.updateLayer({action:"hidden",id})
  assert.deepEqual(editor.layerSelection(),[])
  editor.pageAction("add",editor.pageId())
  assert.deepEqual(editor.layerItems(),[])
  editor.pageAction("open","page-1")
  assert.equal(editor.layerItems()[0].hidden,true)
  editor.updateLayer({action:"hidden",id})
  editor.selectLayers([id])
  key("ArrowRight")
  assert.equal(read().objects[0].paths[0].nodes[0].p.x,101)
})

test("layer moves keep paint order, disallow cycles and retain child state",()=>{
  const outer={id:"a",type:"frame",name:"Outer"}
  const inner={id:"b",type:"frame",name:"Inner",parentId:"a"}
  const leaf={id:"c",type:"vector",layerName:"Icon",parentId:"b",locked:true}
  const sibling={id:"d",type:"vector"}
  const list=[outer,inner,leaf,sibling]
  const ids=items=>items.map(item=>item.id)
  assert.deepEqual(layerRows(list,new Set(["a"]),"").map(r=>r.item.id),["d","a"])
  assert.deepEqual(layerRows(list,new Set(["a"]),"icon").map(r=>r.item.id),["a","b","c"])
  assert.equal(moveLayers(list,["a"],"b","inside"),undefined)
  assert.deepEqual(ids(moveLayers(list,["a","b"],"d","above")),["d","a","b","c"])
  outer.hidden=true
  assert.ok(layerState(list).hidden.has("c"))
  assert.equal(moveLayers(list,["d"],"b","inside"),undefined)
  delete outer.hidden
  assert.equal(layerState(list).hidden.size,0)
  assert.ok(layerState(list).locked.has("c"))
  const moved=moveLayers(list,["d"],"b","inside")
  assert.equal(sibling.parentId,"b")
  assert.deepEqual(ids(moveLayers(moved,["d"],"c","below")),["a","b","d","c"])
  moveLayers(moved,["d"],"","root")
  assert.equal(sibling.parentId,undefined)
})

test("hidden frame contents move with the frame and remain excluded from canvas selection",t=>{
  const {editor,key,pointer}=scene(t)
  const read=()=>JSON.parse(editor.exportFile().content)
  const doc=read()
  const child=doc.objects[0]
  child.parentId="frame"
  doc.objects.unshift({id:"frame",type:"frame",name:"Frame",width:240,height:240,
    center:{x:175,y:175},rotation:0,color:"#ffffff",clip:true})
  editor.openFile(JSON.stringify(doc))
  editor.updateLayer({action:"hidden",id:child.id})
  editor.selectLayers(["frame"])
  pointer("pointerdown",170,150)
  pointer("pointermove",200,170)
  pointer("pointerup",200,170)
  const [frame,path]=read().objects
  assert.equal(frame.center.x,205)
  assert.equal(path.paths[0].nodes[0].p.x,130)
  assert.equal(path.hidden,true)
  editor.updateLayer({action:"locked",id:frame.id})
  key("KeyA",{metaKey:true})
  assert.deepEqual(editor.layerSelection(),[])
})

test("large layer trees only expose matches and enclosing frames when searching",()=>{
  const items=Array.from({length:5000},(_,i)=>({id:String(i),type:"vector",layerName:"Layer "+i}))
  assert.equal(layerRows(items,new Set(),"")[0].item.id,"4999")
  assert.equal(layerRows(items,new Set(),"layer 4027").length,1)
})

test("mixed group scales around a fixed corner, translates and ungroups without losing IDs",async t=>{
  const {editor,key,read,insert,drag}=rasterScene(t)
  await insert()
  key("KeyA",{ctrlKey:true})
  const original=read()
  key("KeyG",{ctrlKey:true})
  const grouped=read()
  assert.equal(grouped.version,13)
  assert.deepEqual(grouped.objects.map(o=>o.type),["group","vector","image"])
  const id=grouped.objects[0].id
  assert.deepEqual(editor.layerSelection(),[id])
  assert.equal(grouped.objects[0].center,undefined)
  drag(450,325,800,550)
  const resized=read()
  assert.equal(resized.objects[2].width,200)
  assert.deepEqual(resized.objects[2].center,{x:700,y:500})
  assert.deepEqual(resized.objects[1].paths[0].nodes[0].p,{x:100,y:100})
  key("ArrowRight")
  const moved=read()
  assert.equal(moved.objects[2].center.x,701)
  assert.equal(moved.objects[1].paths[0].nodes[0].p.x,101)
  key("KeyG",{metaKey:true,shiftKey:true})
  assert.deepEqual(read().objects.map(i=>i.id),original.objects.map(i=>i.id))
  assert.ok(read().objects.every(i=>!i.parentId))
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),moved)
  key("KeyD",{metaKey:true})
  const copy=read()
  assert.equal(copy.assets.length,1)
  assert.equal(copy.objects[4].parentId,copy.objects[3].id)
  assert.equal(copy.objects[5].parentId,copy.objects[3].id)
  editor.openFile(JSON.stringify(copy))
  assert.deepEqual(read(),copy)
})

test("isolating nested groups limits select all, drawing and deletion to the current level",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyA",{metaKey:true})
  key("KeyG",{metaKey:true})
  key("KeyG",{metaKey:true})
  const [outer,inner,art]=read().objects
  key("KeyR")
  drag(375,170,460,250)
  const other=read().objects.at(-1)
  editor.selectLayers([outer.id])
  key("Enter")
  assert.equal(editor.isolatedGroup().id,outer.id)
  key("KeyA",{ctrlKey:true})
  assert.deepEqual(editor.layerSelection(),[inner.id])
  key("Enter")
  key("KeyA",{ctrlKey:true})
  assert.deepEqual(editor.layerSelection(),[art.id])
  key("KeyR")
  drag(180,166,292,244)
  assert.equal(read().objects.filter(i=>i.parentId===inner.id).length,2)
  key("KeyV")
  key("Escape")
  assert.equal(editor.isolatedGroup().id,outer.id)
  key("Escape")
  assert.deepEqual(editor.layerSelection(),[outer.id])
  editor.selectLayers([art.id])
  assert.equal(editor.isolatedGroup().id,inner.id)
  key("KeyA",{metaKey:true})
  key("Delete")
  assert.deepEqual(read().objects,[other])
  assert.equal(editor.isolatedGroup(),undefined)
  key("KeyZ",{ctrlKey:true})
  assert.equal(editor.isolatedGroup().id,inner.id)
})

test("group bounds merge from independent child edits without overlapping geometry patches",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(360,120,420,220)
  key("KeyA",{metaKey:true})
  key("KeyG",{metaKey:true})
  const base=read(),a=structuredClone(base),b=structuredClone(base)
  a.objects[1].paths[0].nodes[0].p.x=20
  for (const n of b.objects[2].paths[0].nodes) n.p.x+=30
  const merged=mergeDrawing(drawing(base),drawing(a),drawing(b))
  const result=parseDocument(merged.content)
  assert.equal(result.objects[0].width,430)
  assert.deepEqual(drawingDelta(drawing(base),drawing(a)).objects.put.map(o=>o.id),[base.objects[1].id])
  editor.openFile(merged.content)
  editor.selectLayers([result.objects[0].id])
  key("KeyR",{shiftKey:true})
  const rotated=read()
  assert.ok(Math.abs(rotated.objects[0].rotation)>1)
  editor.openFile(JSON.stringify(rotated))
  assert.deepEqual(read(),rotated)
})

test("groups inherit local time, animate their subtree and paint no background",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  key("KeyG",{metaKey:true})
  const doc=read()
  const [group,child]=doc.objects
  group.tracks=[{path:["transform","x"],keys:[{time:0,value:50}]}]
  const second=structuredClone(child)
  second.id="second"
  for (const n of second.paths[0].nodes) n.p.x+=205
  doc.objects.push(second)
  editor.openFile(JSON.stringify(doc))
  assert.equal(editor.animation.timelines().members.has(child.id),true)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  canvas.clear(skia.TRANSPARENT)
  editor.animation.drawFrame(canvas,1,0)
  // Opening a page document centers the world origin in the 800x600 viewport.
  const alpha=x=>canvas.readPixels(400+x,300+175,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  assert.deepEqual([alpha(120),alpha(280),alpha(320),alpha(370)],[0,255,0,255])
  const frame={id:"parent",type:"frame",name:"Parent",timeline:{...defaultTimeline,duration:2}}
  group.parentId=frame.id
  const items=[frame,group,child]
  assert.equal(frameTimes(items,3).get(group.id),1)
  assert.equal(timelineScopes(items,defaultTimeline,frame.id).ownerClock.get(child.id),frame.id)
})

test("Alt drag and native clipboard copy whole groups without sharing object identities",t=>{
  const {editor,key,read,drag,host}=rasterScene(t)
  key("KeyA",{metaKey:true})
  key("KeyG",{metaKey:true})
  const original=read()
  drag(170,170,380,175,{altKey:true})
  const [a,b,c,d]=read().objects
  assert.equal(c.type,"group")
  assert.equal(d.parentId,c.id)
  assert.notEqual(a.id,c.id)
  assert.notEqual(b.id,d.id)
  assert.equal(b.paths[0].nodes[0].p.x,100)
  assert.equal(d.paths[0].nodes[0].p.x,310)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
  const data=new Map()
  const clipboardData={setData:(k,v)=>data.set(k,v),getData:k=>data.get(k) || "",files:[]}
  for (const type of ["copy","paste"]) host.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{clipboardData}))
  const pasted=read().objects
  assert.equal(pasted.length,4)
  assert.equal(pasted[3].parentId,pasted[2].id)
  assert.notEqual(pasted[2].id,a.id)
  assert.equal(editor.layerSelection()[0],pasted[2].id)
})

test("property edits transform group contents once and undo as a unit",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  key("KeyG",{metaKey:true})
  editor.changeProperty("x",-20)
  const moved=read()
  assert.equal(moved.objects[1].paths[0].nodes[0].p.x,-20)
  editor.changeProperty("width",300,true)
  const [,child]=read().objects
  assert.equal(editor.selectionProperties().values.height,300)
  assert.equal(Math.max(...child.paths[0].nodes.map(n=>n.p.x)),280)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),moved)
  editor.changeProperty("rotation",90)
  assert.equal(read().objects[0].rotation,Math.PI/2)
  assert.equal(editor.selectionProperties().values.rotation,90)
})

test("inspector resizes text by reflow and keeps the font intact",t=>{
  const {editor,create,read}=textScene(t)
  const text=create("Some words for a long paragraph")
  editor.selectLayers([text.id])
  editor.changeProperty("width",150)
  assert.equal(read().objects[1].column,150)
  assert.ok(read().objects[1].height>text.height)
  editor.changeProperty("height",250)
  const block=read().objects[1]
  assert.equal(block.fixedHeight,250)
  assert.equal(block.size,text.size)
  assert.equal(block.center.x-block.width/2,350)
})

test("inspector aligns mixed selections and distributes equal edge gaps",async t=>{
  const {editor,insert,read,key}=rasterScene(t)
  await insert()
  await insert()
  const items=read().objects
  editor.selectLayers([items[2].id])
  editor.changeProperty("x",700)
  editor.selectLayers(items.map(i=>i.id))
  editor.alignSelection("y",0)
  assert.equal(read().objects[1].center.y,125)
  editor.alignSelection("x","distribute")
  assert.equal(read().objects[1].center.x,475)
  assert.equal(read().objects[2].center.x,750)
  key("KeyZ",{metaKey:true})
  assert.equal(read().objects[1].center.x,400)
})

test("animated inspector writes transform keys without changing source paths",t=>{
  const {editor,show,track,read}=autoScene(t)
  show(2)
  const before=read().objects[0].paths
  editor.changeProperty("width",125,true)
  editor.changeProperty("rotation",45)
  editor.changeProperty("x",-10)
  assert.deepEqual(track("scaleX"),[{time:0,value:1},{time:2,value:1.25}])
  assert.deepEqual(track("scaleY"),track("scaleX"))
  assert.equal(track("rotation")[1].value,Math.PI/4)
  assert.equal(track("x")[1].value,-10)
  assert.deepEqual(read().objects[0].paths,before)
})

test("inspector follows a point drag and only edits the selected anchor after release",t=>{
  const {editor,pointer,read}=rasterScene(t)
  const before=read().objects[0].paths[0].nodes
  pointer("pointerdown",100,100)
  pointer("pointermove",120,130)
  assert.equal(editor.selectionProperties().values.x,120)
  editor.changeProperty("x",700)
  assert.equal(editor.selectionProperties().values.x,120)
  pointer("pointerup",120,130)
  editor.changeProperty("x",-10)
  const nodes=read().objects[0].paths[0].nodes
  assert.deepEqual(nodes[0].p,{x:-10,y:130})
  assert.deepEqual(nodes.slice(1),before.slice(1))
})

test("inspector resizes just the frame and translates descendants exactly once",t=>{
  const {editor,key,drag,read}=rasterScene(t)
  key("KeyF")
  drag(60,60,300,300)
  const [frame,child]=read().objects
  editor.selectLayers([frame.id,child.id])
  editor.changeProperty("width",310)
  assert.deepEqual(read().objects[1],child)
  editor.changeProperty("x",110)
  assert.equal(read().objects[1].paths[0].nodes[0].p.x,150)
})

test("linked instances render source edits, keep their transforms and detach as editable groups",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  const [master,child]=read().objects
  assert.equal(master.component,true)
  assert.equal(read().version,14)
  editor.componentAction("insert",master.id)
  editor.changeProperty("width",75)
  const instance=read().objects[2]
  assert.equal(instance.instanceOf,master.id)
  assert.equal(instance.width,75)
  assert.equal(read().objects.length,3)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  function pixel() {
    canvas.clear(skia.TRANSPARENT)
    editor.animation.drawFrame(canvas,1,0)
    return canvas.readPixels(320,170,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  }
  assert.equal(pixel(),255)
  editor.updateLayer({action:"hidden",id:child.id})
  assert.equal(pixel(),0)
  assert.deepEqual(read().objects[2],instance)
  editor.updateLayer({action:"hidden",id:child.id})
  editor.selectLayers([instance.id])
  editor.componentAction("detach")
  const detached=read()
  assert.equal(detached.objects[2].instanceOf,undefined)
  assert.equal(detached.objects[3].parentId,instance.id)
  assert.notEqual(detached.objects[3].id,child.id)
  assert.equal(pixel(),255)
  editor.updateLayer({action:"hidden",id:child.id})
  assert.equal(pixel(),255)
  key("KeyZ",{metaKey:true})
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read().objects[2],instance)
})

test("cross-page instances survive reload, source page deletion and undo",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  const [master]=read().objects
  const page=editor.pageId()
  editor.pageAction("add",page)
  editor.componentAction("insert",master.id)
  const id=editor.pageId()
  const file=read()
  editor.openFile(JSON.stringify(file))
  editor.pageAction("open",id)
  const instance=editor.layerItems()[0]
  assert.equal(instance.instanceOf,master.id)
  editor.pageAction("duplicate",id)
  assert.equal(editor.layerItems()[0].instanceOf,master.id)
  editor.pageAction("delete",page)
  assert.equal(read().version,13)
  assert.equal(read().objects.length,4)
  assert.equal(read().objects[0].instanceOf,undefined)
  key("KeyZ",{metaKey:true})
  assert.equal(read().version,14)
  editor.goToComponent(master.id)
  assert.equal(editor.pageId(),page)
  assert.deepEqual(editor.layerSelection(),[master.id])
})

test("instance placement merges with artwork edits and validates references",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  key("KeyG",{metaKey:true})
  const group=read()
  editor.componentAction("create")
  const source=read()
  const [master,child]=source.objects
  const promotion=drawingDelta(drawing(group),drawing(source))
  assert.equal(promotion.pages,undefined)
  assert.equal(JSON.parse(applyDelta(drawing(group),promotion,group.name).content).version,14)
  editor.componentAction("insert",master.id)
  const base=read()
  editor.changeProperty("rotation",30)
  const placement=read()
  const incoming=structuredClone(base)
  incoming.objects[1].hidden=true
  const result=JSON.parse(mergeDrawing(drawing(base),drawing(placement),drawing(incoming)).content)
  assert.equal(result.objects[1].hidden,true)
  assert.equal(result.objects[2].rotation,placement.objects[2].rotation)
  const invalid=structuredClone(base)
  invalid.objects[2].instanceOf=child.id
  assert.throws(()=>parseDocument(JSON.stringify(invalid)))
  invalid.objects[2].instanceOf=master.id
  invalid.objects[2].parentId=master.id
  assert.throws(()=>parseDocument(JSON.stringify(invalid)))
  editor.selectLayers([master.id])
  key("Delete")
  assert.equal(read().objects[0].instanceOf,undefined)
  assert.equal(read().objects[1].type,"vector")
})

test("keyboard, Alt drag and clipboard preserve links locally and paste portable artwork elsewhere",t=>{
  const {editor,key,read,drag,host}=rasterScene(t)
  key("KeyA",{metaKey:true})
  key("KeyK",{metaKey:true,altKey:true})
  const [master]=read().objects
  assert.equal(master.component,true)
  drag(175,175,395,175,{altKey:true})
  assert.equal(read().objects.length,3)
  assert.equal(read().objects[2].instanceOf,master.id)
  const data=new Map()
  const clipboardData={setData:(k,v)=>data.set(k,v),getData:k=>data.get(k) || "",files:[]}
  const fire=type=>host.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{clipboardData}))
  fire("copy")
  fire("paste")
  assert.equal(read().objects.length,4)
  assert.equal(read().objects[3].instanceOf,master.id)
  key("KeyB",{ctrlKey:true,altKey:true})
  assert.equal(read().objects.length,5)
  assert.equal(read().objects[3].instanceOf,undefined)
  editor.openFile(serializeDocument(newDocument()))
  fire("paste")
  assert.equal(read().objects.length,2)
  assert.equal(read().objects[0].instanceOf,undefined)
  assert.equal(read().objects[1].type,"vector")
})

test("component contents animate inside a separately keyed instance",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  const [master,child]=read().objects
  editor.componentAction("insert",master.id)
  const instance=read().objects[2]
  editor.animation.replace(child.id,[{path:["transform","x"],keys:[{time:0,value:0},{time:1,value:80}]}])
  editor.animation.replace(instance.id,[{path:["transform","y"],keys:[{time:0,value:0},{time:1,value:100}]}])
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const alpha=(x,y)=>canvas.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  canvas.clear(skia.TRANSPARENT)
  editor.animation.drawFrame(canvas,1,1)
  assert.equal(alpha(475,310),255)
  assert.equal(alpha(300,310),0)
  assert.equal(alpha(475,150),0)
  assert.equal(alpha(300,150),255)
})

test("linked SVG export expands a remote source and detach rebases absolute point keys",async t=>{
  const {editor,key,read,fonts}=textScene(t)
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  const [master,child]=read().objects
  const path=["node",child.paths[0].nodes[0].id,"p","x"]
  editor.animation.setKey(child.id,path,{time:1,value:115})
  editor.pageAction("add",editor.pageId())
  editor.componentAction("insert",master.id)
  editor.changeProperty("x",700)
  const file={...editor.exportFile(),pageId:editor.pageId()}
  const svg=await editorFormats(skia,fonts).write(file,"svg").blob.text()
  assert.match(svg,/<path /)
  assert.match(svg,/viewBox="700 -75 150 150"/)
  assert.deepEqual(editor.exportFile().content,file.content)
  editor.componentAction("detach")
  const copy=read().objects.at(-1)
  assert.equal(copy.paths[0].nodes[0].p.x,700)
  assert.equal(copy.tracks[0].keys[0].value,715)
  assert.equal(read().objects[1].tracks[0].keys[0].value,115)
})

test("duplicate page remaps local components and rejects recursive reparenting",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  const [master]=read().objects
  editor.componentAction("insert",master.id)
  const before=read()
  editor.updateLayer({action:"move",ids:[before.objects[2].id],target:master.id,drop:"inside"})
  assert.deepEqual(read(),before)
  editor.pageAction("duplicate",editor.pageId())
  const [original,,first,copy,,second]=read().objects
  assert.notEqual(copy.id,original.id)
  assert.equal(first.instanceOf,original.id)
  assert.equal(second.instanceOf,copy.id)
})

test("linked text and paint overrides merge independently and follow source changes",async t=>{
  const {editor,key,read,create,fonts}=textScene(t)
  registerFont(fonts,Uint8Array.from(readFileSync("app/assets/fonts/Inter-Italic-Variable.ttf")).buffer,"InterItalicVariable")
  const label=create("Original")
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  const [master,path]=read().objects
  editor.componentAction("insert",master.id)
  const base=read(),instance=base.objects.at(-1)
  assert.equal(base.version,14)
  editor.setOverride(label.id,["text"],"Местная подпись")
  const local=read()
  assert.equal(local.version,15)
  assert.deepEqual(drawingDelta(drawing(base),drawing(local)).objects.put.map(i=>i.id),[instance.id])
  assert.equal(local.objects.find(o=>o.id===label.id).text,"Original")
  editor.resetOverrides()
  editor.setOverride(path.id,["layer","fill","color"],"#ff0000")
  const paint=read()
  assert.equal(paint.version,15)
  const merged=mergeDrawing(drawing(base),drawing(local),drawing(paint))
  assert.equal(JSON.parse(merged.content).objects.at(-1).overrides.length,2)
  editor.openFile(merged.content)
  editor.selectLayers([instance.id])
  editor.setOverride(label.id,["size"],42)
  editor.setOverride(label.id,["italic"],true)
  const result=read()
  const original=result.objects.find(o=>o.id===label.id)
  original.text="Updated"
  original.color="#123456"
  editor.openFile(JSON.stringify(result))
  editor.selectLayers([instance.id])
  const svg=await editorFormats(skia,fonts).write(editor.exportFile(),"svg").blob.text()
  assert.match(svg,/#ff0000/i)
  editor.componentAction("detach")
  const detached=read()
  const child=detached.objects.find(i=>i.parentId===instance.id && i.type==="text")
  assert.equal(child.text,"Местная подпись")
  assert.equal(child.color,"#123456")
  assert.equal(child.size,42)
  assert.equal(child.italic,true)
  assert.equal(detached.version,14)
  key("KeyZ",{metaKey:true})
  editor.setOverride(label.id,["text"])
  editor.componentAction("detach")
  assert.equal(read().objects.find(i=>i.parentId===instance.id && i.type==="text").text,"Updated")
})

test("image replacements are deduplicated and released after the last reset",async t=>{
  const {editor,key,read,insert}=rasterScene(t)
  await insert()
  const image=read().objects.at(-1)
  editor.componentAction("create")
  const master=editor.componentLibrary()[0]
  editor.componentAction("insert",master.id)
  const surface=skia.MakeSurface(4,4)
  surface.getCanvas().clear(skia.BLUE)
  const bitmap=surface.makeImageSnapshot()
  const file=new File([bitmap.encodeToBytes()],"blue.png",{type:"image/png"})
  bitmap.delete()
  surface.dispose()
  await editor.replaceInstanceImage(image.id,["assetId"],file)
  const first=read()
  assert.equal(first.assets.length,2)
  assert.notEqual(first.objects.at(-1).overrides[0].value,image.assetId)
  key("KeyD",{metaKey:true})
  const duplicate=read().objects.at(-1)
  editor.resetOverrides()
  assert.equal(read().assets.length,2)
  await editor.replaceInstanceImage(image.id,["assetId"],file)
  assert.equal(read().assets.length,2)
  editor.resetOverrides()
  editor.selectLayers([first.objects.at(-1).id])
  editor.resetOverrides()
  assert.equal(read().assets.length,1)
  key("KeyZ",{metaKey:true})
  assert.equal(read().assets.length,2)
  assert.equal(read().objects.find(i=>i.id===duplicate.id).overrides,undefined)
})

test("override targets follow page copies and are pruned on source deletion",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  const [master,child]=read().objects
  editor.componentAction("insert",master.id)
  editor.setOverride(child.id,["hidden"],true)
  const current=read()
  editor.pageAction("duplicate",editor.pageId())
  const copy=read().objects
  assert.equal(copy[5].overrides[0].target,copy[4].id)
  const bad=structuredClone(current)
  bad.objects[2].overrides[0].target=master.id
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
  bad.objects[2].overrides[0].target=child.id
  bad.objects[2].overrides[0].value=1
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
  editor.openFile(JSON.stringify(current))
  editor.selectLayers([master.id])
  key("Delete")
  const detached=read()
  assert.equal(detached.version,13)
  assert.equal(detached.objects[0].overrides,undefined)
  assert.equal(detached.objects[1].hidden,true)
})

test("instance gradient stops and opacity render independently and survive animated sampling",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyG")
  key("Escape")
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  const [master,child]=read().objects
  const layer=child.appearance[0]
  editor.componentAction("insert",master.id)
  const [instance]=editor.layerSelection()
  for (const stop of layer.gradient.stops)
    editor.setOverride(child.id,["layer",layer.id,"gradient","stop",stop.id,"color"],"#00ff00")
  editor.setOverride(child.id,["layer",layer.id,"opacity"],0.5)
  editor.animation.replace(child.id,[tween(["layer",layer.id,"opacity"],0.1,0.7)])
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const pixel=x=>Array.from(canvas.readPixels(x,175,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB}))
  canvas.clear(skia.TRANSPARENT)
  editor.animation.drawFrame(canvas,1,1)
  assert.ok(Math.abs(pixel(175)[3]-102)<=1)
  assert.deepEqual(pixel(355).slice(0,3),[0,255,0])
  assert.ok(Math.abs(pixel(355)[3]-128)<=1)
  editor.selectLayers([instance])
  editor.setOverride(child.id,["layer",layer.id,"opacity"])
  canvas.clear(skia.TRANSPARENT)
  editor.animation.drawFrame(canvas,1,1)
  assert.ok(Math.abs(pixel(355)[3]-102)<=1)
})

test("pattern assets and stroke width are local and follow clipboard duplication",async t=>{
  const {open,editor,key,read,host}=await texturedScene(t)
  open({kind:"pattern",repeat:"repeat",width:40,height:20},{kind:"stroke",width:12})
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  const [master,path]=read().objects
  editor.componentAction("insert",master.id)
  editor.setOverride(path.id,["layer","bitmap","width"],6)
  const surface=skia.MakeSurface(4,4)
  surface.getCanvas().clear(skia.BLUE)
  const bitmap=surface.makeImageSnapshot()
  const file=new File([bitmap.encodeToBytes()],"blue.png",{type:"image/png"})
  bitmap.delete()
  surface.dispose()
  await editor.replaceInstanceImage(path.id,["layer","bitmap","texture","asset"],file)
  const data=new Map()
  const clipboardData={setData:(k,v)=>data.set(k,v),getData:k=>data.get(k) || "",files:[]}
  for (const type of ["copy","paste"]) host.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{clipboardData}))
  const result=read()
  assert.equal(result.objects.length,4)
  assert.deepEqual(result.objects[3].overrides,result.objects[2].overrides)
  editor.componentAction("detach")
  const paint=read().objects.at(-1).appearance[0]
  assert.equal(paint.width,6)
  assert.equal(paint.texture.asset,result.assets[1].id)
  assert.equal(path.appearance[0].width,12)
  assert.equal(path.appearance[0].texture.asset,result.assets[0].id)
})

test("shadow overrides follow a stable effect ID and disappear when the source removes it",t=>{
  const {editor,key,read}=rasterScene(t)
  const file=read()
  file.objects[0].appearance=[{id:"ink",kind:"fill",visible:true,blendMode:"normal",color:"#123456"},shadow]
  editor.openFile(JSON.stringify(file))
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  const [master,shape]=read().objects
  editor.componentAction("insert",master.id)
  editor.setOverride(shape.id,["layer","fx","blur"],25)
  editor.setOverride(shape.id,["layer","fx","color"],"#00ff00")
  editor.componentAction("detach")
  const effect=read().objects.at(-1).appearance[1]
  assert.equal(effect.blur,25)
  assert.equal(effect.color,"rgba(0, 255, 0, 1)")
  key("KeyZ",{metaKey:true})
  editor.layerItems().find(item=>item.id===shape.id).appearance=decodeAppearance(file.objects[0].appearance.slice(0,1))
  editor.updateLayer({action:"rename",id:shape.id,name:"Flat"})
  assert.equal(read().objects.at(-1).overrides,undefined)
  assert.equal(read().version,14)
})

async function nestedScene(t) {
  const state=rasterScene(t)
  const {key,editor,insert,read}=state
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  const [icon]=read().objects
  editor.componentAction("insert",icon.id)
  editor.componentAction("create")
  const [, ,card,slot]=read().objects
  await insert()
  editor.componentAction("create")
  const photo=read().objects.find(item=>item.component && item.id!==card.id && item.id!==icon.id)
  editor.selectLayers([card.id])
  editor.componentAction("insert",card.id)
  const copy=read().objects.at(-1)
  return {...state,icon,card,slot,photo,copy}
}

test("instance swaps change only the selected projection, preserve placement and reset",async t=>{
  const {editor,icon,slot,photo,copy,key,read}=await nestedScene(t)
  const before=read()
  assert.equal(before.version,16)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  function pixel(x) {
    canvas.clear(skia.TRANSPARENT)
    editor.animation.drawFrame(canvas,1,0)
    return Array.from(canvas.readPixels(x,175,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB}))
  }
  assert.equal(copy.center.x,539)
  const old=pixel(539)
  editor.setOverride(slot.id,["instanceOf"],photo.id)
  const after=read()
  assert.deepEqual(pixel(539),[255,0,0,255])
  assert.deepEqual(pixel(357),old)
  assert.deepEqual(after.objects.find(i=>i.id===slot.id),slot)
  assert.deepEqual(drawingDelta(drawing(before),drawing(after)).objects.put.map(i=>i.id),[copy.id])
  assert.equal(JSON.parse(applyDelta(drawing(before),drawingDelta(drawing(before),drawing(after)),after.name).content).objects.at(-1).overrides[0].value,photo.id)
  editor.setOverride(slot.id,["instanceOf"],icon.id)
  assert.deepEqual(read(),before)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),after)
  editor.componentAction("detach")
  const nested=read().objects.at(-1)
  assert.equal(nested.parentId,copy.id)
  assert.equal(nested.instanceOf,photo.id)
  assert.deepEqual(nested.center,copy.center)
  assert.equal(nested.width,slot.width)
})

test("nested swaps survive page duplication, portable exports and source removal",async t=>{
  const {editor,card,slot,photo,copy,read,key,host}=await nestedScene(t)
  editor.setOverride(slot.id,["instanceOf"],photo.id)
  const file=read()
  const data=new Map()
  const clipboardData={setData:(k,v)=>data.set(k,v),getData:k=>data.get(k) || "",files:[]}
  host.dispatchEvent(Object.assign(new Event("copy",{cancelable:true}),{clipboardData}))
  const portable=parseDocument(data.get("application/x-magenta-frames"))
  assert.equal(portable.objects.some(o=>o.instanceOf || o.component),false)
  assert.equal(portable.objects.at(-1).type,"image")
  assert.equal(portable.assets.length,1)
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.equal(svg.match(/<image /g).length,2)
  editor.pageAction("duplicate",editor.pageId())
  const cloned=editor.layerItems()
  const swap=cloned.at(-1).overrides[0]
  assert.equal(swap.target,cloned[3].id)
  assert.equal(swap.value,cloned[4].id)
  assert.notEqual(swap.value,photo.id)
  editor.openFile(JSON.stringify(file))
  editor.selectLayers([card.id])
  key("Delete")
  const detached=read()
  assert.equal(detached.objects.find(i=>i.id===copy.id).instanceOf,undefined)
  assert.equal(detached.objects.at(-1).type,"image")
  key("KeyZ",{metaKey:true})
  editor.selectLayers([photo.id])
  key("Delete")
  assert.equal(read().objects.at(-1).overrides,undefined)
})

test("cyclic defaults, recursive substitutions and invalid nested files are rejected",async t=>{
  const {editor,slot,icon,card,photo,read}=await nestedScene(t)
  const base=read()
  editor.setOverride(slot.id,["instanceOf"],card.id)
  assert.deepEqual(read(),base)
  editor.selectLayers([slot.id])
  editor.componentAction("swap",card.id)
  assert.deepEqual(read(),base)
  const malformed=structuredClone(base)
  malformed.version=15
  assert.throws(()=>parseDocument(JSON.stringify(malformed)))
  malformed.version=16
  malformed.objects.at(-1).overrides=[{target:slot.id,path:["instanceOf"],value:photo.id}]
  malformed.objects.push({...slot,id:"recursive",parentId:photo.id,instanceOf:card.id})
  assert.throws(()=>parseDocument(JSON.stringify(malformed)))
  malformed.objects.at(-1).parentId=icon.id
  assert.throws(()=>parseDocument(JSON.stringify(malformed)))
})

test("swapping the default keeps the nested layer identity and animation",async t=>{
  const {editor,slot,photo,read}=await nestedScene(t)
  editor.selectLayers([slot.id])
  editor.changeProperty("rotation",35)
  editor.animation.replace(slot.id,[tween(["transform","y"],0,100)])
  const before=read().objects.find(o=>o.id===slot.id)
  editor.componentAction("swap",photo.id)
  const changed=read().objects.find(o=>o.id===slot.id)
  assert.deepEqual(changed,{...before,name:photo.name,instanceOf:photo.id})
})

test("deep swaps distinguish repeated slots on the same component and survive detach",async t=>{
  const {editor,key,read,slot,photo,copy,card}=await nestedScene(t)
  editor.componentAction("insert",card.id)
  const other=read().objects.at(-1)
  editor.changeProperty("x",700)
  editor.selectLayers([copy.id,other.id])
  editor.componentAction("create")
  const wrapper=editor.componentLibrary().at(-1)
  editor.componentAction("insert",wrapper.id)
  const [a,b]=editor.overrideTargets().filter(t=>t.swap)
  assert.equal(a.swap.target,copy.id)
  assert.equal(b.swap.target,other.id)
  assert.deepEqual(a.swap.path,["instanceOf",slot.id])
  editor.setOverride(a.swap.target,a.swap.path,photo.id)
  const local=read()
  assert.equal(local.objects.at(-1).overrides.length,1)
  assert.equal(local.objects.at(-1).overrides[0].value,photo.id)
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.equal(svg.match(/<image /g).length,2)
  editor.componentAction("detach")
  const [first,second]=read().objects.slice(-2)
  assert.equal(first.instanceOf,card.id)
  assert.deepEqual(first.overrides,[{target:slot.id,path:["instanceOf"],value:photo.id}])
  assert.equal(second.instanceOf,card.id)
  assert.equal(second.overrides,undefined)
  key("KeyZ",{metaKey:true})
  editor.setOverride(copy.id,["instanceOf"],photo.id)
  assert.deepEqual(read().objects.at(-1).overrides,[{target:copy.id,path:["instanceOf"],value:photo.id}])
  const bad=structuredClone(local)
  bad.objects.at(-1).overrides[0].path[1]="missing"
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
  bad.objects.at(-1).overrides[0].path[1]=slot.id
  bad.objects.at(-1).overrides[0].value=wrapper.id
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
})

test("a swapped component uses the enclosing frame clock at every projection",async t=>{
  const {editor,slot,photo,read}=await nestedScene(t)
  editor.setOverride(slot.id,["instanceOf"],photo.id)
  editor.groupSelection("wrapFrame")
  const [frame]=editor.layerSelection()
  const image=read().objects.find(item=>item.parentId===photo.id)
  editor.animation.replace(image.id,[tween(["transform","x"],0,100)])
  editor.animation.setPlayback(frame,{start:1,speed:2,reverse:false})
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const pixel=time=>{
    canvas.clear(skia.TRANSPARENT)
    editor.animation.drawFrame(canvas,1,time)
    return Array.from(canvas.readPixels(500,175,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB}))
  }
  assert.deepEqual(pixel(1),[255,0,0,255])
  assert.deepEqual(pixel(2),[255,255,255,255])
})

test("component validation bounds repeated expansion without building the projected tree",async t=>{
  const {read,card,slot}=await nestedScene(t)
  const file=read()
  let previous=card.id
  for (let n=0;n<18;n++) {
    const id="branch"+n
    file.objects.push({...card,id})
    for (const suffix of ["a","b"])
      file.objects.push({...slot,id:id+suffix,parentId:id,instanceOf:previous})
    previous=id
  }
  assert.throws(()=>parseDocument(JSON.stringify(file)),/too large/)
})

test("variant switches remap matching overrides and only change one instance",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  editor.variantAction("states")
  const doc=read()
  assert.equal(doc.version,17)
  const [normal,path,hover,hoverPath]=doc.objects
  assert.deepEqual(doc.objects.filter(i=>i.variant).map(i=>i.variant.properties[0].value),["Default","Hover","Pressed","Disabled"])
  editor.componentAction("insert",normal.id)
  editor.componentAction("insert",normal.id)
  const copy=read().objects.at(-1)
  editor.setOverride(path.id,["layer","fill","color"],"#ff0000")
  editor.changeProperty("rotation",35)
  editor.animation.replace(copy.id,[tween(["transform","y"],0,100)])
  const before=read()
  editor.componentAction("swap",hover.id)
  const after=read(),changed=after.objects.at(-1)
  assert.deepEqual(drawingDelta(drawing(before),drawing(after)).objects.put.map(i=>i.id),[copy.id])
  assert.deepEqual(changed,{...before.objects.at(-1),name:hover.name,instanceOf:hover.id,
    overrides:[{...before.objects.at(-1).overrides[0],target:hoverPath.id}]})
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),before)
  editor.openFile(JSON.stringify(after))
  editor.pageAction("duplicate",editor.pageId())
  const cloned=editor.layerItems()
  assert.notEqual(cloned[0].variant.setId,normal.variant.setId)
  assert.equal(cloned[0].variant.setId,cloned[2].variant.setId)
  assert.equal(cloned.at(-1).instanceOf,cloned[2].id)
  assert.equal(cloned.at(-1).overrides[0].target,cloned[3].id)
})

test("variant sets share their axes and reject ambiguous combinations",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  editor.variantAction("add")
  editor.variantAction("leave")
  const [a,,b]=read().objects
  editor.selectLayers([a.id])
  editor.variantAction("leave")
  editor.selectLayers([a.id,b.id])
  editor.variantAction("combine")
  editor.variantAction("name","Button")
  editor.variantAction("property","Style")
  editor.variantAction("addProperty")
  editor.variantAction("value","Large",1)
  editor.variantAction("value","Hover")
  const before=read()
  assert.deepEqual(before.objects.filter(o=>o.variant).map(o=>o.variant.properties.map(p=>p.value)),[["Hover","Large"],["Hover","Default"]])
  editor.variantAction("removeProperty","",1)
  assert.deepEqual(read(),before)
  const bad=structuredClone(before)
  bad.objects[0].variant.properties[1].value="Default"
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
  bad.objects[0].variant.properties[1].value="Large"
  bad.objects[0].variant.properties[1].name="Other"
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
})

test("variant size follows the original only on axes still at their natural size",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  editor.variantAction("add")
  const [normal,,large]=read().objects
  editor.variantAction("property","Size")
  editor.variantAction("value","Large")
  editor.changeProperty("width",300)
  editor.changeProperty("height",240)
  editor.componentAction("insert",normal.id)
  editor.changeProperty("width",200)
  const before=read().objects.at(-1)
  editor.componentAction("swap",large.id)
  const after=read().objects.at(-1)
  assert.equal(after.width,200)
  assert.equal(after.height,240)
  assert.equal(after.center.x,before.center.x)
  assert.equal(after.center.y-after.height/2,before.center.y-before.height/2)
  editor.componentAction("swap",normal.id)
  assert.deepEqual(read().objects.at(-1),before)
})

test("variant edits merge with concurrent state changes and reject duplicate combinations",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.componentAction("create")
  editor.variantAction("states")
  const [normal,,hover]=read().objects
  editor.componentAction("insert",normal.id)
  const base=read()
  editor.componentAction("swap",hover.id)
  const incoming=structuredClone(base)
  incoming.objects[2].variant.properties[0].value="Over"
  const merged=JSON.parse(mergeDrawing(drawing(base),drawing(read()),drawing(incoming)).content)
  assert.equal(merged.objects[2].variant.properties[0].value,"Over")
  assert.equal(merged.objects.at(-1).instanceOf,hover.id)
  const local=structuredClone(base)
  local.objects[0].variant.properties[0].value="Over"
  assert.throws(()=>mergeDrawing(drawing(base),drawing(local),drawing(incoming)))
})

test("frame constraints resize in both directions from the initial pointer geometry",t=>{
  const {editor,key,drag,pointer,read}=rasterScene(t)
  key("KeyF")
  drag(60,60,300,300)
  const [frame,child]=read().objects
  editor.selectLayers([child.id])
  editor.changeConstraint("x","end")
  editor.changeConstraint("y","stretch")
  const pinned=read()
  assert.equal(pinned.version,18)
  assert.deepEqual(parseDocument(JSON.stringify(pinned)).objects[1].constraints,{x:"end",y:"stretch"})
  editor.selectLayers([frame.id])
  pointer("pointerdown",300,300)
  pointer("pointermove",330,340)
  pointer("pointermove",400,380)
  pointer("pointerup",400,380)
  const points=()=>read().objects[1].paths[0].nodes.map(n=>n.p)
  assert.deepEqual(points(),child.paths[0].nodes.map(({p})=>({x:p.x+100,y:p.y===100?100:330})))
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),pinned)
  drag(300,300,400,380,{metaKey:true})
  assert.deepEqual(read().objects[1],pinned.objects[1])
  key("KeyZ",{metaKey:true})
  drag(60,60,40,40)
  assert.deepEqual(points()[0],{x:100,y:80})
})

test("nested constraints use the resized parent and preserve a stretched child's margins",t=>{
  const {editor,key,drag,read}=rasterScene(t)
  key("KeyF")
  drag(60,60,300,300)
  key("KeyG",{ctrlKey:true,altKey:true})
  const [outer,inner,path]=read().objects
  editor.selectLayers([inner.id])
  editor.changeConstraint("x","stretch")
  editor.changeConstraint("y","stretch")
  editor.selectLayers([path.id])
  editor.changeConstraint("x","scale")
  editor.changeConstraint("y","center")
  editor.selectLayers([outer.id])
  editor.changeProperty("width",480,true)
  const [,nested,child]=read().objects
  assert.equal(nested.width,480)
  assert.deepEqual(child.paths[0].nodes[0].p,{x:140,y:220})
  editor.changeProperty("width",240,true)
  assert.deepEqual(read().objects[2].paths,path.paths)
  const bad=read()
  bad.objects[1].constraints.x="other"
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
})

test("stretch text reflows lines without scaling type and pins the bottom edge",t=>{
  const {editor,key,create,read}=textScene(t)
  const text=create("A longer label that wraps across multiple lines",290)
  editor.selectLayers([text.id])
  key("KeyG",{ctrlKey:true,altKey:true})
  const [frame,before]=read().objects.slice(-2)
  editor.selectLayers([text.id])
  editor.changeConstraint("x","stretch")
  editor.changeConstraint("y","end")
  editor.selectLayers([frame.id])
  editor.changeProperty("width",120)
  const after=read().objects.at(-1)
  assert.equal(after.size,before.size)
  assert.equal(after.column,120)
  assert.ok(after.height>before.height)
  assert.equal(after.center.y+after.height/2,before.center.y+before.height/2)
})

test("mixed constraints on images and vectors keep the other axis, even across page copies",async t=>{
  const {editor,key,insert,read}=rasterScene(t)
  await insert()
  key("KeyA",{metaKey:true})
  key("KeyG",{ctrlKey:true,altKey:true})
  const [frame,path,image]=read().objects
  editor.selectLayers([image.id])
  editor.changeConstraint("x","end")
  editor.selectLayers([path.id,image.id])
  assert.equal(editor.constraintSelection().x,undefined)
  editor.changeConstraint("y","end")
  editor.selectLayers([frame.id])
  const base=read()
  editor.changeProperty("width",frame.width+100)
  const resized=read()
  assert.deepEqual(drawingDelta(drawing(base),drawing(resized)).objects.put.map(o=>o.id),[frame.id,image.id])
  assert.equal(resized.objects[2].center.x,image.center.x+100)
  editor.pageAction("duplicate",editor.pageId())
  const [copy,art,photo]=editor.layerItems()
  assert.deepEqual(art.constraints,{x:"start",y:"end"})
  assert.deepEqual(photo.constraints,{x:"end",y:"end"})
  editor.selectLayers([copy.id])
  editor.changeProperty("height",copy.height+60)
  assert.equal(photo.center.y,image.center.y+60)
  assert.equal(art.paths[0].nodes[0].p.y,160)
})

test("groups pinned inside rotated frames follow the frame's local axes once",t=>{
  const {editor,key,drag,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  key("KeyG",{metaKey:true})
  key("KeyF")
  drag(60,60,300,300)
  const [frame,group]=read().objects
  editor.selectLayers([group.id])
  editor.changeConstraint("x","end")
  editor.selectLayers([frame.id])
  editor.changeProperty("rotation",90)
  const point=()=>read().objects.at(-1).paths[0].nodes[0].p
  const p=point()
  editor.changeProperty("width",frame.width+100)
  assert.ok(Math.abs(point().x-p.x)<1e-6)
  assert.ok(Math.abs(point().y-p.y-100)<1e-6)
})

test("auto layout wraps in visual order, hugs asymmetric padding and supports undo",async t=>{
  const {editor,key,read,insert}=rasterScene(t)
  await insert()
  key("KeyA",{metaKey:true})
  const base=read()
  key("KeyA",{shiftKey:true})
  const doc=read()
  const [frame,path,image]=doc.objects
  assert.equal(doc.version,19)
  assert.equal(frame.layout.direction,"horizontal")
  assert.equal(frame.width,258)
  assert.equal(frame.height,150)
  assert.deepEqual(image.center,{x:308,y:125})
  editor.changeLayout({left:10,right:20,top:15,bottom:25,gap:12,alignY:1})
  const padded=read()
  assert.equal(padded.objects[0].width,292)
  assert.equal(padded.objects[0].height,190)
  assert.deepEqual(padded.objects[1].paths[0].nodes[0].p,{x:110,y:115})
  assert.deepEqual(padded.objects[2].center,{x:322,y:240})
  editor.changeLayout({direction:"vertical",alignX:.5})
  const vertical=read()
  assert.equal(vertical.objects[0].height,252)
  assert.deepEqual(vertical.objects[2].center,{x:185,y:302})
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),padded)
  key("KeyZ",{metaKey:true})
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read().objects.map(({pageId,...item})=>item),base.objects)
  assert.equal(parseDocument(JSON.stringify(vertical)).objects[0].layout.gap,12)
  for (const bad of [null,{...frame.layout,left:-1},{...frame.layout,direction:"bad"}]) {
    const file=structuredClone(doc)
    file.objects[0].layout=bad
    assert.throws(()=>parseDocument(JSON.stringify(file)))
  }
  assert.equal(path.parentId,frame.id)
})

test("auto layout divides Fill, updates hidden siblings, removes layout without moving artwork",async t=>{
  const {editor,key,read,insert}=rasterScene(t)
  await insert()
  key("KeyA",{metaKey:true})
  editor.enableLayout()
  const [frame,path,image]=read().objects
  editor.selectLayers([path.id,image.id])
  editor.changeSizing("x","fill")
  editor.changeSizing("y","fill")
  editor.selectLayers([frame.id])
  editor.changeProperty("width",408)
  const resized=read()
  assert.deepEqual(resized.objects[0].sizing,{x:"fixed",y:"fixed"})
  assert.equal(resized.objects[2].width,200)
  assert.equal(resized.objects[2].height,150)
  assert.equal(resized.objects[1].paths[0].nodes[2].p.x,300)
  editor.updateLayer({action:"hidden",id:path.id})
  assert.equal(read().objects[2].width,408)
  editor.updateLayer({action:"hidden",id:path.id})
  editor.selectLayers([frame.id])
  editor.changeSizing("x","hug")
  assert.equal(read().objects[2].sizing.x,"fixed")
  editor.changeLayout(null)
  assert.equal(read().objects[0].layout,undefined)
  assert.equal(read().objects[2].sizing,undefined)
  assert.equal(read().version,13)
  assert.deepEqual(read().objects[2].center,resized.objects[2].center)
})

test("nested Fill width wraps text before outer Hug height is measured",t=>{
  const {editor,key,create,read}=textScene(t)
  const text=create("A longer label that wraps across multiple lines",290)
  editor.selectLayers([text.id])
  editor.enableLayout()
  const inner=read().objects.at(-2)
  editor.changeLayout({left:10,right:10,top:10,bottom:10})
  editor.selectLayers([text.id])
  editor.changeSizing("x","fill")
  editor.selectLayers([inner.id])
  key("KeyG",{ctrlKey:true,altKey:true})
  editor.enableLayout()
  const outer=read().objects.at(-3)
  editor.changeSizing("y","hug")
  editor.selectLayers([inner.id])
  editor.changeSizing("x","fill")
  editor.selectLayers([outer.id])
  editor.changeProperty("width",140)
  const [parent,child,label]=read().objects.slice(-3)
  assert.equal(child.width,140)
  assert.equal(label.column,120)
  assert.equal(label.size,text.size)
  assert.ok(label.height>text.height)
  assert.equal(child.height,label.height+20)
  assert.equal(parent.height,child.height)
  const file=read()
  editor.openFile(JSON.stringify(file))
  assert.deepEqual(read(),file)
})

test("dragging an image through an auto layout reorders it without losing its frame",async t=>{
  const {editor,key,read,insert,drag}=rasterScene(t)
  await insert()
  key("KeyA",{metaKey:true})
  editor.enableLayout()
  const [frame,path,image]=read().objects
  editor.selectLayers([image.id])
  drag(308,125,124,125)
  const moved=read()
  assert.deepEqual(moved.objects.map(i=>i.id),[frame.id,image.id,path.id])
  assert.equal(moved.objects[1].parentId,frame.id)
  assert.equal(moved.objects[1].center.x,150)
  assert.equal(moved.objects[2].paths[0].nodes[0].p.x,208)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read().objects.map(i=>i.id),[frame.id,path.id,image.id])
})

test("shared color snapshots keep stable local links and reject conflicting updates",t=>{
  const {editor,key,read}=rasterScene(t)
  const style={id:"brand",kind:"color",name:"Brand",light:"#224466",dark:"#eeccaa80"}
  const color=publishColor("source",style)
  const receive=(value,expected)=>editor.styleAction({action:"receive",color:value,expected})
  assert.throws(()=>readPublication({...color,dark:"#xx"}))
  assert.throws(()=>publishColor("source",{...style,kind:"number"}))
  assert.equal(receive(publishColor(read().id,style)),false)
  assert.ok(receive(color))
  const {id}=read().library.entries[0]
  assert.notEqual(id,style.id)
  key("KeyA",{metaKey:true})
  assert.ok(editor.styleAction({action:"bind",field:"Fill 1 color",id}))
  editor.pageAction("duplicate",editor.pageId())
  const before=read()
  editor.openFile(JSON.stringify(before))
  assert.equal(receive(publishColor("other",style)),false)
  assert.equal(editor.styleAction({action:"value",id,theme:"light",value:"#000"}),false)
  assert.deepEqual(read(),before)
  style.name="Primary"
  style.light="#ff0066"
  const next=publishColor("source",style)
  assert.ok(receive(next,color.source.snapshot))
  const saved=read()
  assert.equal(saved.library.entries[0].id,id)
  assert.equal(saved.library.entries[0].name,"Primary")
  assert.equal(saved.objects.length,2)
  assert.ok(saved.objects.every(o=>o.appearance[0].color===next.light && o.links[0].styleId===id))
  const delta=drawingDelta(drawing(before),drawing(saved))
  assert.deepEqual(JSON.parse(applyDelta(drawing(before),delta,saved.name).content).library,saved.library)
  assert.equal(receive(color,color.source.snapshot),false)
  assert.deepEqual(read(),saved)
  const bad=structuredClone(saved)
  bad.library.entries.push({...bad.library.entries[0],name:"Duplicate",id:"duplicate"})
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
  assert.ok(editor.styleAction({action:"theme",theme:"dark"}))
  assert.ok(read().objects.every(o=>o.appearance[0].color===next.dark))
})

test("linked colors switch across pages and survive deltas, undo and detaching one copy",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  const base=read()
  assert.ok(editor.styleAction({action:"create",field:"Fill 1 color",name:"Accent"}))
  const first=read()
  assert.equal(first.version,20)
  const {id}=first.library.entries[0]
  assert.equal(first.objects[0].links[0].styleId,id)
  const delta=drawingDelta(drawing(base),drawing(first))
  assert.deepEqual(delta.library,first.library)
  assert.deepEqual(JSON.parse(applyDelta(drawing(base),delta,first.name).content).library,first.library)
  editor.pageAction("duplicate",editor.pageId())
  assert.ok(editor.styleAction({action:"value",id,theme:"dark",value:"#ff0066"}))
  const light=read()
  assert.ok(editor.styleAction({action:"theme",theme:"dark"}))
  const dark=read()
  assert.ok(dark.objects.every(i=>i.appearance[0].color.includes("255")))
  assert.equal(dark.objects.length,2)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),light)
  editor.openFile(JSON.stringify(dark))
  editor.selectLayers([dark.objects[0].id])
  assert.ok(editor.styleAction({action:"detach",field:"Fill 1 color"}))
  editor.styleAction({action:"theme",theme:"light"})
  const split=read()
  assert.equal(split.objects[0].links,undefined)
  assert.equal(split.objects[0].appearance[0].color,dark.objects[0].appearance[0].color)
  assert.equal(split.objects[1].appearance[0].color,light.objects[1].appearance[0].color)
  editor.styleAction({action:"delete",id})
  assert.equal(read().objects[1].links,undefined)
  assert.equal(read().library.entries.length,0)
  const bad=structuredClone(dark)
  bad.objects[0].links[0].styleId="missing"
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
  bad.objects[0].links[0].styleId=id
  bad.library.entries[0].dark=4
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
})

test("typography and size variables compose and reflow a hugging text frame",t=>{
  const {editor,create,read}=textScene(t)
  const text=create("A repeated word repeated word repeated word",200)
  editor.selectLayers([text.id])
  editor.enableLayout()
  editor.selectLayers([text.id])
  assert.ok(editor.styleAction({action:"create",field:"Typography",name:"Heading"}))
  const heading=read().library.entries[0]
  assert.ok(editor.styleAction({action:"value",theme:"dark",id:heading.id,value:{...heading.light,weight:730,size:36}}))
  assert.ok(editor.styleAction({action:"create",field:"Font size",name:"Label size"}))
  const size=read().library.entries[1]
  assert.ok(editor.styleAction({action:"value",theme:"dark",id:size.id,value:16}))
  assert.ok(editor.styleAction({action:"theme",theme:"dark"}))
  const [frame,label]=read().objects.slice(-2)
  assert.equal(label.weight,730)
  assert.equal(label.size,16)
  assert.equal(label.links.length,2)
  assert.equal(frame.height,label.height)
  assert.ok(label.height<text.height)
  assert.equal(editor.styleAction({action:"value",theme:"light",id:size.id,value:-1}),false)
  assert.ok(editor.styleAction({action:"theme",theme:"light"}))
  assert.equal(read().objects.at(-1).size,text.size)
})

test("a number drives layout padding and gap while effect styles preserve fills",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.enableLayout()
  const [frame,shape]=read().objects
  assert.ok(editor.styleAction({action:"create",field:"Gap",name:"Spacing"}))
  const {id}=read().library.entries[0]
  assert.ok(editor.styleAction({action:"bind",id,field:"Padding left"}))
  assert.equal(read().objects[0].width,158)
  editor.styleAction({action:"value",id,theme:"light",value:20})
  assert.equal(read().objects[0].width,170)
  editor.selectLayers([shape.id])
  assert.equal(editor.styleAction({action:"bind",id,field:"Fill 1 opacity"}),false)
  assert.ok(editor.styleAction({action:"new",kind:"effects",name:"Elevation"}))
  const shadow=read().library.entries[1]
  assert.ok(editor.styleAction({action:"bind",id:shadow.id,field:"Effects"}))
  const [paint,effect]=read().objects[1].appearance
  assert.equal(effect.type,"shadow")
  assert.equal(read().objects[1].links[0].styleId,shadow.id)
  editor.styleAction({action:"value",id:shadow.id,theme:"dark",value:[{...shadow.light[0],blur:35}]})
  editor.styleAction({action:"theme",theme:"dark"})
  const [next,art]=read().objects
  assert.equal(next.id,frame.id)
  assert.equal(next.width,158)
  assert.equal(art.appearance[1].blur,35)
  assert.equal(art.appearance[1].id,effect.id)
  assert.deepEqual(art.appearance[0],paint)
  editor.selectLayers([frame.id])
  editor.changeLayout({left:11})
  assert.deepEqual(read().objects[0].links.map(l=>l.path),[["layout","gap"]])
})

test("editing inactive style values only sends the library and merges with peer renames",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  const base=read()
  editor.styleAction({action:"create",name:"Accent",field:"Fill 1 color"})
  const initial=read()
  const {id}=initial.library.entries[0]
  editor.styleAction({action:"value",id,theme:"dark",value:"#cc0011"})
  const changed=read()
  assert.deepEqual(drawingDelta(drawing(initial),drawing(changed)),{library:changed.library})
  const peer=structuredClone(initial)
  peer.library.entries[0].name="Primary"
  const merged=JSON.parse(mergeDrawing(drawing(initial),drawing(changed),drawing(peer)).content)
  assert.equal(merged.library.entries[0].dark,"#cc0011")
  assert.equal(merged.library.entries[0].name,"Primary")
  const moved=structuredClone(initial)
  moved.objects[0].layerName="Rectangle"
  const inverse=JSON.parse(mergeDrawing(drawing(initial),drawing(moved),drawing(base),true).content)
  assert.equal(inverse.objects[0].layerName,"Rectangle")
  assert.equal(inverse.objects[0].links,undefined)
  assert.equal(inverse.library,undefined)
})

test("color variables update linked component art, preserve instance overrides and export portable artwork",async t=>{
  const {editor,key,read,host}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.styleAction({action:"create",field:"Fill 1 color",name:"Accent"})
  const {id}=read().library.entries[0]
  editor.componentAction("create")
  const [original,child]=read().objects
  editor.componentAction("insert",original.id)
  editor.setOverride(child.id,["layer","fill","color"],"#00ff00")
  editor.styleAction({action:"value",id,theme:"light",value:"#ff0000"})
  assert.equal(read().objects.at(-1).overrides[0].value,"#00ff00")
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.match(svg,/255,\s*0,\s*0|#ff0000/i)
  assert.match(svg,/0,\s*255,\s*0|#00ff00/i)
  editor.selectLayers([original.id])
  const data=new Map()
  const clipboardData={setData:(k,v)=>data.set(k,v),getData:k=>data.get(k) || "",files:[]}
  host.dispatchEvent(Object.assign(new Event("copy",{cancelable:true}),{clipboardData}))
  const portable=parseDocument(data.get("application/x-magenta-frames"))
  assert.ok(portable.objects.every(i=>!i.links))
  assert.equal(portable.library,undefined)
  assert.equal(read().objects[1].links[0].styleId,id)
})

test("linked gradient stops and opacity stay independent of animation keys",t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyG")
  key("Escape")
  key("KeyA",{metaKey:true})
  const [shape]=read().objects
  const layer=shape.appearance[0]
  editor.animation.replace(shape.id,[tween(["layer",layer.id,"opacity"],0.2,0.8)])
  editor.selectLayers([shape.id])
  assert.ok(editor.styleAction({action:"create",field:"Fill 1 stop 1",name:"Start"}))
  assert.ok(editor.styleAction({action:"create",field:"Fill 1 opacity",name:"Opacity"}))
  const [start,opacity]=read().library.entries
  editor.styleAction({action:"value",id:start.id,theme:"dark",value:"#ff0000"})
  editor.styleAction({action:"value",id:opacity.id,theme:"dark",value:0.5})
  const before=read()
  editor.styleAction({action:"theme",theme:"dark"})
  const [result]=read().objects
  assert.equal(result.appearance[0].opacity,0.5)
  assert.deepEqual(result.tracks,before.objects[0].tracks)
  assert.equal(result.links.length,2)
  assert.deepEqual(result.appearance[0].gradient.stops[1],layer.gradient.stops[1])
  assert.notDeepEqual(result.appearance[0].gradient.stops[0],layer.gradient.stops[0])
})

test("page guides snap moves and resizes, support bypass and duplicate independently",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  editor.guideVisibility(true,true)
  editor.changeGuide("x",280)
  const base=read()
  assert.equal(base.version,21)
  const guide=base.pages[0].guides[0]
  key("KeyA",{metaKey:true})
  drag(250,175,277,175)
  assert.equal(read().objects[0].paths[0].nodes[2].p.x,280)
  key("KeyZ",{metaKey:true})
  drag(175,175,202,175)
  assert.equal(read().objects[0].paths[0].nodes[0].p.x,130)
  key("KeyZ",{metaKey:true})
  editor.guideVisibility(false,true)
  drag(175,175,202,175)
  assert.equal(read().objects[0].paths[0].nodes[0].p.x,127)
  editor.pageAction("duplicate",editor.pageId())
  const [copy]=editor.pageGuides()
  assert.notEqual(copy.id,guide.id)
  editor.changeGuide("x",-34.5,copy.id)
  assert.equal(read().pages[0].guides[0].position,280)
  assert.equal(read().pages[1].guides[0].position,-34.5)
  editor.changeGuide("x",null,copy.id)
  assert.equal(read().pages[1].guides,undefined)
  const bad=structuredClone(base)
  bad.pages[0].guides[0].axis="z"
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
})

test("frame grids snap only direct children and stay out of exported artwork",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyF")
  drag(60,60,360,360)
  const [frame,child]=read().objects
  const svg=async()=>editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  const original=await svg()
  editor.changeGrid({kind:"columns",count:3,margin:20,gutter:10})
  editor.changeGrid({kind:"rows",count:3,margin:20,gutter:10})
  const grid=read()
  assert.equal(grid.version,21)
  assert.equal(await svg(),original)
  editor.selectLayers([child.id])
  drag(250,250,247,247)
  assert.deepEqual(read().objects[1].paths[0].nodes[2].p,{x:250,y:250})
  editor.selectLayers([frame.id])
  for (const g of grid.objects[0].grids) editor.changeGrid(null,g.id)
  editor.changeGrid({kind:"square",size:32})
  editor.selectLayers([child.id])
  drag(250,250,282,282)
  assert.deepEqual(read().objects[1].paths[0].nodes[2].p,{x:284,y:284})
  const invalid=read()
  invalid.objects[0].grids[0].size=0
  assert.throws(()=>parseDocument(JSON.stringify(invalid)))
})

test("an axis-constrained resize intersects the grid of a rotated parent",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyF")
  drag(60,60,360,360)
  editor.changeGrid({kind:"square",size:32})
  editor.changeProperty("rotation",45)
  const [frame,shape]=read().objects
  editor.selectLayers([shape.id])
  const right=path=>path.paths[0].nodes.map(n=>n.p).sort((a,b)=>b.x-a.x)[0]
  const p=right(shape)
  drag(p.x,p.y,p.x+5,p.y)
  const q=right(read().objects[1])
  const x=(q.x-frame.center.x+q.y-frame.center.y)/Math.SQRT2+frame.width/2
  assert.ok(Math.abs(x-192)<1e-6,String(x))
  assert.ok(Math.abs(q.y-p.y)<1e-6)
})

function filledAt(shape,points) {
  const path=skia.Path.MakeFromSVGString(pathData(shape))
  if (shape.evenOdd) path.setFillType(skia.FillType.EvenOdd)
  try {return points.map(([x,y])=>path.contains(x,y))}
  finally {path.delete()}
}

test("immediate boolean operations use paint order and return editable native paths in one undo step",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(175,150,325,300)
  const before=read()
  const [base,top]=before.objects
  for (const [action,expected] of Object.entries({
    Union:[true,true,true],Subtract:[true,false,false],Intersect:[false,true,false],Exclude:[true,false,true]
  })) {
    editor.selectLayers([top.id,base.id])
    assert.equal(editor.pathOperands().length,2)
    editor.pathOperation(action,true)
    const result=read()
    assert.equal(result.objects.length,1,action)
    const [shape]=result.objects
    assert.equal(shape.id,base.id)
    assert.deepEqual(filledAt(shape,[[120,120],[200,200],[300,280]]),expected,action)
    assert.ok(shape.paths.every(p=>p.closed && p.nodes.every(n=>n.id)))
    assert.deepEqual(editor.layerSelection(),[base.id])
    assert.equal(parseDocument(JSON.stringify(result)).objects.length,1)
    key("KeyZ",{metaKey:true})
    assert.deepEqual(read(),before)
  }
})

test("boolean subtraction keeps curved holes and style links inside a frame",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.styleAction({action:"create",field:"Fill 1 color",name:"Ink"})
  key("KeyL")
  drag(130,130,220,220)
  key("KeyA",{metaKey:true})
  key("KeyG",{ctrlKey:true,altKey:true})
  const [frame,base,ellipse]=read().objects
  editor.selectLayers([base.id,ellipse.id])
  editor.pathOperation("Subtract",true)
  const result=read()
  assert.equal(result.objects.length,2)
  const shape=result.objects[1]
  assert.equal(shape.parentId,frame.id)
  assert.deepEqual(shape.links,base.links)
  assert.equal(shape.paths.length,2)
  assert.deepEqual(filledAt(parseDocument(JSON.stringify(result)).objects[1],[[110,110],[175,175]]),[true,false])
  const curve=shape.paths.find(p=>p.nodes.some(n=>n.left && n.right))
  assert.ok(curve)
  const {x,y}=curve.nodes[0].p
  drag(x,y,x+12,y+15,{metaKey:true})
  assert.notDeepEqual(read().objects[1].paths,shape.paths)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),result)
})

test("empty intersections leave operands untouched and disjoint union keeps separate contours",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(300,100,400,200)
  key("KeyA",{metaKey:true})
  const before=read()
  editor.pathOperation("Intersect",true)
  assert.deepEqual(read(),before)
  editor.pathOperation("Union",true)
  assert.equal(read().objects[0].paths.length,2)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),before)
})

test("subtract cuts every upper operand and ignores open paths or mixed parents",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(120,120,160,160)
  key("KeyR")
  drag(190,190,230,230)
  key("KeyA",{metaKey:true})
  const base=read()
  editor.pathOperation("Subtract",true)
  const [cut]=read().objects
  assert.equal(cut.paths.length,3)
  assert.deepEqual(filledAt(cut,[[140,140],[210,210],[175,175]]),[false,false,true])
  base.objects[1].paths[0].closed=false
  editor.openFile(JSON.stringify(base))
  key("KeyA",{metaKey:true})
  assert.equal(editor.pathOperands(),undefined)
  editor.pathOperation("Union",true)
  assert.equal(read().objects.length,3)
  editor.selectLayers([base.objects[2].id])
  key("KeyG",{ctrlKey:true,altKey:true})
  editor.selectLayers([base.objects[0].id,base.objects[2].id])
  assert.equal(editor.pathOperands(),undefined)
})

test("alpha masks composite, invert, edit and release without changing the source",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyL")
  drag(130,130,220,220)
  const original=read().objects.map(i=>i.id)
  key("KeyA",{metaKey:true})
  key("KeyM",{metaKey:true,altKey:true})
  const masked=read()
  assert.equal(masked.version,24)
  assert.equal(masked.objects[2].primitive.kind,"ellipse")
  assert.equal(masked.objects[0].maskId,original[1])
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  function pixels() {
    canvas.clear(skia.TRANSPARENT)
    editor.animation.drawFrame(canvas,1,1)
    return [115,175].map(x=>canvas.readPixels(x,175,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]>0)
  }
  assert.deepEqual(pixels(),[false,true])
  const clipboard=pngClipboard(t)
  key("KeyC",{metaKey:true,shiftKey:true})
  const png=await clipboard.image()
  assert.deepEqual([png.width,png.height],[90,90])
  assert.equal(png.pixel(0,0)[3],0)
  assert.equal(png.pixel(45,45)[3],255)
  editor.updateLayer({action:"hidden",id:original[1]})
  assert.deepEqual(pixels(),[true,true])
  editor.updateLayer({action:"hidden",id:original[1]})
  editor.maskAction("invert")
  assert.deepEqual(pixels(),[true,false])
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.match(svg,/<mask id="magenta-mask-/)
  assert.match(svg,/feFuncA/)
  editor.maskAction("edit")
  assert.deepEqual(editor.layerSelection(),[original[1]])
  editor.selectLayers([masked.objects[0].id])
  editor.maskAction("release")
  assert.deepEqual(read().objects.map(i=>i.id),original)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(pixels(),[true,false])
  for (const patch of [{maskId:"missing"},{maskId:masked.objects[0].id},{maskInverted:1}]) {
    const bad=structuredClone(masked)
    Object.assign(bad.objects[0],patch)
    assert.throws(()=>parseDocument(JSON.stringify(bad)))
  }
})

test("mask links stay local on duplication, page copies and component detach",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(130,130,220,220)
  key("KeyA",{ctrlKey:true})
  editor.maskAction("create")
  key("KeyD",{metaKey:true})
  assert.equal(read().objects.length,6)
  editor.componentAction("create")
  const original=read().objects.find(item=>item.component)
  editor.componentAction("insert",original.id)
  editor.componentAction("detach")
  editor.pageAction("duplicate",editor.pageId())
  const file=read()
  const groups=file.objects.filter(item=>item.type==="group")
  assert.equal(groups.length,6)
  assert.equal(new Set(groups.map(group=>group.maskId)).size,6)
  for (const group of groups) assert.equal(file.objects.find(item=>item.id===group.maskId)?.parentId,group.id)
  parseDocument(JSON.stringify(file))
})

test("masked image hit testing passes through transparent regions and deleting the mask keeps the image",async t=>{
  const {editor,key,read,drag,insert}=rasterScene(t)
  await insert()
  key("KeyR")
  drag(390,280,420,320)
  const [,image,source]=read().objects
  editor.selectLayers([image.id,source.id])
  editor.maskAction("create")
  const group=editor.selectedMask()
  editor.selectLayers([])
  drag(365,300,365,300)
  assert.deepEqual(editor.layerSelection(),[])
  drag(400,300,400,300)
  assert.deepEqual(editor.layerSelection(),[group.id])
  editor.maskAction("edit")
  key("Delete")
  const file=read()
  assert.equal(file.objects.find(item=>item.id===group.id)?.maskId,undefined)
  assert.equal(file.objects.find(item=>item.id===image.id).assetId,image.assetId)
  parseDocument(JSON.stringify(file))
})

test("knife clicks open a path, select both ends and support merge, join and undo",t=>{
  const {key,drag,editor,read}=rasterScene(t)
  const original=read()
  key("KeyK")
  drag(175,100,175,100)
  const cut=read().objects[0].paths[0]
  assert.equal(cut.closed,false)
  assert.equal(cut.nodes.length,6)
  assert.deepEqual(cut.nodes[0].p,cut.nodes.at(-1).p)
  assert.notEqual(cut.nodes[0].id,cut.nodes.at(-1).id)
  assert.equal(editor.pointActions().ends,true)
  key("KeyJ",{ctrlKey:true,shiftKey:true})
  const merged=read().objects[0].paths[0]
  assert.equal(merged.closed,true)
  assert.equal(merged.nodes.length,5)
  key("KeyZ",{metaKey:true})
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
  key("KeyK")
  drag(175,100,175,100)
  key("ArrowUp")
  key("KeyJ",{metaKey:true})
  assert.equal(read().objects[0].paths[0].closed,true)
})

test("knife uses the final release, ignores tangencies and cancels a preview",t=>{
  const {key,pointer,read,drag}=rasterScene(t)
  const original=read()
  key("KeyK")
  drag(75,100,275,100)
  assert.deepEqual(read(),original)
  pointer("pointerdown",175,60)
  pointer("pointermove",175,280)
  key("Escape")
  pointer("pointerup",175,280)
  assert.deepEqual(read(),original)
  key("KeyK")
  pointer("pointerdown",175,60)
  pointer("pointerup",175,280,{},true)
  const result=read()
  assert.equal(result.objects[0].id,original.objects[0].id)
  assert.deepEqual(result.objects[0].paths.map(path=>[path.closed,path.nodes.length]),[[false,4],[false,4]])
  parseDocument(JSON.stringify(result))
})

test("a single blade splits one cubic three times without flattening its handles",()=>{
  const shape=vector({width:8,paths:[{closed:false,nodes:[
    {p:new Point(0,-8),right:new Point(100,22)},
    {p:new Point(300,8),left:new Point(-100,-22)}
  ]}]})
  const hits=knifeHits([shape],new Point(-1,0),new Point(301,0),1,()=>true)
  assert.deepEqual(hits.map(hit=>Math.round(hit.p.x)),[60,150,240])
  assert.equal(cutPaths(hits).length,6)
  assert.equal(shape.paths.length,4)
  for (const {nodes:[a,b]} of shape.paths) {
    assert.ok(a.right && b.left)
    assert.equal(a.left,undefined)
    assert.equal(b.right,undefined)
    for (const t of [.2,.5,.8]) {
      const u=1-t
      const p=a.p.multiply(u**3).add(a.p.add(a.right).multiply(3*u*u*t))
        .add(b.p.add(b.left).multiply(3*u*t*t)).add(b.p.multiply(t**3))
      const x=p.x/300
      assert.ok(Math.abs(p.y-100*(x-.2)*(x-.5)*(x-.8))<1e-8)
    }
  }
})

test("the first drag after cutting separates coincident endpoints",t=>{
  const {key,drag,read}=rasterScene(t)
  key("KeyK")
  drag(175,100,175,100)
  drag(175,100,175,60)
  const {nodes}=read().objects[0].paths[0]
  assert.deepEqual([nodes[0].p.y,nodes.at(-1).p.y].sort((a,b)=>a-b),[60,100])
})

test("cutting and welding a keyed anchor preserves both handle tracks",()=>{
  const shape=vector({paths:[circle()]})
  const a=shape.paths[0].nodes[0]
  shape.tracks=["p","right","left"].map(side=>tween(["node",a.id,side,"x"],0,12))
  const hits=knifeHits([shape],a.p,a.p,1,()=>true)
  const ends=new Set(cutPaths(hits))
  assert.equal(ends.size,2)
  assert.equal(shape.tracks.length,4)
  assert.ok(connect([shape],ends,true))
  assert.deepEqual(shape.tracks.map(track=>track.path),["p","right","left"].map(side=>["node",a.id,side,"x"]))
})

test("live corner edits preserve anchors through SVG, PNG, undo, duplication and reload",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyA",{metaKey:true})
  const original=read().objects[0].paths[0].nodes
  drag(114,114,130,130,{metaKey:true,shiftKey:true})
  const first=read()
  assert.equal(first.version,23)
  assert.deepEqual(first.objects[0].paths[0].nodes.map(n=>n.radius),[30,undefined,undefined,undefined])
  editor.changeCorner("smoothing",0,()=>.6)
  editor.changeCorner("radius",2,()=>15)
  const file=read()
  const path=file.objects[0].paths[0]
  assert.deepEqual(path.nodes.map(n=>n.id),original.map(n=>n.id))
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.match(svg,/C/)
  const clipboard=pngClipboard(t)
  key("KeyC",{metaKey:true,shiftKey:true})
  const png=await clipboard.image()
  assert.equal(png.pixel(1,1)[3],0)
  assert.equal(png.pixel(148,1)[3],255)
  editor.resetCorners()
  assert.deepEqual(read().objects[0].paths[0].nodes,original)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),file)
  key("KeyD",{metaKey:true})
  assert.equal(read().objects[1].paths[0].nodes[0].smoothing,.6)
  editor.openFile(JSON.stringify(file))
  assert.deepEqual(read().objects[0].paths[0],path)
  for (const patch of [{radius:-1},{smoothing:1.1},{radius:"4"}]) {
    const bad=structuredClone(file)
    Object.assign(bad.objects[0].paths[0].nodes[0],patch)
    assert.throws(()=>parseDocument(JSON.stringify(bad)))
  }
})

test("live radii share a short edge, recover on resize and keep the original cubics",()=>{
  const path=rectangle()
  const [a,b,c,d]=path.nodes
  a.radius=40
  d.radius=60
  const resolved=roundedPath(path)
  assert.ok(resolved.nodes[0].p.distance(new Point(0,20))<1e-6)
  assert.equal(a.radius,40)
  d.p=new Point(0,150)
  c.p=new Point(100,150)
  assert.ok(roundedPath(path).nodes[0].p.distance(new Point(0,40))<1e-6)
  for (const smoothing of [0,.5,1]) {
    a.smoothing=smoothing
    const list=roundedPath(path).nodes
    assert.ok(list.every(n=>Number.isFinite(n.p.x+n.p.y)))
    assert.ok(list[0].p.distance(new Point(0,40*(1+smoothing)))<1e-5)
    assert.ok(list[0].right.y<0)
  }
  b.free=true
  b.left=new Point(-20,10)
  b.radius=10
  const before=JSON.stringify(path)
  assert.ok(roundedPath(path).nodes.some(n=>n.left && n.right))
  assert.equal(JSON.stringify(path),before)
})

test("corner parameters survive native clipboard and animate without changing source points",t=>{
  const {editor,read,host}=rasterScene(t)
  assert.equal(editor.cornerSelection().length,4)
  editor.changeCorner("radius",-1,()=>12)
  editor.changeCorner("smoothing",1,()=>.4)
  const data=new Map()
  const clipboardData={setData:(k,v)=>data.set(k,v),getData:k=>data.get(k) || "",files:[]}
  for (const type of ["copy","paste"]) host.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{clipboardData}))
  const doc=read()
  assert.equal(doc.objects.length,2)
  const shape=doc.objects[1], node=shape.paths[0].nodes[1]
  assert.equal(node.smoothing,.4)
  assert.equal(node.radius,12)
  shape.tracks=[tween(["node",node.id,"radius"],0,40),tween(["node",node.id,"smoothing"],0,1)]
  const source=parseDocument(JSON.stringify(doc)).objects[1]
  const sampled=sampleObject(source,1).item
  assert.equal(sampled.paths[0].nodes[1].radius,20)
  assert.equal(sampled.paths[0].nodes[1].smoothing,.5)
  assert.notEqual(pathData(sampled),pathData(source))
  assert.equal(source.paths[0].nodes[1].radius,12)
})

test("ellipse sectors, rings and their affine placement survive resizing, editing, export and undo",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyL")
  drag(300,100,500,260)
  const id=read().objects[1].id
  editor.changePrimitive("inner",50)
  const ring=read()
  assert.equal(ring.objects[1].paths.length,2)
  assert.deepEqual(filledAt(parseDocument(JSON.stringify(ring)).objects[1],[[400,180],[475,180]]),[false,true])
  editor.changePrimitive("sweep",90)
  const sector=read().objects[1]
  assert.equal(sector.paths.length,1)
  assert.deepEqual(filledAt(parseDocument(JSON.stringify(read())).objects[1],[[450,140],[350,140],[400,180]]),[true,false,false])
  editor.changePrimitive("start",0)
  assert.deepEqual(filledAt(parseDocument(JSON.stringify(read())).objects[1],[[450,220],[450,140]]),[true,false])
  editor.changePrimitive("sweep",360)
  editor.changePrimitive("inner",0)
  editor.selectLayers([id])
  editor.changeProperty("width",300)
  editor.changePrimitive("inner",42)
  assert.equal(read().objects[1].primitive.inner,42)
  const before=read()
  const svg=async()=>editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  const original=await svg()
  key("KeyO",{metaKey:true,shiftKey:true})
  assert.equal(read().objects[1].primitive,undefined)
  assert.equal(await svg(),original)
  key("KeyZ",{ctrlKey:true})
  assert.deepEqual(read(),before)
})

test("polygon, star, line and arrow support parameter changes and native clipboard",t=>{
  const {editor,key,read,drag,host}=rasterScene(t)
  key("KeyY")
  drag(300,100,500,300)
  editor.changePrimitive("sides",9)
  assert.equal(read().objects[1].paths[0].nodes.length,9)
  key("KeyS")
  drag(300,350,500,550)
  drag(400,334,430,334)
  assert.equal(read().objects[2].primitive.sides,8)
  editor.changePrimitive("inner",60)
  assert.equal(read().objects[2].paths[0].nodes.length,16)
  key("KeyN")
  drag(300,60,500,60,{ctrlKey:true})
  editor.changePrimitive("length",90)
  editor.changePrimitive("angle",90)
  const line=read().objects[3]
  assert.equal(line.primitive.kind,"line")
  assert.equal(line.paths[0].closed,false)
  assert.deepEqual(line.paths[0].nodes[1].p,{x:300,y:150})
  key("KeyN",{shiftKey:true})
  drag(530,250,730,250)
  editor.changePrimitive("head",40)
  editor.changePrimitive("shaft",50)
  const arrow=read().objects[4]
  assert.deepEqual(arrow.primitive,{kind:"arrow",head:40,shaft:50})
  assert.equal(arrow.paths[0].nodes[3].p.x,730)
  const data=new Map()
  const clipboardData={setData:(k,v)=>data.set(k,v),getData:k=>data.get(k) || "",files:[]}
  for (const type of ["copy","paste"]) host.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{clipboardData}))
  assert.deepEqual(read().objects[5].primitive,arrow.primitive)
  editor.changePrimitive("shaft",25)
  assert.equal(read().objects[5].primitive.shaft,25)
  const bad=read()
  bad.objects[1].primitive.sides=10000
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
})

test("shape Auto Key samples point count and inner radius without changing the source",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyS")
  drag(300,100,500,300)
  const source=read().objects[1]
  const animation=editor.animation
  animation.startPreview()
  animation.autoKey({id:source.id,time:2,select(){}})
  editor.changePrimitive("sides",9)
  editor.changePrimitive("inner",75)
  const shape=parseDocument(JSON.stringify(read())).objects[1]
  assert.deepEqual(shape.primitive,source.primitive)
  assert.equal(shape.tracks.length,2)
  const half=sampleObject(shape,1).item
  assert.equal(half.primitive.inner,60)
  assert.equal(half.paths[0].nodes.length,14)
  assert.equal(shape.paths[0].nodes.length,10)
})

test("rectangle expansion bakes live corners into selectable Bézier points",t=>{
  const {editor,key,read}=rasterScene(t)
  editor.changeCorner("radius",0,()=>25)
  editor.changeCorner("smoothing",0,()=>.5)
  const before=read()
  key("KeyO",{ctrlKey:true,shiftKey:true})
  const shape=read().objects[0]
  assert.ok(shape.paths[0].nodes.length>4)
  assert.ok(shape.paths[0].nodes.every(n=>n.id && !n.radius))
  assert.equal(editor.primitiveSelection(),undefined)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),before)
})

test("dragging a polygon control in Animate commits one key and keeps base anchors",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyY")
  drag(300,100,500,300)
  const source=read().objects[1]
  const animation=editor.animation
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  animation.startPreview()
  animation.autoKey({id:source.id,time:2,select(){}})
  animation.drawFrame(surface.getCanvas(),1,2)
  drag(400,84,430,84,{isPrimary:true})
  const result=read().objects[1]
  assert.deepEqual(result.paths,source.paths)
  assert.deepEqual(result.tracks,[{path:["primitive","sides"],keys:[{time:0,value:6},{time:2,value:9}]}])
  animation.drawFrame(surface.getCanvas(),1,2)
})

test("direct point edits detach irregular stars and undo restores parameters",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyS")
  drag(300,100,500,300)
  const source=read().objects[1]
  drag(400,100,420,70)
  assert.equal(read().objects[1].primitive,undefined)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read().objects[1],source)
  editor.selectLayers([source.id])
  editor.changeProperty("rotation",27)
  editor.changePrimitive("sides",11)
  assert.equal(read().objects[1].paths[0].nodes.length,22)
})

test("live booleans preserve editable operands, switch modes, flatten and release",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(175,150,325,300)
  key("KeyA",{metaKey:true})
  const original=read()
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const pixels=()=>{
    canvas.clear(skia.TRANSPARENT)
    editor.animation.drawFrame(canvas,1,0)
    return [[120,120],[200,200],[300,280]].map(([x,y])=>canvas.readPixels(x,y,{width:1,height:1,
      colorType:skia.ColorType.RGBA_8888,alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]>0)
  }
  for (const [action,expected] of Object.entries({
    Union:[true,true,true],Subtract:[true,false,false],Intersect:[false,true,false],Exclude:[true,false,true]
  })) {
    editor.pathOperation(action)
    const result=read()
    assert.equal(result.version,25)
    const [group,...layers]=result.objects
    assert.equal(group.operation,action)
    assert.equal(layers.length,2)
    assert.deepEqual(layers.map(n=>n.id),original.objects.map(n=>n.id))
    assert.ok(layers.every(n=>n.parentId===group.id))
    assert.deepEqual(pixels(),expected)
    assert.equal(parseDocument(JSON.stringify(result)).objects.length,3)
  }
  const group=editor.selectedBoolean().id
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.equal(svg.match(/<path /g).length,1)
  editor.booleanAction("edit")
  assert.equal(editor.isolatedGroup().id,group)
  editor.selectLayers([original.objects[1].id])
  editor.changeProperty("x",280)
  assert.deepEqual(pixels(),[true,true,true])
  editor.exitGroup()
  editor.pathOperation("Intersect")
  assert.deepEqual(pixels(),[false,false,false])
  editor.booleanAction("flatten")
  assert.equal(read().objects.length,3)
  editor.pathOperation("Union")
  const before=read()
  key("KeyO",{ctrlKey:true,shiftKey:true})
  assert.equal(read().objects.length,1)
  assert.equal(read().objects[0].id,group)
  assert.equal(read().objects[0].paths.length,2)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),before)
  editor.booleanAction("release")
  assert.deepEqual(read().objects.map(n=>n.id),original.objects.map(n=>n.id))
  assert.ok(read().objects.every(n=>!n.parentId))
})

test("boolean subtraction samples animated primitives and preserves their tracks through component copies",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyL")
  drag(130,130,220,220)
  const input=read()
  const ellipse=input.objects[1]
  ellipse.tracks=[tween(["transform","x"],0,180),tween(["primitive","inner"],0,50)]
  editor.openFile(JSON.stringify(input))
  key("KeyA",{ctrlKey:true})
  editor.pathOperation("Subtract")
  const snapshot=read()
  assert.equal(snapshot.objects[2].primitive.kind,"ellipse")
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  function pixels(time) {
    canvas.clear(skia.TRANSPARENT)
    editor.animation.drawFrame(canvas,1,time)
    return [175,220].map(x=>canvas.readPixels(x+400,475,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]>0)
  }
  assert.deepEqual(pixels(0),[false,true])
  assert.deepEqual(pixels(.5),[true,true])
  assert.deepEqual(pixels(2),[true,true])
  assert.deepEqual(read(),snapshot)
  const clipboard=pngClipboard(t)
  key("KeyC",{metaKey:true,shiftKey:true})
  const image=await clipboard.image()
  assert.equal(image.pixel(75,75)[3],0)
  assert.equal(image.pixel(10,10)[3],255)
  editor.componentAction("create")
  const component=read().objects[0]
  editor.componentAction("insert",component.id)
  editor.componentAction("detach")
  const detached=read()
  assert.equal(detached.objects.filter(n=>n.operation==="Subtract").length,2)
  assert.equal(detached.objects.filter(n=>n.primitive?.kind==="ellipse" && n.tracks?.length===2).length,2)
  parseDocument(JSON.stringify(detached))
})

test("nested live booleans validate children and resolve in layer order",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(120,120,160,160)
  key("KeyA",{ctrlKey:true})
  editor.pathOperation("Subtract")
  key("KeyR")
  drag(190,190,230,230)
  key("KeyA",{ctrlKey:true})
  editor.pathOperation("Exclude")
  const source=read()
  assert.deepEqual(source.objects.slice(0,2).map(i=>i.operation),["Exclude","Subtract"])
  for (const patch of [{operation:"Other"},{component:true},{maskId:source.objects[1].id}]) {
    const bad=structuredClone(source)
    Object.assign(bad.objects[0],patch)
    assert.throws(()=>parseDocument(JSON.stringify(bad)))
  }
  editor.booleanAction("flatten")
  const [cut]=read().objects
  assert.deepEqual(filledAt(cut,[[140,140],[210,210],[175,175]]),[false,false,true])
})

test("live offset and outline keep the source and expand to editable contours",async t=>{
  const {editor,key,read}=rasterScene(t)
  const source=read().objects[0]
  editor.applyEffect("offset")
  const doc=read()
  assert.equal(doc.version,26)
  assert.equal(doc.objects[1].id,source.id)
  assert.equal(parseDocument(JSON.stringify(doc)).objects[0].vectorEffect.distance,10)
  editor.effectAction("expand")
  assert.deepEqual(filledAt(parseDocument(JSON.stringify(read())).objects[0],[[95,175],[80,175]]),[true,false])
  key("KeyZ",{metaKey:true})
  editor.changeEffect("distance",-15)
  editor.effectAction("expand")
  assert.deepEqual(filledAt(parseDocument(JSON.stringify(read())).objects[0],[[110,175],[120,175]]),[false,true])
  key("KeyZ",{metaKey:true})
  editor.effectAction("release")
  assert.equal(read().objects[0].id,source.id)
  key("KeyA",{metaKey:true})
  editor.applyEffect("outline")
  editor.changeEffect("width",20)
  editor.effectAction("expand")
  assert.deepEqual(filledAt(parseDocument(JSON.stringify(read())).objects[0],[[95,175],[105,175],[175,175]]),[true,true,false])
})

for (const kind of ["mirror","repeat","radial"]) test(kind+" uses one live source and expands to independent layers",async t=>{
  const {editor,key,read}=rasterScene(t)
  key("KeyA",{metaKey:true})
  editor.applyEffect(kind)
  if (kind!=="mirror") editor.changeEffect("count",2)
  const doc=read()
  assert.equal(doc.objects.length,2)
  assert.equal(doc.objects[0].vectorEffect.kind,kind)
  assert.equal(parseDocument(JSON.stringify(doc)).objects.length,2)
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.match(svg,/<use href="#magenta-copies-/)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const pixels=()=>{
    canvas.clear(skia.TRANSPARENT)
    editor.animation.drawFrame(canvas,1,0)
    return [[175,175],[345,175],[175,515]].map(([x,y])=>canvas.readPixels(x,y,{width:1,height:1,
      colorType:skia.ColorType.RGBA_8888,alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]>0)
  }
  const expected=[true,kind!=="radial",kind==="radial"]
  assert.deepEqual(pixels(),expected)
  editor.effectAction("expand")
  assert.equal(read().objects.length,3)
  assert.deepEqual(pixels(),expected)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),doc)
})

test("repeat animation samples the step and count without changing the source",t=>{
  const {editor,read}=rasterScene(t)
  editor.applyEffect("repeat")
  const [group,source]=read().objects
  const animation=editor.animation
  animation.startPreview()
  animation.autoKey({id:group.id,time:2,select(){}})
  editor.changeEffect("count",7)
  editor.changeEffect("x",230)
  const result=parseDocument(JSON.stringify(read())).objects[0]
  assert.deepEqual(result.vectorEffect,group.vectorEffect)
  assert.deepEqual(sampleObject(result,1).item.vectorEffect,{kind:"repeat",x:200,y:0,count:6})
  assert.deepEqual(read().objects[1],source)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  canvas.clear(skia.TRANSPARENT)
  animation.drawFrame(canvas,1,2)
  assert.equal(canvas.readPixels(465,175,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3],255)
})

test("repeated images reuse assets and select the editable source",async t=>{
  const {editor,read,insert}=rasterScene(t)
  await insert()
  editor.applyEffect("repeat")
  editor.changeEffect("count",3)
  const image=read().objects.find(i=>i.type==="image")
  assert.equal(read().assets.length,1)
  editor.effectAction("edit")
  assert.equal(editor.isolatedGroup().vectorEffect.kind,"repeat")
  editor.exitGroup()
  editor.selectLayers([image.parentId])
  editor.effectAction("expand")
  const result=read()
  assert.equal(result.assets.length,1)
  assert.deepEqual(result.objects.filter(i=>i.type==="image").map(i=>i.assetId),Array(3).fill(image.assetId))
})

test("outline follows the source dash cycle and cap on an open path",t=>{
  const {draw,shape,editor}=strokeScene(t)
  shape.paths=[{closed:false,nodes:[{p:{x:100,y:100}},{p:{x:250,y:100}}]}]
  draw({cap:"butt",dash:[20,10,5,10]})
  editor.selectLayers([shape.id])
  editor.applyEffect("offset")
  assert.equal(editor.effectSelection().effect,undefined)
  editor.applyEffect("outline")
  editor.effectAction("expand")
  const result=parseDocument(editor.exportFile().content).objects[0]
  assert.deepEqual(filledAt(result,[[105,95],[125,95],[132,95],[140,95]]),[true,false,true,false])
})

test("resizing a repeat scales its step and copies the full selection as PNG",async t=>{
  const {editor,key,read}=rasterScene(t)
  editor.applyEffect("repeat")
  editor.changeEffect("count",2)
  editor.changeProperty("width",640,true)
  assert.equal(read().objects[0].vectorEffect.x,340)
  const clipboard=pngClipboard(t)
  key("KeyC",{metaKey:true,shiftKey:true})
  const image=await clipboard.image()
  assert.equal(image.width,640)
  assert.equal(image.pixel(320,150)[3],0)
  assert.equal(image.pixel(600,150)[3],255)
})

test("mirror axis and rotation use the source center, cancel and undo as separate gestures",t=>{
  const {editor,read,drag,key,pointer}=rasterScene(t)
  editor.applyEffect("mirror")
  const [group,source]=read().objects
  const effect=()=>read().objects[0].vectorEffect
  drag(260,145,280,155)
  assert.equal(effect().axis,105)
  assert.deepEqual(read().objects[1],source)
  pointer("pointerdown",280,175)
  pointer("pointermove",330,175)
  pointer("pointercancel",330,175)
  assert.equal(effect().axis,105)
  drag(280,60,290,280,{shiftKey:true})
  assert.equal(effect().angle,180)
  key("KeyZ",{metaKey:true})
  assert.equal(effect().angle,90)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read().objects[0],group)
})

test("radial pivot and repeat handles accept constrained motion and the final pointer position",t=>{
  const {editor,read,drag,pointer}=rasterScene(t)
  editor.applyEffect("radial")
  drag(175,345,200,395,{shiftKey:true})
  assert.deepEqual(read().objects[0].vectorEffect,{kind:"radial",x:0,y:220,count:6,sweep:360})
  editor.effectAction("release")
  editor.applyEffect("repeat")
  pointer("pointerdown",348,177)
  pointer("pointerup",378,197,{},true)
  assert.deepEqual(read().objects[0].vectorEffect,{kind:"repeat",x:200,y:20,count:4})
})

test("offset passes through zero and outline width follows the outer edge",t=>{
  const {editor,read,drag}=rasterScene(t)
  editor.applyEffect("offset")
  drag(260,137.5,235,137.5)
  assert.equal(read().objects[0].vectorEffect.distance,-15)
  editor.effectAction("release")
  editor.applyEffect("outline")
  drag(252,137.5,260,137.5)
  assert.equal(read().objects[0].vectorEffect.width,20)
})

test("animated repeat grip records a single two-axis edit and discards cancelled previews",t=>{
  const {editor,read,drag,pointer}=rasterScene(t)
  editor.applyEffect("repeat")
  const [group,source]=read().objects
  const animation=editor.animation
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const draw=()=>animation.drawFrame(surface.getCanvas(),1,2)
  animation.startPreview()
  animation.autoKey({id:group.id,time:2,select(){}})
  draw()
  pointer("pointerdown",345,175,{isPrimary:true})
  pointer("pointermove",370,205)
  draw()
  pointer("pointercancel",370,205)
  assert.deepEqual(read().objects,[group,source])
  draw()
  drag(345,175,385,155,{isPrimary:true})
  const [result,original]=read().objects
  assert.deepEqual(original,source)
  assert.deepEqual(result.vectorEffect,group.vectorEffect)
  assert.deepEqual(result.tracks,[
    {path:["vectorEffect","x"],keys:[{time:0,value:170},{time:2,value:210}]},
    {path:["vectorEffect","y"],keys:[{time:0,value:0},{time:2,value:-20}]}
  ])
})

test("mirror line leaves the top resize grip available and Escape restores a drag",t=>{
  const {editor,read,drag,pointer,key}=rasterScene(t)
  editor.applyEffect("mirror")
  const before=read()
  pointer("pointerdown",260,175)
  pointer("pointermove",280,175)
  key("Escape")
  assert.deepEqual(read(),before)
  drag(260,100,260,70)
  const [group,source]=read().objects
  assert.deepEqual(group.vectorEffect,before.objects[0].vectorEffect)
  assert.equal(Math.min(...source.paths[0].nodes.map(n=>n.p.y)),70)
})

test("rotated repeat maps a screen drag back to local axes",t=>{
  const {editor,read,drag}=rasterScene(t)
  editor.applyEffect("repeat")
  editor.changeEffect("count",2)
  editor.changeProperty("rotation",90)
  const [group,source]=read().objects
  const p=source.paths[0].nodes.map(n=>n.p)
  const x=p.reduce((sum,n)=>sum+n.x,0)/p.length
  const y=p.reduce((sum,n)=>sum+n.y,0)/p.length+170
  drag(x,y,x+25,y+40)
  const [result,original]=read().objects
  assert.equal(result.rotation,group.rotation)
  assert.equal(result.vectorEffect.x,210)
  assert.ok(Math.abs(result.vectorEffect.y+25)<1e-8)
  assert.deepEqual(original,source)
})

test("envelope bends straight edges, keeps source geometry and expands to editable cubics",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  const original=read().objects[0]
  editor.applyEffect("envelope")
  const base=read()
  assert.equal(base.version,27)
  assert.equal(base.objects[0].vectorEffect.kind,"envelope")
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  editor.draw(canvas,1)
  drag(175,100,184,60,{shiftKey:true})
  const file=read()
  assert.equal(file.objects[0].vectorEffect.y1,-40)
  assert.equal(file.objects[0].vectorEffect.x1,0)
  assert.deepEqual(file.objects[1].paths,original.paths)
  assert.throws(()=>parseDocument(JSON.stringify({...file,version:26})))
  const bad=structuredClone(file)
  delete bad.objects[0].vectorEffect.y8
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
  const sample=()=>{
    canvas.clear(skia.TRANSPARENT)
    editor.animation.drawFrame(canvas,1,0)
    return [[175,70],[106,70],[175,52]].map(([x,y])=>canvas.readPixels(x,y,{width:1,height:1,
      colorType:skia.ColorType.RGBA_8888,alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]>0)
  }
  assert.deepEqual(sample(),[true,false,false])
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.match(svg,/<path [^>]*d="M[^"]*C/)
  const clipboard=pngClipboard(t)
  key("KeyC",{metaKey:true,shiftKey:true})
  const image=await clipboard.image()
  assert.equal(image.height,190)
  editor.resetMesh()
  assert.deepEqual(read(),base)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),file)
  editor.effectAction("expand")
  const [expanded]=parseDocument(editor.exportFile().content).objects
  assert.equal(expanded.type,"vector")
  assert.equal(expanded.paths[0].nodes.length,4)
  assert.ok(expanded.paths[0].nodes.some(n=>n.right))
  assert.deepEqual(sample(),[true,false,false])
  key("KeyZ",{metaKey:true})
  editor.effectAction("release")
  assert.equal(read().objects[0].id,original.id)
  assert.deepEqual(read().objects[0].paths,original.paths)
})

test("envelope keyframes animate individual mesh points and reset in one edit",t=>{
  const {editor,read,drag}=rasterScene(t)
  editor.applyEffect("envelope")
  const [group,source]=read().objects
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const animation=editor.animation
  animation.startPreview()
  animation.autoKey({id:group.id,time:2,select(){}})
  animation.drawFrame(surface.getCanvas(),1,2)
  drag(175,175,205,135,{isPrimary:true})
  const result=parseDocument(editor.exportFile().content).objects[0]
  assert.deepEqual(result.vectorEffect,group.vectorEffect)
  assert.deepEqual(result.tracks.map(t=>t.path),[["vectorEffect","x4"],["vectorEffect","y4"]])
  const mid=sampleObject(result,1).item.vectorEffect
  assert.equal(mid.x4,15)
  assert.equal(mid.y4,-20)
  animation.autoKey({id:group.id,time:3,select(){}})
  editor.resetMesh()
  assert.deepEqual(read().objects[0].tracks.map(t=>t.keys.at(-1)),[{time:3,value:0},{time:3,value:0}])
  assert.deepEqual(read().objects[1],source)
})

test("a hidden envelope grid lets the group move and scales local deltas with the selection",t=>{
  const {editor,read,drag,pointer}=rasterScene(t)
  editor.applyEffect("envelope")
  const base=read()
  pointer("pointerdown",100,100)
  pointer("pointermove",90,85)
  pointer("pointercancel",90,85)
  assert.deepEqual(read(),base)
  drag(100,100,90,85)
  editor.toggleMesh()
  const changed=read()
  drag(175,175,200,195)
  assert.deepEqual(read().objects[0].vectorEffect,changed.objects[0].vectorEffect)
  assert.notDeepEqual(read().objects[1].paths,base.objects[1].paths)
  const group=parseDocument(editor.exportFile().content).objects[0]
  editor.changeProperty("width",group.width*2,true)
  const effect=read().objects[0].vectorEffect
  assert.equal(effect.x0,-20)
  assert.equal(effect.y0,-30)
})

test("an open line uses the middle row of the mesh and stays open",t=>{
  const {draw,shape,editor}=strokeScene(t)
  shape.paths=[{closed:false,nodes:[{p:{x:100,y:100}},{p:{x:250,y:100}}]}]
  draw({cap:"butt"})
  editor.selectLayers([shape.id])
  editor.applyEffect("envelope")
  editor.changeEffect("y4",50)
  editor.effectAction("expand")
  const [result]=parseDocument(editor.exportFile().content).objects
  assert.equal(result.paths[0].closed,false)
  assert.equal(result.paths[0].nodes.length,2)
  assert.ok(Math.abs(result.paths[0].nodes[0].right.y-200/3)<1e-6)
})

test("the middle mesh point moves a curved cutout inside a live boolean",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyL")
  drag(155,155,195,195)
  key("KeyA",{ctrlKey:true})
  editor.pathOperation("Subtract")
  editor.applyEffect("envelope")
  drag(175,175,215,175)
  const deformed=read()
  assert.equal(deformed.objects[1].operation,"Subtract")
  assert.equal(deformed.objects[3].primitive.kind,"ellipse")
  const parsed=parseDocument(editor.exportFile().content)
  assert.equal(parsed.objects[0].vectorEffect.x4,40)
  key("KeyO",{metaKey:true,shiftKey:true})
  const [result]=parseDocument(editor.exportFile().content).objects
  assert.equal(result.paths.length,2)
  assert.deepEqual(filledAt(result,[[175,175],[215,175],[245,175],[260,175]]),[true,false,true,false])
  assert.ok(result.paths.some(c=>c.nodes.length>=4 && c.nodes.every(n=>n.left && n.right)))
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),deformed)
})

test("surface envelope bends image pixels, exports PNG and rasterizes with undo",async t=>{
  const {editor,key,read,insert,drag}=rasterScene(t)
  await insert()
  const original=read()
  editor.applyEffect("envelope")
  const group=read().objects[1]
  assert.equal(group.vectorEffect.kind,"surfaceEnvelope")
  assert.equal(read().version,28)
  drag(400,275,400,240)
  const file=read()
  assert.equal(file.objects[1].vectorEffect.y1,-35)
  assert.deepEqual(file.assets,original.assets)
  assert.equal(parseDocument(editor.exportFile().content).objects[2].id,original.objects[1].id)
  assert.throws(()=>parseDocument(JSON.stringify({...file,version:27})))
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const pixels=()=>{
    canvas.clear(skia.TRANSPARENT)
    editor.animation.drawFrame(canvas,1,0)
    return [[400,250],[353,250],[400,300]].map(([x,y])=>[...canvas.readPixels(x,y,{width:1,height:1,
      colorType:skia.ColorType.RGBA_8888,alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})])
  }
  const expected=[[255,0,0,255],[0,0,0,0],[255,0,0,255]]
  assert.deepEqual(pixels(),expected)
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.match(svg,/<image .*href="data:image\/png;base64,/)
  const clipboard=pngClipboard(t)
  key("KeyC",{metaKey:true,shiftKey:true})
  const image=await clipboard.image()
  assert.ok(image.height>=84 && image.height<=87)
  editor.effectAction("expand")
  assert.equal(read().objects[1].type,"image")
  assert.equal(read().objects.length,2)
  assert.deepEqual(pixels(),expected)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),file)
  editor.effectAction("release")
  assert.equal(read().objects[1].id,original.objects[1].id)
})

test("surface envelope keeps text editable and applies again after source editing",async t=>{
  const {create,editor,key,read,write,fonts}=textScene(t)
  const text=create("Magenta")
  editor.applyEffect("envelope")
  editor.changeEffect("y4",18)
  const group=read().objects[1]
  editor.effectAction("edit")
  key("Enter")
  write("Новый текст")
  editor.exitGroup()
  const file=read()
  assert.equal(file.objects[2].id,text.id)
  assert.equal(file.objects[2].text,"Новый текст")
  assert.deepEqual(file.objects[1].vectorEffect,group.vectorEffect)
  const svg=await editorFormats(skia,fonts).write(editor.exportFile(),"svg").blob.text()
  assert.match(svg,/<image .*href="data:image\/png;base64,/)
})

test("one surface envelope warps a mixed selection and nests in repeats",async t=>{
  const {editor,key,read,insert}=rasterScene(t)
  await insert()
  key("KeyA",{metaKey:true})
  editor.applyEffect("envelope")
  editor.changeEffect("x4",40)
  const file=read()
  assert.equal(file.objects.length,3)
  assert.ok(file.objects.slice(1).every(item=>item.parentId===file.objects[0].id))
  editor.applyEffect("repeat")
  editor.changeEffect("count",2)
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.equal((svg.match(/<image /g) ?? []).length,1)
  assert.match(svg,/<use href=/)
  editor.effectAction("release")
  editor.selectLayers([file.objects[0].id])
  editor.effectAction("release")
  assert.deepEqual(read().objects.map(i=>i.type),["vector","image"])
})

test("Auto Key samples a live image mesh without changing its base or asset",async t=>{
  const {editor,insert,read,drag}=rasterScene(t)
  await insert()
  editor.applyEffect("envelope")
  const [base,group,image]=read().objects
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const animation=editor.animation
  animation.startPreview()
  animation.autoKey({id:group.id,time:2,select(){}})
  animation.drawFrame(canvas,1,2)
  drag(400,275,400,235,{isPrimary:true})
  const file=read()
  assert.deepEqual(file.objects[1].tracks,[{path:["vectorEffect","y1"],keys:[{time:0,value:0},{time:2,value:-40}]}])
  assert.deepEqual(file.objects[1].vectorEffect,group.vectorEffect)
  assert.deepEqual(file.objects[0],base)
  assert.deepEqual(file.objects[2],image)
  assert.equal(file.assets.length,1)
  animation.autoKey(undefined)
  const pixel=time=>{
    canvas.clear(skia.TRANSPARENT)
    animation.drawFrame(canvas,1,time)
    return canvas.readPixels(400,248,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  }
  assert.deepEqual([pixel(0),pixel(1),pixel(2)],[0,0,255])
})

test("custom envelope density resamples existing curvature, resets and survives undo",t=>{
  const {editor,read,key}=rasterScene(t)
  editor.applyEffect("envelope")
  editor.changeEffect("y1",-40)
  const base=read()
  editor.changeMeshSize("columns",5)
  const file=read()
  assert.equal(file.version,29)
  const mesh=file.objects[0].vectorEffect
  assert.equal(mesh.rows,3)
  assert.equal(mesh.columns,5)
  assert.ok(Math.abs(mesh.y1+30)<1e-8)
  assert.equal(mesh.y2,-40)
  assert.deepEqual(parseDocument(editor.exportFile().content).objects[0].vectorEffect,mesh)
  for (const bad of [{rows:10},{columns:2.5},{xL0:3},{yD14:4},{x14:undefined}]) {
    const invalid=structuredClone(file)
    Object.assign(invalid.objects[0].vectorEffect,bad)
    assert.throws(()=>parseDocument(JSON.stringify(invalid)))
  }
  assert.throws(()=>parseDocument(JSON.stringify({...file,version:28})))
  editor.resetMesh()
  assert.equal(read().objects[0].vectorEffect.columns,5)
  assert.equal(read().objects[0].vectorEffect.y2,0)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),file)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),base)
})

test("mesh tangent handles bend both sides, Alt splits a pair and reset preserves the knots",t=>{
  const {editor,read,drag,pointer,key}=rasterScene(t)
  editor.applyEffect("envelope")
  const base=read()
  pointer("pointerdown",175,100)
  pointer("pointerup",175,100)
  drag(200,100,200,70)
  const linked=read()
  assert.equal(linked.version,29)
  assert.equal(linked.objects[0].vectorEffect.yR1,-30)
  assert.equal(linked.objects[0].vectorEffect.yL1,30)
  drag(200,70,200,60,{altKey:true})
  const split=read()
  assert.equal(split.objects[0].vectorEffect.yR1,-40)
  assert.equal(split.objects[0].vectorEffect.yL1,30)
  editor.effectAction("expand")
  const [result]=parseDocument(editor.exportFile().content).objects
  assert.deepEqual(filledAt(result,[[140,105],[205,90],[205,70]]),[false,true,false])
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),split)
  editor.resetMesh(true)
  assert.deepEqual(read(),base)
})

test("surface mesh supports non-square density and animated Bézier handles",async t=>{
  const {editor,read,insert,pointer,drag}=rasterScene(t)
  await insert()
  editor.applyEffect("envelope")
  editor.changeMeshSize("columns",2)
  const [base,group,image]=read().objects
  assert.equal(group.vectorEffect.columns,2)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const animation=editor.animation
  animation.startPreview()
  animation.autoKey({id:group.id,time:2,select(){}})
  const draw=()=>animation.drawFrame(canvas,1,2)
  draw()
  pointer("pointerdown",350,275,{isPrimary:true})
  pointer("pointerup",350,275,{isPrimary:true})
  draw()
  drag(383,275,383,230,{isPrimary:true})
  const result=read()
  assert.deepEqual(result.objects[1].tracks,[{path:["vectorEffect","yR0"],keys:[{time:0,value:0},{time:2,value:-45}]}])
  assert.deepEqual(result.objects[1].vectorEffect,group.vectorEffect)
  assert.deepEqual(result.objects[0],base)
  assert.deepEqual(result.objects[2],image)
  assert.equal(sampleObject(parseDocument(editor.exportFile().content).objects[1],1).item.vectorEffect.yR0,-22.5)
  animation.endPreview()
  editor.changeMeshSize("columns",5)
  assert.deepEqual(read(),result)
  animation.startPreview()
  animation.autoKey(undefined)
  canvas.clear(skia.TRANSPARENT)
  draw()
  assert.equal(canvas.readPixels(383,264,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3],255)
})

test("a single Bézier handle on a dense mesh bends only the intended edge segment",t=>{
  const {editor}=rasterScene(t)
  editor.applyEffect("envelope")
  editor.changeMeshSize("columns",9)
  editor.changeEffect("yR0",-45)
  editor.effectAction("expand")
  const [result]=parseDocument(editor.exportFile().content).objects
  assert.deepEqual(filledAt(result,[[106,90],[106,76],[124,90],[175,90]]),[true,false,false,false])
})

test("all six presets deform even a 2×2 envelope and survive density changes and expansion",async t=>{
  const {editor,read,key}=rasterScene(t)
  editor.applyEffect("envelope")
  editor.changeMeshSize("columns",2)
  editor.changeMeshSize("rows",2)
  const original=read()
  const svg=async()=>editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  const plain=await svg()
  const shapes=new Set()
  for (const [preset,point] of Object.entries({
    Arc:[175,50],Bulge:[80,175],Wave:[132,60],Flag:[245,78],Fish:[137,85],Perspective:[65,235]
  })) {
    editor.changePreset(preset,100)
    const file=read()
    assert.equal(file.version,30)
    assert.equal(file.objects[0].vectorEffect.preset,preset)
    if (preset==="Wave") {
      const height=parseDocument(editor.exportFile().content).objects[0].height
      assert.ok(height>=258 && height<261)
    }
    assert.deepEqual(file.objects[1],original.objects[1])
    const markup=await svg()
    assert.notEqual(markup,plain)
    shapes.add(markup)
    editor.changeMeshSize("columns",6)
    editor.changeMeshSize("rows",4)
    assert.equal(read().objects[0].vectorEffect.intensity,100)
    editor.effectAction("expand")
    const [shape]=parseDocument(editor.exportFile().content).objects
    assert.deepEqual(filledAt(shape,[point]),[true],preset)
    for (let i=0;i<3;i++) key("KeyZ",{metaKey:true})
    assert.deepEqual(read(),file)
  }
  assert.equal(shapes.size,6)
  editor.changePreset("None")
  assert.deepEqual(read(),original)
})

test("preset strength and reset preserve manual mesh edits until reset grid",async t=>{
  const {editor,read,key}=rasterScene(t)
  editor.applyEffect("envelope")
  editor.changeEffect("y1",-15)
  editor.changeEffect("yR0",20)
  const manual=read()
  const svg=async()=>editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  const initial=await svg()
  editor.changePreset("Arc",150)
  assert.equal(read().objects[0].vectorEffect.intensity,100)
  editor.changePreset("Arc",0)
  assert.equal(await svg(),initial)
  editor.changePreset("Perspective",-85)
  editor.changePreset("Fish")
  assert.equal(read().objects[0].vectorEffect.intensity,-85)
  assert.equal(read().objects[0].vectorEffect.yR0,20)
  const file=read()
  assert.throws(()=>parseDocument(JSON.stringify({...file,version:29})))
  for (const patch of [{preset:"bad"},{intensity:-101},{intensity:undefined}]) {
    const bad=structuredClone(file)
    Object.assign(bad.objects[0].vectorEffect,patch)
    assert.throws(()=>parseDocument(JSON.stringify(bad)))
  }
  editor.changePreset("None")
  assert.deepEqual(read(),manual)
  key("KeyZ",{metaKey:true})
  editor.resetMesh()
  assert.equal(read().objects[0].vectorEffect.preset,undefined)
  assert.equal(read().objects[0].vectorEffect.y1,0)
})

test("surface preset auto keys strength from zero and leaves the image asset unchanged",async t=>{
  const {editor,read,insert}=rasterScene(t)
  await insert()
  editor.applyEffect("envelope")
  const original=read()
  const group=original.objects[1]
  const animation=editor.animation
  animation.startPreview()
  animation.autoKey({id:group.id,time:2,select(){}})
  editor.changePreset("Arc",100)
  const file=read()
  assert.equal(file.version,30)
  assert.deepEqual(file.objects[1].vectorEffect,group.vectorEffect)
  assert.deepEqual(file.assets,original.assets)
  const result=parseDocument(editor.exportFile().content).objects[1]
  const mid=sampleObject(result,1).item.vectorEffect
  assert.equal(mid.preset,"Arc")
  assert.equal(mid.intensity,50)
  animation.autoKey({id:group.id,time:4,select(){}})
  editor.changePreset("Wave",-100)
  const next=parseDocument(editor.exportFile().content).objects[1]
  assert.equal(sampleObject(next,3).item.vectorEffect.intensity,0)
  assert.equal(sampleObject(next,4).item.vectorEffect.preset,"Wave")
  animation.autoKey(undefined)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  const pixel=time=>{
    canvas.clear(skia.TRANSPARENT)
    animation.drawFrame(canvas,1,time)
    return canvas.readPixels(400,254,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  }
  assert.deepEqual([pixel(0),pixel(1),pixel(2)],[0,0,255])
})

test("blend interpolates paint and stroke, bends on canvas, exports and expands without losing originals",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(400,100,550,250)
  const input=read()
  input.objects.forEach((shape,i)=>{
    const paint={visible:true,blendMode:"normal",color:i ? "#0000ff" : "#ff0000"}
    shape.appearance=[{...paint,id:"f",kind:"fill"},{...paint,id:"s",kind:"stroke",width:i ? 10 : 2}]
  })
  editor.openFile(JSON.stringify(input))
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  editor.changeEffect("steps",1)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  editor.draw(canvas,1)
  drag(275,175,280,75,{shiftKey:true})
  drag(375,175,375,75)
  const file=read()
  assert.equal(file.version,31)
  assert.deepEqual(file.objects[0].vectorEffect,{kind:"blend",steps:1,x1:0,y1:-100,x2:0,y2:-100})
  assert.throws(()=>parseDocument(JSON.stringify({...file,version:30})))
  for (const steps of [0,1.5,129]) {
    const bad=structuredClone(file)
    bad.objects[0].vectorEffect.steps=steps
    assert.throws(()=>parseDocument(JSON.stringify(bad)))
  }
  canvas.clear(skia.TRANSPARENT)
  editor.animation.drawFrame(canvas,1,0)
  const pixel=canvas.readPixels(325,100,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})
  assert.deepEqual(Array.from(pixel),[128,0,128,255])
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.match(svg,/128, 0, 128|#800080/)
  editor.effectAction("expand")
  const expanded=read()
  assert.equal(expanded.objects.length,4)
  assert.equal(expanded.objects[0].vectorEffect,undefined)
  const mid=expanded.objects[2]
  assert.equal(mid.appearance[1].width,6)
  assert.equal(mid.appearance[0].color,"rgba(128, 0, 128, 1)")
  assert.deepEqual(filledAt(parseDocument(editor.exportFile().content).objects[2],[[325,100],[325,200]]),[true,false])
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),file)
  editor.effectAction("release")
  assert.deepEqual(read().objects.map(i=>i.paths),input.objects.map(i=>i.paths))
})

test("blend follows a multi-segment guide by length and matches different closed knot counts",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(400,100,550,250)
  key("KeyR")
  drag(200,350,400,410)
  const file=read()
  file.objects[1].paths[0].nodes.pop()
  file.objects[1].paths[0].nodes.reverse()
  file.objects[2].paths=[{closed:false,nodes:[{p:{x:100,y:100}},{p:{x:100,y:200}},{p:{x:400,y:200}}]}]
  editor.openFile(JSON.stringify(file))
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  editor.changeEffect("steps",1)
  assert.equal(parseDocument(editor.exportFile().content).objects.length,4)
  editor.effectAction("expand")
  const shapes=parseDocument(editor.exportFile().content).objects.slice(1)
  assert.equal(shapes.length,3)
  assert.ok(shapes[1].paths[0].nodes.length>4)
  assert.deepEqual(filledAt(shapes[1],[[200,200],[325,175]]),[true,false])
  assert.deepEqual(filledAt(shapes[0],[[100,100],[200,200]]),[true,false])
})

test("blend auto keys steps and spine handles independently",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(400,100,550,250)
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  const [group]=read().objects
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  editor.animation.startPreview()
  editor.animation.autoKey({id:group.id,time:2,select(){}})
  editor.changeEffect("steps",10)
  editor.animation.drawFrame(surface.getCanvas(),1,2)
  drag(275,175,275,95,{isPrimary:true})
  const result=parseDocument(editor.exportFile().content).objects[0]
  assert.deepEqual(result.vectorEffect,group.vectorEffect)
  const mid=sampleObject(result,1).item.vectorEffect
  assert.equal(mid.steps,8)
  assert.equal(mid.y1,-40)
})

test("blend aligns reversed open paths and mixes gradient stops and axes",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(400,100,550,250)
  const file=read()
  file.objects.forEach((shape,i)=>{
    const y=100+200*i
    const nodes=[{p:{x:100,y}},{p:{x:400,y}}]
    shape.paths=[{closed:false,nodes:i ? nodes.reverse() : nodes}]
    shape.fill=false
    shape.appearance=[{id:"s",kind:"stroke",visible:true,blendMode:"normal",width:4,
      gradient:{kind:"linear",start:{x:0,y:0},end:{x:1-i,y:i},
        stops:[{id:"a",offset:0,color:i ? "#ffffff" : "#000000"},{id:"b",offset:1,color:"#ff0000"}]}}]
  })
  editor.openFile(JSON.stringify(file))
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  editor.changeEffect("steps",1)
  editor.effectAction("expand")
  const middle=read().objects[2]
  assert.deepEqual(middle.paths[0].nodes.map(n=>n.p),[{x:100,y:200},{x:400,y:200}])
  assert.deepEqual(middle.appearance[0].gradient.end,{x:.5,y:.5})
  assert.equal(middle.appearance[0].gradient.stops[0].color,"rgba(128, 128, 128, 1)")
  assert.equal(parseDocument(editor.exportFile().content).objects.length,4)
})

test("blend alignment rotates endpoints and intermediate paths by the local tangent and keeps sources",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(400,100,550,250)
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  editor.changeEffect("steps",1)
  editor.changeEffect("y1",-100)
  editor.changeEffect("y2",-100)
  const base=read()
  editor.alignBlend(true)
  const aligned=read()
  assert.equal(aligned.version,32)
  assert.deepEqual(aligned.objects.slice(1),base.objects.slice(1))
  assert.throws(()=>parseDocument(JSON.stringify({...aligned,version:31})))
  const bad=structuredClone(aligned)
  bad.objects[0].vectorEffect.alignToPath=1
  assert.throws(()=>parseDocument(JSON.stringify(bad)))
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  editor.effectAction("expand")
  const shapes=parseDocument(editor.exportFile().content).objects.slice(1)
  for (const [i,shape] of shapes.entries()) {
    const [a,b]=shape.paths[0].nodes
    const direction=b.p.subtract(a.p)
    assert.ok(Math.abs(direction.x+(i-1)*direction.y)<1e-6)
    assert.ok(svg.includes(pathData(shape)))
  }
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),aligned)
  editor.alignBlend(false)
  assert.deepEqual(read(),base)
})

test("blend alignment keys switch on without changing the base effect",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(100,400,250,550)
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  const [group]=read().objects
  editor.animation.startPreview()
  editor.animation.autoKey({id:group.id,time:2,select(){}})
  editor.alignBlend(true)
  const doc=read()
  assert.equal(doc.version,32)
  const result=parseDocument(editor.exportFile().content).objects[0]
  assert.deepEqual(result.vectorEffect,group.vectorEffect)
  assert.equal(sampleObject(result,1).item.vectorEffect.alignToPath,false)
  assert.equal(sampleObject(result,2).item.vectorEffect.alignToPath,true)
})

test("blend rotates curved handles and selection bounds on a vertical custom guide",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(400,100,550,250)
  key("KeyR")
  drag(50,350,400,410)
  const file=read()
  for (const shape of file.objects.slice(0,2)) {
    shape.paths=[{closed:true,nodes:[{p:{x:0,y:0},right:{x:30,y:0}},{p:{x:120,y:0}},
      {p:{x:120,y:40}},{p:{x:0,y:40}}]}]
  }
  file.objects[2].paths=[{closed:false,nodes:[{p:{x:300,y:150}},{p:{x:300,y:450}}]}]
  editor.openFile(JSON.stringify(file))
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  editor.changeEffect("steps",1)
  editor.alignBlend(true)
  const group=parseDocument(editor.exportFile().content).objects[0]
  assert.ok(Math.abs(group.width-40)<1e-6)
  assert.ok(Math.abs(group.height-420)<1e-6)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  canvas.clear(skia.TRANSPARENT)
  editor.animation.drawFrame(canvas,1,0)
  const alpha=(x,y)=>canvas.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  assert.equal(alpha(300,345),255)
  assert.equal(alpha(345,300),0)
  editor.effectAction("expand")
  const [first,mid,last]=parseDocument(editor.exportFile().content).objects.slice(1)
  for (const shape of [first,last]) {
    const handle=shape.paths[0].nodes[0].right
    assert.ok(Math.abs(handle.x)<1e-6)
    assert.equal(handle.y,30)
  }
  assert.deepEqual(filledAt(mid,[[300,345],[345,300]]),[true,false])
})

test("blend distance follows arc length, preserves step mode and exports the eased distribution",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(400,100,550,250)
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  editor.changeEffect("steps",4)
  const base=read()
  editor.distributeBlend({byDistance:true,spacing:150,easeX1:1/3,easeY1:0,easeX2:2/3,easeY2:0})
  const file=read()
  assert.equal(file.version,33)
  assert.equal(file.objects[0].vectorEffect.steps,4)
  assert.throws(()=>parseDocument(JSON.stringify({...file,version:32})))
  for (const patch of [{spacing:0},{easeX2:1.1},{easeY1:-1},{byDistance:"false"}]) {
    const bad=structuredClone(file)
    Object.assign(bad.objects[0].vectorEffect,patch)
    assert.throws(()=>parseDocument(JSON.stringify(bad)))
  }
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  editor.effectAction("expand")
  const shapes=parseDocument(editor.exportFile().content).objects.slice(1)
  assert.equal(shapes.length,3)
  const xs=shapes[1].paths[0].nodes.map(n=>n.p.x)
  assert.ok(Math.abs((Math.min(...xs)+Math.max(...xs))/2-212.5)<.001)
  assert.ok(svg.includes(pathData(shapes[1])))
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),file)
  editor.distributeBlend({byDistance:false,spacing:50,easeY1:1/3,easeY2:2/3})
  assert.deepEqual(read(),base)
  editor.distributeBlend({byDistance:true,spacing:100})
  editor.changeEffect("y1",-300)
  editor.changeEffect("y2",-300)
  editor.effectAction("expand")
  assert.equal(read().objects.length,8)
})

test("blend spacing and easing key independently with a discrete mode switch",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(400,100,550,250)
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  const [group]=read().objects
  editor.animation.startPreview()
  editor.animation.autoKey({id:group.id,time:2,select(){}})
  editor.distributeBlend({byDistance:true,spacing:90,easeX1:1,easeY2:0})
  const file=read()
  assert.equal(file.version,33)
  assert.throws(()=>parseDocument(JSON.stringify({...file,version:32})))
  const result=parseDocument(editor.exportFile().content).objects[0]
  assert.deepEqual(result.vectorEffect,group.vectorEffect)
  const middle=sampleObject(result,1).item.vectorEffect
  assert.equal(middle.byDistance,false)
  assert.equal(middle.spacing,70)
  assert.ok(Math.abs(middle.easeX1-2/3)<1e-6)
  assert.ok(Math.abs(middle.easeY2-1/3)<1e-6)
  assert.equal(sampleObject(result,2).item.vectorEffect.byDistance,true)
})

test("reverse spine mirrors eased placements without changing the source order or path",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(400,100,550,250)
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  editor.distributeBlend({byDistance:true,spacing:150,easeY1:0,easeY2:0})
  const base=read()
  editor.distributeBlend({reverseSpine:true})
  const reversed=read()
  assert.equal(reversed.version,34)
  assert.deepEqual(reversed.objects.slice(1),base.objects.slice(1))
  assert.throws(()=>parseDocument(JSON.stringify({...reversed,version:33})))
  for (const patch of [{reverseSpine:1},{rotationOffset:-361}]) {
    const bad=structuredClone(reversed)
    Object.assign(bad.objects[0].vectorEffect,patch)
    assert.throws(()=>parseDocument(JSON.stringify(bad)))
  }
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  editor.effectAction("expand")
  const shapes=parseDocument(editor.exportFile().content).objects.slice(1)
  assert.equal(shapes.length,3)
  for (const [i,center] of [475,437.5,175].entries()) {
    const xs=shapes[i].paths[0].nodes.map(n=>n.p.x)
    assert.ok(Math.abs((Math.min(...xs)+Math.max(...xs))/2-center)<.001)
    assert.ok(svg.includes(pathData(shapes[i])))
  }
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),reversed)
  editor.distributeBlend({reverseSpine:false})
  assert.deepEqual(read(),base)
})

test("reversed custom spine follows each segment and adds the offset to its tangent",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(400,100,550,250)
  key("KeyR")
  drag(200,350,400,410)
  const input=read()
  input.objects[2].paths=[{closed:false,nodes:[{p:{x:100,y:100}},{p:{x:100,y:200}},{p:{x:400,y:200}}]}]
  editor.openFile(JSON.stringify(input))
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  editor.changeEffect("steps",1)
  editor.alignBlend(true)
  editor.distributeBlend({reverseSpine:true,rotationOffset:90})
  editor.alignBlend(false)
  assert.equal(read().objects[0].vectorEffect.rotationOffset,90)
  editor.alignBlend(true)
  editor.effectAction("expand")
  const shapes=parseDocument(editor.exportFile().content).objects.slice(1)
  for (const [i,[x,y,dx,dy]] of [[400,200,150,0],[200,200,150,0],[100,100,0,150]].entries()) {
    const [a,b]=shapes[i].paths[0].nodes
    assert.ok(Math.abs(b.p.x-a.p.x-dx)<1e-6 && Math.abs(b.p.y-a.p.y-dy)<1e-6)
    assert.deepEqual(filledAt(shapes[i],[[x,y]]),[true])
  }
})

test("blend reverse uses hold keys and rotation offset interpolates in degrees",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyR")
  drag(400,100,550,250)
  key("KeyA",{metaKey:true})
  editor.applyEffect("blend")
  editor.alignBlend(true)
  const [group]=read().objects
  editor.animation.startPreview()
  editor.animation.autoKey({id:group.id,time:2,select(){}})
  editor.distributeBlend({reverseSpine:true,rotationOffset:-90})
  assert.equal(read().version,34)
  assert.throws(()=>parseDocument(JSON.stringify({...read(),version:33})))
  const result=parseDocument(editor.exportFile().content).objects[0]
  assert.deepEqual(result.vectorEffect,group.vectorEffect)
  const mid=sampleObject(result,1).item.vectorEffect
  assert.equal(mid.reverseSpine,false)
  assert.equal(mid.rotationOffset,-45)
  assert.equal(sampleObject(result,2).item.vectorEffect.reverseSpine,true)
})

test("width tool edits one side, slides, cancels and deletes samples without deleting the stroke",t=>{
  const {editor,key,read,drag,pointer}=rasterScene(t)
  key("KeyN")
  drag(100,350,500,350)
  const base=read()
  key("KeyW")
  drag(300,350,300,320)
  const file=read()
  const path=()=>read().objects.at(-1).paths[0]
  assert.equal(file.version,35)
  const [sample]=path().widths
  assert.ok(Math.abs(sample.at-.5)<1e-6)
  assert.equal(sample.left,sample.right)
  assert.deepEqual(path().nodes,base.objects.at(-1).paths[0].nodes)
  assert.throws(()=>parseDocument(JSON.stringify({...file,version:34})))
  for (const patch of [{at:-1},{left:-1},{id:""},{right:1001}]) {
    const bad=structuredClone(file)
    Object.assign(bad.objects.at(-1).paths[0].widths[0],patch)
    assert.throws(()=>parseDocument(JSON.stringify(bad)))
  }
  drag(300,320,300,290,{altKey:true})
  const [edited]=path().widths
  assert.equal(edited.left,sample.left*2)
  assert.equal(edited.right,sample.right)
  drag(300,350,400,350)
  assert.ok(Math.abs(path().widths[0].at-.75)<1e-6)
  assert.equal(path().widths[0].id,sample.id)
  const moved=read()
  pointer("pointerdown",400,290)
  pointer("pointermove",400,260)
  key("Escape")
  assert.deepEqual(read(),moved)
  key("Delete")
  assert.deepEqual(read(),base)
  key("Delete")
  assert.deepEqual(read(),base)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),moved)
})

test("width tool shares the profile across canvas, SVG and Outline Stroke",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyN")
  drag(100,350,500,350)
  key("KeyW")
  drag(300,350,300,310,{altKey:true})
  const doc=read()
  assert.deepEqual(parseDocument(JSON.stringify(doc)).objects.at(-1).paths[0].widths,doc.objects.at(-1).paths[0].widths)
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  canvas.clear(skia.TRANSPARENT)
  editor.animation.drawFrame(canvas,1,0)
  const alpha=(x,y)=>canvas.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  assert.equal(alpha(300,320),255)
  assert.equal(alpha(300,360),0)
  assert.equal(alpha(120,320),0)
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  assert.match(svg,/data-magenta-path=/)
  key("KeyV")
  drag(300,320,300,320)
  editor.applyEffect("outline")
  editor.effectAction("expand")
  const shape=parseDocument(editor.exportFile().content).objects.at(-1)
  assert.deepEqual(filledAt(shape,[[300,320],[300,360],[120,320]]),[true,false,false])
})

test("width tool follows a cubic through reversal, cutting and welding",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  const input=read()
  Object.assign(input.objects[0],{fill:false,width:10,paths:[{closed:false,nodes:[
    {p:{x:100,y:300},right:{x:0,y:-200}},{p:{x:500,y:300},left:{x:0,y:-200}}
  ]}]})
  editor.openFile(JSON.stringify(input))
  const paths=()=>read().objects[0].paths
  key("KeyW")
  drag(300,150,300,120,{altKey:true})
  const [sample]=paths()[0].widths
  assert.ok(Math.abs(sample.at-.5)<1e-6)
  assert.ok(Math.abs(sample.left-6)<1e-5)
  assert.equal(sample.right,1)
  key("KeyV")
  key("KeyA",{metaKey:true})
  key("KeyX")
  const [reversed]=paths()[0].widths
  assert.equal(reversed.right,sample.left)
  assert.equal(reversed.left,1)
  key("KeyK")
  drag(300,120,300,170)
  const [a,b]=paths()
  assert.equal(a.widths.at(-1).at,1)
  assert.equal(b.widths[0].at,0)
  assert.notEqual(a.widths.at(-1).id,b.widths[0].id)
  for (const p of [a.widths.at(-1),b.widths[0]]) assert.ok(Math.abs(p.right-6)<1e-5)
  key("KeyJ",{ctrlKey:true,shiftKey:true})
  assert.equal(paths().length,1)
  assert.equal(paths()[0].widths.length,1)
  assert.ok(Math.abs(paths()[0].widths[0].at-.5)<1e-6)
})

test("width tool presets stay editable and taper to a true point",()=>{
  const path={closed:false,nodes:[{p:new Point(0,0)},{p:new Point(100,0)}]}
  let n=0
  const id=()=>String(++n)
  applyWidthPreset(path,"Taper end",id)
  assert.equal(widthPreset(path),"Taper end")
  const layer=new EditorStroke({id:"line",paint:"#000",width:20,cap:"round"})
  const outline=profileOutline(skia,{paths:[path]},layer)
  try {
    assert.ok(outline.contains(10,8))
    assert.ok(!outline.contains(95,2))
    assert.ok(!outline.contains(101,0))
  } finally {outline.delete()}
  reverse(path)
  assert.equal(widthPreset(path),"Taper start")
  path.widths[0].left=2
  assert.equal(widthPreset(path),"Custom")
  applyWidthPreset(path,"Uniform",id)
  assert.equal(path.widths,undefined)
})

test("width tool closed strokes preserve holes, alignment and the seam",()=>{
  const path=circle()
  let n=0
  const id=()=>String(++n)
  applyWidthPreset(path,"Bulge",id)
  assert.equal(path.widths.length,2)
  const start=path.nodes[0].p
  const radial=start.subtract(new Point(50,50)).normalize()
  for (const position of ["center","inside","outside"]) {
    const layer=new EditorStroke({id:"s",paint:"#000",width:10,join:"round"},position)
    const outline=profileOutline(skia,{paths:[path]},layer)
    try {
      const hit=d=>outline.contains(start.x+radial.x*d,start.y+radial.y*d)
      assert.equal(hit(-50),false)
      assert.equal(hit(-2),position!=="outside")
      assert.equal(hit(2),position!=="inside")
      assert.equal(hit(12),false)
      assert.equal(hit(-108),position!=="inside")
    } finally {outline.delete()}
  }
  reverse(path)
  assert.equal(widthPreset(path),"Bulge")
  const shape=vector({paths:[path]})
  const p=path.nodes[1].p
  cutPaths(knifeHits([shape],p,p,1,()=>true))
  assert.equal(path.closed,false)
  assert.equal(path.widths[0].at,0)
  assert.equal(path.widths.at(-1).at,1)
  assert.ok(Math.abs(path.widths[0].left-1.5)<1e-5)
  assert.equal(path.widths[0].left,path.widths.at(-1).left)
  const samples=[{at:.2,left:3,right:1},{at:.8,left:1,right:3}]
  assert.ok(Math.abs(widthAt(samples,0,true).left-2)<1e-6)
  assert.deepEqual(widthAt(samples,0,true),widthAt(samples,1,true))
})

function animatedWidth(t,uniform=false) {
  const scene=rasterScene(t)
  const {editor,key,read,drag}=scene
  key("KeyN")
  drag(100,350,500,350)
  if (!uniform) {
    key("KeyW")
    drag(300,350,300,320)
    key("KeyV")
  }
  const id=read().objects.at(-1).id
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const animation=editor.animation
  animation.startPreview()
  function show(time) {
    animation.autoKey({id,time,width:true,select(){}})
    animation.drawFrame(surface.getCanvas(),1,time)
  }
  const sample=time=>sampleObject(parseDocument(editor.exportFile().content).objects.at(-1),time).item.paths[0].widths[0]
  return {...scene,animation,show,sample,id}
}

test("width tool Auto Key records independent sides and position on sampled geometry",t=>{
  const {show,read,pointer,drag,animation,id,sample,key}=animatedWidth(t)
  const base=read().objects.at(-1)
  const original=base.paths[0].widths[0]
  show(2)
  drag(300,320,300,300,{isPrimary:true,altKey:true})
  const left=animation.tracks(id)
  assert.deepEqual(left.map(t=>t.path),[["widthPoint",original.id,"left"]])
  assert.deepEqual(left[0].keys,[{time:0,value:30},{time:2,value:50}])
  show(2)
  pointer("pointerdown",300,350,{isPrimary:true})
  pointer("pointermove",330,350)
  show(2)
  assert.deepEqual(animation.tracks(id),left)
  pointer("pointerup",400,350,{},true)
  show(2)
  drag(400,380,400,420,{isPrimary:true,altKey:true})
  assert.deepEqual(animation.tracks(id).map(t=>t.path[2]),["left","at","right"])
  const mid=sample(1)
  assert.ok(Math.abs(mid.at-.625)<1e-6)
  assert.equal(mid.left,40)
  assert.equal(mid.right,50)
  assert.deepEqual(read().objects.at(-1).paths,base.paths)
  show(2)
  pointer("pointerdown",400,300,{isPrimary:true})
  pointer("pointermove",400,270)
  key("Escape")
  pointer("pointerup",400,270)
  assert.equal(sample(2).left,50)
  key("KeyZ",{metaKey:true})
  assert.equal(sample(2).right,30)
})

test("width tool Auto Key creates a uniform base and both sides in one undo step",t=>{
  const {show,read,drag,animation,id,sample,key}=animatedWidth(t,true)
  const base=read()
  show(3)
  drag(300,350,300,330,{isPrimary:true})
  assert.deepEqual(animation.tracks(id).map(t=>t.path[2]),["left","right"])
  assert.equal(sample(0).left,1)
  assert.equal(sample(3).right,20)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),base)
})

test("width tool Auto Key edits a translated stroke, keeps easing and follows reversal",t=>{
  const {animation,show,drag,id,read}=animatedWidth(t)
  const point=read().objects.at(-1).paths[0].widths[0]
  const easing=[.2,0,.8,1]
  animation.replace(id,[
    {path:["transform","x"],keys:[{time:0,value:50}]},
    {path:["widthPoint",point.id,"left"],keys:[{time:0,value:30},{time:2,value:40,easing}]}
  ])
  show(2)
  drag(350,310,350,290,{isPrimary:true,altKey:true})
  show(2)
  drag(350,350,450,350,{isPrimary:true})
  const shape=parseDocument(JSON.stringify(read())).objects.at(-1)
  assert.deepEqual(shape.tracks[1].keys.at(-1),{time:2,value:60,easing})
  reverse(shape.paths[0],shape)
  shape.tracks=validateTracks(shape,shape.tracks)
  const sample=sampleObject(shape,2).item.paths[0].widths[0]
  assert.equal(sample.left,30)
  assert.equal(sample.right,60)
  assert.ok(Math.abs(sample.at-.25)<1e-6)
  delete shape.paths[0].widths
  pruneTracks(shape)
  assert.deepEqual(shape.tracks.map(t=>t.path),[["transform","x"]])
})

test("width tool dashes use local asymmetric caps, dots, signed phase and odd patterns",()=>{
  const path={closed:false,nodes:[{p:new Point(0,0)},{p:new Point(200,0)}],
    widths:[{id:"w",at:.5,left:3,right:1}]}
  function hit(options,points) {
    const layer=new EditorStroke({id:"s",paint:"#000",width:10,dash:[20,30],cap:"butt",...options})
    const outline=profileOutline(skia,{paths:[path]},layer)
    try {return points.map(p=>outline.contains(...p))} finally {outline.delete()}
  }
  assert.deepEqual(hit({},[[1,-9],[40,0],[101,-14],[101,7],[124,0]]),[false,false,true,false,false])
  const ends=[[91,-5],[91,3],[99,-14],[89,-5]]
  assert.deepEqual(hit({cap:"square"},ends),[true,true,true,false])
  assert.deepEqual(hit({cap:"round"},ends),[true,false,true,false])
  assert.deepEqual(hit({cap:"round",dash:[0,50]},[[0,0],[25,0],[100,-14],[100,7],[109,-5]]),[true,false,true,false,true])
  assert.deepEqual(hit({cap:"square",dash:[0,50]},[[91,3],[111,-5]]),[true,false])
  assert.deepEqual(hit({dash:[0,50]},[[100,0],[50,0]]),[false,false])
  const samples=[[5,0],[15,0],[45,0],[95,-12],[115,0]]
  assert.deepEqual(hit({dashOffset:10},samples),[true,false,true,true,false])
  assert.deepEqual(hit({dashOffset:-40},samples),hit({dashOffset:10},samples))
  assert.deepEqual(hit({dashOffset:-5,dash:[10,5,20]},[[2,0],[8,0],[17,0],[22,0],[43,0],[53,0],[65,0]]),
    [false,true,false,true,false,true,false])
})

test("width tool closed dashes join across the seam and keep aligned dots round",()=>{
  const path=rectangle()
  path.widths=[{id:"w",at:0,left:1.5,right:1.5}]
  const shape={paths:[path]}
  function hit(position,options,points) {
    const layer=new EditorStroke({id:"s",paint:"#000",width:10,join:"miter",...options},position)
    const outline=profileOutline(skia,shape,layer)
    try {return points.map(p=>outline.contains(...p))} finally {outline.delete()}
  }
  assert.deepEqual(hit("center",{dash:[20,30],dashOffset:10,cap:"butt"},[[-5,-5],[3,-5],[25,0]]),[true,true,false])
  for (const [position,d] of [["inside",1],["outside",-1]]) {
    assert.deepEqual(hit(position,{dash:[0,50],dashOffset:-25,cap:"round"},
      [[25,7*d],[25,-3*d],[31,7*d],[31,d],[25,16*d]]),[true,false,true,false,false])
  }
})

test("width tool samples dash phase, width, cap and gap keys together without modifying the source",()=>{
  const shape=vector({paths:[{closed:false,nodes:[{p:new Point(0,0)},{p:new Point(200,0)}],
    widths:[{id:"w",at:.5,left:1,right:1}]}]})
  shape.appearance=decodeAppearance([{id:"s",kind:"stroke",visible:true,blendMode:"normal",color:"#123456",
    width:10,cap:"butt",dash:[20,30],dashOffset:0}])
  shape.tracks=validateTracks(shape,[tween(["widthPoint","w","left"],1,3),
    tween(["layer","s","dashOffset"],0,20),tween(["layer","s","dash","1"],30,40),
    tween(["layer","s","cap"],"butt","square")])
  const frame=sampleObject(shape,1).item
  const layer=frame.appearance.get("s")
  assert.equal(layer.dashOffset,10)
  assert.deepEqual(layer.dash,[20,35])
  assert.equal(layer.cap,"butt")
  const outline=profileOutline(skia,frame,layer)
  try {
    assert.ok(outline.contains(102,-9))
    assert.ok(!outline.contains(102,7))
    assert.ok(!outline.contains(97,0))
  } finally {outline.delete()}
  assert.equal(sampleObject(shape,2).item.appearance.get("s").cap,"square")
  assert.equal(shape.appearance.get("s").dashOffset,0)
  assert.equal(shape.paths[0].widths[0].left,1)
})

test("width tool renders identical dashed coverage on canvas, in SVG and after expanding Outline Stroke",async t=>{
  const {editor,key,read,drag}=rasterScene(t)
  const input=read()
  Object.assign(input.objects[0],{fill:false,evenOdd:true,paths:[{closed:false,nodes:[{p:{x:100,y:350}},{p:{x:500,y:350}}]}],
    appearance:[{id:"s",kind:"stroke",visible:true,blendMode:"normal",color:"#123456",
      width:10,cap:"round",dash:[20,80],dashOffset:10}]})
  editor.openFile(JSON.stringify(input))
  key("KeyW")
  drag(300,350,300,320)
  const samples=[[300,325],[325,350],[350,350],[130,350],[302,385]]
  const expected=[true,true,false,false,false]
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  canvas.clear(skia.TRANSPARENT)
  editor.animation.drawFrame(canvas,1,0)
  assert.deepEqual(samples.map(([x,y])=>canvas.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]>127),expected)
  const svg=await editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  const d=svg.match(/data-magenta-path="[^"]+"[^>]*fill-rule="nonzero" d="([^"]+)"/)[1]
  const outline=skia.Path.MakeFromSVGString(d)
  try {assert.deepEqual(samples.map(([x,y])=>outline.contains(x,y)),expected)} finally {outline.delete()}
  key("KeyV")
  drag(300,325,300,325)
  const {image}=pngClipboard(t)
  key("KeyC",{metaKey:true,shiftKey:true})
  const png=await image()
  assert.equal(png.height,60)
  assert.equal(png.pixel(Math.floor(png.width/2),5)[3],255)
  assert.equal(png.pixel(Math.floor(png.width/2)+50,30)[3],0)
  const original=read()
  editor.applyEffect("outline")
  const live=read()
  editor.effectAction("expand")
  const shape=parseDocument(editor.exportFile().content).objects.at(-1)
  assert.deepEqual(filledAt(shape,samples),expected)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),live)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
})

test("width tool places dots on a cubic by arc length and restarts the phase on sibling paths",()=>{
  const arc={closed:false,nodes:[{p:new Point(0,100),right:new Point(0,-100)},
    {p:new Point(100,100),left:new Point(0,-100)}],widths:[{id:"w",at:.5,left:3,right:1}]}
  const sibling={closed:false,nodes:[{p:new Point(0,150)},{p:new Point(200,150)}]}
  const layer=new EditorStroke({id:"s",paint:"#000",width:10,dash:[0,200],dashOffset:-100,cap:"round"})
  const outline=profileOutline(skia,{paths:[arc,sibling]},layer)
  try {
    assert.ok(outline.contains(50,13))
    assert.ok(!outline.contains(50,34))
    assert.ok(outline.contains(100,150))
    assert.ok(!outline.contains(100,142))
    assert.ok(!outline.contains(60,150))
  } finally {outline.delete()}
})

test("profile cache borrows unchanged outlines, invalidates live edits and releases removed paths",()=>{
  const shape=vector({paths:[{closed:false,nodes:[{p:new Point(0,0)},{p:new Point(100,0)}],
    widths:[{id:"w",at:.5,left:2,right:1}]}]})
  shape.appearance=decodeAppearance([{id:"s",kind:"stroke",visible:true,blendMode:"normal",color:"#123456",
    width:10,cap:"butt",dash:[20,10]}])
  const cache=pathCache(skia)
  function outline(version) {
    cache.get(shape,version)
    return cache.profile(shape,shape.appearance.get("s"),profileOutline)
  }
  const version={}
  const first=outline(version)
  assert.equal(first,outline(version))
  assert.equal(first,outline())
  assert.equal(first,outline({}))
  assert.equal(first.contains(45,-15),false)
  shape.paths[0].widths[0].left=5
  const wider=outline()
  assert.ok(first.isDeleted())
  assert.ok(wider.contains(45,-15))
  shape.appearance=shape.appearance.update("s",{dashOffset:10})
  const shifted=outline({})
  assert.ok(wider.isDeleted())
  assert.equal(shifted.contains(45,-15),false)
  shape.paths[0].nodes[1].p=new Point(200,0)
  const moved=outline()
  assert.ok(shifted.isDeleted())
  cache.retain([])
  assert.ok(moved.isDeleted())
})

test("marker batches reuse storage and preserve subpixel handles when selected or hovered",()=>{
  const node={p:new Point(2,2),left:new Point(.1,0),right:new Point(-.1,0)}
  const samples=[]
  const ctx={drawAtlas(image,sprites,transforms){
    samples.push({buffer:sprites.buffer,slots:[...sprites],xy:[...transforms]})
  }}
  const paint={setColor(){},setStyle(){}}
  const draw=(z,selected=new Set(),hovered)=>drawMarkers(skia,ctx,paint,[node],selected,hovered,
    around(new Point(),100),z,skia.RED,skia.BLACK)
  draw(1)
  draw(2)
  assert.equal(samples[0].slots.length,4)
  assert.equal(samples[1].buffer,samples[0].buffer)
  assert.notDeepEqual(samples[0].xy,samples[1].xy)
  draw(1,new Set([handle(node,"left")]))
  draw(1,new Set(),handle(node,"right"))
  draw(10)
  assert.equal(samples[2].slots[0],3*28)
  assert.equal(samples[3].slots[4],6*28)
  assert.equal(samples[4].slots.length,12)
  assert.equal(samples[4].slots[4],0)
})

test("cached width outlines update on pointer move, cancel and undo without changing neighboring strokes",t=>{
  const {editor,key,drag,pointer}=rasterScene(t)
  for (const y of [350,480]) {
    key("KeyN")
    drag(100,y,500,y)
    key("KeyW")
    drag(300,y,300,y-25)
  }
  key("KeyV")
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const canvas=surface.getCanvas()
  function draw() {
    canvas.clear(skia.TRANSPARENT)
    editor.draw(canvas,1)
    const alpha=y=>canvas.readPixels(323,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
    assert.equal(alpha(335),255)
    assert.equal(alpha(310),0)
    return alpha(440)
  }
  assert.equal(draw(),0)
  key("KeyW")
  pointer("pointerdown",300,480)
  pointer("pointerup",300,480)
  pointer("pointerdown",300,455)
  pointer("pointermove",300,425)
  assert.equal(draw(),255)
  key("Escape")
  assert.equal(draw(),0)
  drag(300,455,300,425)
  assert.equal(draw(),255)
  key("KeyZ",{metaKey:true})
  assert.equal(draw(),0)
})

test("large coordinate history is exact and charges shared layouts and endpoints once",()=>{
  const codec=historyCodec()
  const make=offset=>JSON.stringify({name:"a\0b",nodes:Array.from({length:2000},(_,i)=>
    ({id:String(i),p:{x:i*1e-9+offset,y:-i-.1}}))})
  const a=codec.encode(make(0)),b=codec.encode(make(1))
  assert.ok(a.verticesOnly && b.verticesOnly)
  assert.equal(a.layout,b.layout)
  assert.equal(codec.decode(a),make(0))
  assert.equal(codec.encode(make(1)),b)
  assert.equal(codec.read(a),make(0))
  assert.equal(codec.decode(b),make(1))
  const assets=[]
  const structural=codec.store({content:make(0),assets,expected:{content:make(1),assets}},undefined,true)
  assert.equal(structural.content,a)
  assert.equal(structural.expected.content,make(1))
  assert.equal(codec.read(structural.expected.content),make(1))
  assert.ok(codec.encode(make(1)).verticesOnly)
  const undo=[{content:a,assets,expected:{content:b,assets}},{content:b,assets}]
  const bytes=a.layout.length*2+a.values.byteLength+b.values.byteLength
  trimHistory(undo,[],bytes)
  assert.equal(undo.length,2)
  trimHistory(undo,[],bytes-1)
  assert.equal(undo.length,1)
  const nodes=JSON.parse(make(0)).nodes
  const doc={objects:[{type:"vector",paths:[{nodes}]}]}
  nodes.at(-1).p.x=9
  assert.equal(restoreVertices(doc,a,b),false)
  assert.equal(nodes[0].p.x,0)
  nodes.at(-1).p.x=a.values.at(-2)
  const changed=[]
  assert.equal(restoreVertices(doc,a,b,changed),true)
  assert.deepEqual(changed,[0])
  assert.equal(nodes[0].p.x,1)
})

test("dense selection scales and moves at 100%, replays every vertex and keeps remote additions",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  const doc=newDocument()
  for(let i=0;i<600;i++){
    const x=100+i%30*12,y=100+Math.floor(i/30)*12
    doc.objects.push(vector({fill:true,paths:[box(new Point(x,y),new Point(x+9,y+9),false,false,false)]}))
  }
  editor.openFile(serializeDocument(doc))
  key("KeyA",{metaKey:true})
  drag(100,100,135,130)
  const scaled=read()
  const start=d=>d.objects[0].paths[0].nodes[0].p
  assert.equal(start(scaled).x,135)
  drag(200,200,230,220)
  const moved=read()
  assert.equal(start(moved).x,165)
  key("ArrowRight")
  const nudged=read()
  for(let i=0;i<600;i++) assert.equal(nudged.objects[i].paths[0].nodes[0].p.x,moved.objects[i].paths[0].nodes[0].p.x+1)
  const undo=()=>key("KeyZ",{metaKey:true})
  const redo=()=>key("KeyZ",{metaKey:true,shiftKey:true})
  undo()
  assert.deepEqual(read(),moved)
  undo()
  assert.deepEqual(read(),scaled)
  redo()
  redo()
  assert.deepEqual(read(),nudged)
  const peer=vector({paths:[rectangle()]})
  nudged.objects.push(peer)
  editor.applyShared(drawing(nudged))
  undo()
  assert.equal(read().objects.at(-1).id,peer.id)
  assert.deepEqual(read().objects.slice(0,-1),moved.objects)
})

test("bulk preview paints the latest matrix, projects peer paths and commits once on release",t=>{
  const {editor,key,pointer,read}=rasterScene(t)
  const doc=newDocument()
  for(let i=0;i<256;i++){
    const x=100+i%16*20,y=100+Math.floor(i/16)*20
    doc.objects.push(vector({fill:true,paths:[box(new Point(x,y),new Point(x+12,y+12),false,false,false)]}))
  }
  editor.openFile(serializeDocument(doc))
  key("KeyA",{metaKey:true})
  const original=read()
  const first=()=>editor.layerItems()[0].paths[0].nodes[0].p
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const ctx=surface.getCanvas()
  const draw=()=>{ctx.clear(skia.TRANSPARENT);editor.draw(ctx,1);surface.flush()}
  const alpha=(x,y)=>ctx.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  pointer("pointerdown",206,206)
  pointer("pointermove",236,216)
  draw()
  assert.equal(first().x,100)
  assert.equal(alpha(136,116),255)
  assert.equal(alpha(106,106),0)
  pointer("pointermove",256,226)
  draw()
  assert.equal(alpha(156,126),255)
  assert.match(editor.gesturePaths()[0],/^M150 120L/)
  pointer("pointercancel",256,226)
  assert.deepEqual(read(),original)
  pointer("pointerdown",100,100)
  pointer("pointermove",130,120)
  draw()
  assert.equal(first().x,100)
  assert.equal(alpha(135,125),255)
  assert.equal(alpha(106,106),0)
  pointer("pointerup",140,130,{},true)
  assert.equal(first().x,140)
  assert.equal(first().y,130)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)

  const gizmo=frame(editor.layerItems().flatMap(item=>item.paths[0].nodes),1)
  const grip=gizmo.rotations[0].position
  const target=grip.rotate(Math.PI/2,gizmo.bounds.center)
  pointer("pointerdown",grip.x,grip.y)
  pointer("pointermove",target.x,target.y,{shiftKey:true})
  draw()
  assert.equal(first().x,100)
  pointer("pointerup",target.x,target.y,{shiftKey:true})
  assert.ok(first().distance(new Point(412,100))<1e-6)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
})

test("matrix preview preserves paint order, rejects partial edits and falls back without a texture",()=>{
  const items=Array.from({length:257},()=>vector({fill:true,paths:[rectangle()]}))
  const all=items.flatMap(item=>item.paths[0].nodes)
  assert.equal(transformPreview(items,new Set(all.slice(1))),undefined)
  const gap=new Set(all)
  for(const n of items[10].paths[0].nodes) gap.delete(n)
  assert.equal(transformPreview(items,gap),undefined)
  const selected=new Set(all.slice(4))
  const layer=transformPreview(items,selected)
  assert.equal(layer.shapes[0],items[1])
  let attempts=0,paints=0,applied=0
  const ctx={makeSurface(){attempts++;return null},save(){},restore(){},
    concat(matrix){assert.deepEqual(matrix,[1,0,9,0,1,7,0,0,1])}}
  layer.move(new Point(9,7),()=>applied++)
  for(let i=0;i<2;i++) layer.draw(skia,ctx,1,()=>paints++)
  assert.equal(attempts,1)
  assert.equal(paints,2)
  layer.end(false)
  assert.equal(applied,0)
  items[1].parentId="frame"
  assert.equal(transformPreview(items,selected),undefined)
})

function previewPixels(t,editor) {
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const ctx=surface.getCanvas()
  return ()=>{
    ctx.clear(skia.TRANSPARENT)
    editor.draw(ctx,1)
    surface.flush()
    const info={width:1,height:1,colorType:skia.ColorType.RGBA_8888,alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB}
    return (x,y)=>[...ctx.readPixels(x,y,info)]
  }
}

test("group preview scales bitmap and vector children once and cancels without changing the source",async t=>{
  const {editor,key,pointer,read,insert}=rasterScene(t)
  await insert()
  key("KeyA",{metaKey:true})
  key("KeyG",{metaKey:true})
  const initial=read()
  const draw=previewPixels(t,editor)
  const scale=()=>{
    pointer("pointerdown",450,325)
    pointer("pointermove",625,437.5)
    assert.equal(editor.layerItems()[2].width,100)
    assert.deepEqual(draw()(550,400),[255,0,0,255])
  }
  scale()
  pointer("pointercancel",625,437.5)
  assert.deepEqual(read(),initial)
  scale()
  pointer("pointerup",625,437.5)
  assert.deepEqual(draw()(550,400),[255,0,0,255])
  assert.equal(read().objects[2].width,150)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),initial)
})

test("moving a painted child preserves the frame clip and includes shadow outside the selection",t=>{
  const {editor,key,pointer,read}=rasterScene(t)
  const doc=newDocument()
  const parent={id:"card",type:"frame",center:new Point(200,200),width:200,height:200,
    color:"#ffffff",clip:true,name:"Card",rotation:0}
  const child=vector({fill:true,paths:[box(new Point(120,130),new Point(200,210),false,false,false)],
    appearance:decodeAppearance([{kind:"fill",visible:true,id:"base",blendMode:"normal",color:"#0000ff"},shadow])})
  child.parentId=parent.id
  doc.objects=[parent,child]
  editor.openFile(serializeDocument(doc))
  editor.selectLayers([child.id])
  const draw=previewPixels(t,editor)
  const initial=read()
  pointer("pointerdown",160,170)
  pointer("pointermove",250,170,{ctrlKey:true})
  const pixel=draw()
  assert.equal(editor.layerItems()[1].paths[0].nodes[0].p.x,120)
  assert.deepEqual(pixel(270,170),[0,0,255,255])
  assert.deepEqual(pixel(297,170),[255,0,0,255])
  assert.equal(pixel(306,170)[3],0)
  pointer("pointerup",250,170)
  assert.equal(read().objects[1].paths[0].nodes[0].p.x,210)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),initial)
})

test("text corner preview defers typography changes and restores the original on undo",t=>{
  const {editor,key,pointer,read,create}=textScene(t)
  const text=create("Test")
  const original=read()
  const draw=previewPixels(t,editor)
  editor.selectLayers([text.id])
  const x=text.center.x+text.width/2,y=text.center.y+text.height/2
  pointer("pointerdown",x,y)
  pointer("pointermove",x+text.width,y+text.height,{ctrlKey:true})
  draw()
  assert.equal(editor.layerItems().at(-1).size,text.size)
  pointer("pointerup",x+text.width,y+text.height)
  assert.ok(Math.abs(read().objects.at(-1).size-text.size*2)<.01)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
})

test("matrix preview blends the moving shape with its real backdrop",t=>{
  const {editor,pointer}=rasterScene(t)
  const doc=newDocument()
  const shape=(x,color,blendMode)=>vector({fill:true,paths:[box(new Point(x,100),new Point(x+80,180),false,false,false)],
    appearance:decodeAppearance([{kind:"fill",visible:true,id:"paint",blendMode,color}])})
  const moving=shape(100,"#0000ff","multiply")
  doc.objects=[shape(250,"#ffff00","normal"),moving]
  editor.openFile(serializeDocument(doc))
  editor.selectLayers([moving.id])
  const draw=previewPixels(t,editor)
  pointer("pointerdown",140,140)
  pointer("pointermove",290,140,{ctrlKey:true})
  assert.equal(editor.layerItems()[1].paths[0].nodes[0].p.x,100)
  assert.deepEqual(draw()(290,140),[0,0,0,255])
  pointer("pointerup",290,140)
  assert.deepEqual(draw()(290,140),[0,0,0,255])
})

test("rotating a clipped frame previews the children without moving them twice",t=>{
  const {editor,key,pointer,read}=rasterScene(t)
  const doc=newDocument()
  const card={id:"card",type:"frame",center:new Point(300,250),width:300,height:200,
    color:"#ffffff",clip:true,name:"Card",rotation:0}
  const child=vector({fill:true,paths:[box(new Point(200,190),new Point(240,230),false,false,false)]})
  child.parentId=card.id
  doc.objects=[card,child]
  editor.openFile(serializeDocument(doc))
  editor.selectLayers([card.id])
  const original=read()
  const draw=previewPixels(t,editor)
  const grip=frame(box(new Point(150,150),new Point(450,350),false,false,false).nodes,1).rotations[0].position
  const destination=grip.rotate(Math.PI/2,card.center)
  pointer("pointerdown",grip.x,grip.y)
  pointer("pointermove",destination.x,destination.y,{shiftKey:true})
  assert.equal(editor.layerItems()[0].rotation,0)
  assert.deepEqual(draw()(340,170),[42,38,51,255])
  pointer("pointerup",destination.x,destination.y,{shiftKey:true})
  assert.ok(Math.abs(editor.layerItems()[0].rotation-Math.PI/2)<1e-6)
  assert.deepEqual(draw()(340,170),[42,38,51,255])
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
})

test("bulk release emits an exact checkpoint and only sends changed polygons from its own base",t=>{
  const {editor,key,pointer,read,drag}=rasterScene(t)
  const doc=newDocument()
  for(let i=0;i<600;i++){
    const x=100+i%30*12,y=100+Math.floor(i/30)*12
    doc.objects.push(vector({fill:true,paths:[box(new Point(x,y),new Point(x+9,y+9),false,false,false)]}))
  }
  editor.openFile(serializeDocument(doc))
  const states=[]
  editor.watchDocument(s=>states.push(s))
  const [base]=states
  editor.selectLayers(doc.objects.slice(0,300).map(s=>s.id))
  pointer("pointerdown",185,165)
  pointer("pointermove",208,178,{ctrlKey:true})
  assert.equal(states.length,1)
  pointer("pointerup",208,178,{ctrlKey:true})
  const first=states.at(-1)
  assert.equal(states.length,2)
  assert.equal(first.vertices.from,base.version)
  assert.deepEqual(JSON.parse(first.content),read())
  assert.equal(first.vertices.indices.length,300)
  const delta=drawingDelta(base,first)
  assert.equal(delta.objects.put.length,300)
  assert.deepEqual(JSON.parse(applyDelta(base,delta,doc.name).content),read())
  key("KeyA",{metaKey:true})
  drag(185,165,216,189)
  const next=states.at(-1)
  assert.equal(next.vertices.from,first.version)
  assert.deepEqual(JSON.parse(next.content),read())
  assert.deepEqual(drawingDelta(base,next),drawingDelta(base,{content:next.content,assets:next.assets}))
  assert.deepEqual(drawingDelta(first,next),drawingDelta(first,{content:next.content,assets:next.assets}))
  key("KeyZ",{metaKey:true})
  assert.equal(states.at(-1).content,first.content)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.equal(states.at(-1).content,next.content)
  key("KeyZ",{metaKey:true})
  key("KeyZ",{metaKey:true})
  assert.equal(states.at(-1).content,base.content)
})

test("whole scene release keeps relative tangents, effects, frame descendants and peer patches exact",t=>{
  const {editor,key,pointer,read}=rasterScene(t)
  const doc=newDocument()
  const card={id:"card",type:"frame",center:new Point(175,175),width:150,height:150,
    color:"#ffffff",clip:true,name:"Card",rotation:0}
  const child=vector({fill:true,paths:[box(new Point(120,130),new Point(200,210),false,false,false)],
    appearance:decodeAppearance([{kind:"fill",visible:true,id:"base",blendMode:"normal",color:"#0000ff"},shadow])})
  child.parentId=card.id
  child.paths[0].nodes[0].right=new Point(12,1)
  doc.objects=[card,child]
  for(let i=0;i<180;i++){
    const x=300+i%15*12,y=100+Math.floor(i/15)*12
    doc.objects.push(vector({fill:true,paths:[box(new Point(x,y),new Point(x+9,y+9),false,false,false)]}))
  }
  editor.openFile(serializeDocument(doc))
  const states=[]
  editor.watchDocument(s=>states.push(s))
  key("KeyA",{metaKey:true})
  const draw=previewPixels(t,editor)
  pointer("pointerdown",270,175)
  pointer("pointermove",300,195)
  draw()
  pointer("pointerup",300,195)
  const [base,next]=states
  assert.equal(next.vertices.from,base.version)
  assert.deepEqual(JSON.parse(next.content),read())
  assert.deepEqual(drawingDelta(base,next),drawingDelta(base,{content:next.content,assets:next.assets}))
  assert.deepEqual(read().objects[1].paths[0].nodes[0].right,{x:12,y:1})
  assert.equal(read().objects[1].appearance.at(-1).x,20)
  assert.deepEqual(draw()(240,190),[255,0,0,255])
  assert.deepEqual(draw()(240,190),[255,0,0,255])
  key("KeyZ",{metaKey:true})
  assert.equal(states.at(-1).content,base.content)
  key("ArrowRight",{shiftKey:true})
  const shifted=states.at(-1)
  assert.deepEqual(JSON.parse(shifted.content),read())
  assert.equal(read().objects[0].center.x,185)
  assert.equal(read().objects[1].paths[0].nodes[0].p.x,130)
  key("KeyZ",{metaKey:true})
  assert.ok(states.at(-1).vertices)
  assert.equal(states.at(-1).content,base.content)
  assert.deepEqual(JSON.parse(base.content),read())
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.ok(states.at(-1).vertices)
  assert.deepEqual(JSON.parse(shifted.content),read())
})

test("effect tiles follow object edits, share identical pixels and release only the last owner",t=>{
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas()
  const stats=new RenderStats()
  stats.begin()
  const cache=rasterCache(skia,undefined,stats)
  t.after(()=>{cache.clear();surface.dispose()})
  const fill={kind:"fill",visible:true,id:"fill",blendMode:"normal",color:"#183fd0"}
  const shape=x=>vector({fill:true,paths:[box(new Point(x,50),new Point(x+40,90),false,false,false)],
    appearance:decodeAppearance([fill,shadow])})
  const a=shape(100),b=shape(300)
  let builds=0
  const images=[]
  const target={
    getTotalMatrix:()=>ctx.getTotalMatrix(),makeSurface:info=>ctx.makeSurface(info),
    save:()=>ctx.save(),restore:()=>ctx.restore(),translate:(x,y)=>ctx.translate(x,y),scale:(x,y)=>ctx.scale(x,y),
    drawImageOptions:image=>images.push(image)
  }
  const draw=item=>cache.draw(target,item,item.appearance,new Map(),()=>builds++)
  assert.ok(draw(a) && draw(b))
  assert.equal(builds,1)
  assert.equal(images[0],images[1])
  cache.report()
  const counters=stats.frame.cache
  assert.ok(counters.bytes>0)
  assert.deepEqual(counters,{entries:1,hits:1,misses:1,builds:1,evictions:0,bytes:counters.bytes})
  for(const n of a.paths[0].nodes) n.p=n.p.add(new Point(17,-4))
  draw(a)
  assert.equal(builds,1)
  a.paths[0].nodes[2].p.x+=6
  draw(a)
  draw(b)
  assert.equal(builds,2)
  assert.equal(images.at(-1),images[0])
  assert.equal(images[0].isDeleted(),false)
  const changed=images.at(-2)
  a.appearance=decodeAppearance([fill,{...shadow,blur:4}])
  draw(a)
  assert.equal(builds,3)
  assert.equal(changed.isDeleted(),true)
  cache.retain([a])
  assert.equal(images[0].isDeleted(),true)
  const original=images.at(-1)
  ctx.scale(2,2)
  draw(a)
  assert.equal(builds,4)
  assert.equal(original.isDeleted(),true)
  cache.clear()
  cache.report()
  assert.equal(counters.evictions,4)
  assert.equal(counters.bytes,0)
  assert.equal(images.at(-1).isDeleted(),true)
})

test("raster tiles invalidate on texture replacement and bypass unsupported blends and allocation failures",t=>{
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas(),cache=rasterCache(skia)
  t.after(()=>{cache.clear();surface.dispose()})
  const texture={kind:"image",fit:"stretch",asset:"photo",transform:{a:1,b:0,c:0,d:1,tx:0,ty:0}}
  const fill={id:"base",kind:"fill",visible:true,blendMode:"normal",texture}
  const item=vector({fill:true,paths:[rectangle()],appearance:decodeAppearance([fill])})
  let builds=0
  const assets=new Map([["photo",{id:"photo",data:"first"}]])
  const draw=(dest=ctx)=>cache.draw(dest,item,item.appearance,assets,()=>builds++)
  assert.ok(draw() && draw())
  assert.equal(builds,1)
  assets.set("photo",{id:"photo",data:"replacement"})
  assert.ok(draw())
  assert.equal(builds,2)
  item.appearance=decodeAppearance([{...fill,blendMode:"multiply"}])
  assert.equal(draw(),false)
  item.appearance=decodeAppearance([fill])
  assert.equal(draw({getTotalMatrix:()=>ctx.getTotalMatrix(),makeSurface:()=>null}),false)
  assert.equal(rasterCache(skia,8).draw(ctx,item,item.appearance,assets,()=>builds++),false)
  assert.equal(builds,2)
})

test("identical paragraphs share layout until the last label changes or leaves",t=>{
  const {fonts}=textScene(t)
  const engine=textLayout(skia,fonts)
  const a={...textBlock(new Point()),text:"Magenta"}
  const b={...a,id:"other",center:new Point(40,40)}
  const first=engine.layout(a).paragraph
  assert.equal(engine.layout(b).paragraph,first)
  a.text="Edited"
  const second=engine.layout(a).paragraph
  assert.notEqual(first,second)
  assert.equal(first.isDeleted(),false)
  engine.retain(new Set([a.id]))
  assert.equal(first.isDeleted(),true)
  assert.equal(second.isDeleted(),false)
  engine.retain(new Set())
  assert.equal(second.isDeleted(),true)
})

test("the raster budget evicts the least recently painted layer and frees its CanvasKit image",t=>{
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas(),images=[]
  const target={
    getTotalMatrix:()=>ctx.getTotalMatrix(),makeSurface:info=>ctx.makeSurface(info),
    save(){},restore(){},translate(){},scale(){},drawImageOptions:image=>images.push(image)
  }
  // 128 x 88 RGBA tiles, two fit in this budget.
  const cache=rasterCache(skia,100000)
  t.after(()=>{cache.clear();surface.dispose()})
  const make=color=>vector({fill:true,paths:[box(new Point(20,20),new Point(60,60),false,false,false)],
    appearance:decodeAppearance([{kind:"fill",visible:true,id:"base",blendMode:"normal",color},shadow])})
  const a=make("#ff0000"),b=make("#00ff00"),c=make("#0000ff")
  const version={}
  let builds=0
  for(const item of [a,b,a,c]) assert.ok(cache.draw(target,item,item.appearance,new Map(),()=>builds++,version))
  assert.equal(builds,3)
  assert.equal(images[0],images[2])
  assert.equal(images[0].isDeleted(),false)
  assert.equal(images[1].isDeleted(),true)
  cache.retain([])
  assert.ok(images.every(image=>image.isDeleted()))
})

test("alpha.6 version 35 retains animated width position and both sides across saves",t=>{
  const {editor,read}=rasterScene(t)
  const source=readFileSync("test/fixtures/files/alpha6-width.magenta","utf8")
  editor.openFile(source)
  const saved=read()
  assert.deepEqual(saved,JSON.parse(source))
  assert.equal(saved.version,35)
  assert.deepEqual(saved.objects.at(-1).tracks.map(track=>track.path[2]),["left","at","right"])
  editor.openFile(JSON.stringify(saved))
  assert.deepEqual(read(),saved)
})

test("alpha.5 reverse spine document round trips at version 34 without width points",t=>{
  const {editor,read}=rasterScene(t)
  const source=readFileSync("test/fixtures/files/alpha5-blend.magenta","utf8")
  editor.openFile(source)
  assert.deepEqual(read(),JSON.parse(source))
})

test("Alt-drag from the wide part duplicates a profiled stroke with its animation",t=>{
  const {editor,key,read,drag}=rasterScene(t)
  key("KeyN")
  drag(100,350,500,350)
  key("KeyW")
  drag(300,350,300,310)
  key("KeyV")
  const line=read().objects.at(-1)
  const point=line.paths[0].widths[0]
  editor.animation.replace(line.id,[{path:["widthPoint",point.id,"left"],keys:[{time:0,value:40},{time:2,value:60}]}])
  const original=read()
  drag(300,320,300,220,{altKey:true})
  const after=read()
  assert.equal(after.objects.length,original.objects.length+1)
  assert.deepEqual(after.objects.find(item=>item.id===line.id),original.objects.at(-1))
  const copy=parseDocument(JSON.stringify(after)).objects.at(-1)
  assert.notEqual(copy.id,line.id)
  assert.equal(copy.paths[0].nodes[0].p.y,250)
  assert.equal(sampleObject(copy,2).item.paths[0].widths[0].left,60)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),original)
})

test("render statistics separate input, draw and flush without leaking previous samples",()=>{
  let t=1
  const stats=new RenderStats(()=>t)
  stats.input("wheel")
  stats.svg(0,1,1.5,2,2.5,3,{slices:2,maxMs:.2})
  t=4
  stats.begin()
  t=7
  stats.record("filtered",4)
  t=12
  const first=stats.finish(10,1,2,true)
  assert.deepEqual(first.filtered,{count:1,ms:3})
  assert.equal(first.inputMs,11)
  assert.deepEqual(first.svg,{prepareMs:1,placementMs:.5,validationMs:.5,serializeMs:.5,historyMs:.5,waitMs:1,slices:2,maxSliceMs:.2})
  assert.equal(first.frameMs,8)
  assert.equal(first.flushMs,2)
  assert.equal(first.intervalMs,undefined)
  assert.equal(stats.frame,undefined)
  t=15
  stats.begin()
  t=22
  const second=stats.finish(21,1,2,true)
  assert.equal(second.inputMs,undefined)
  assert.equal(second.svg,undefined)
  assert.equal(second.intervalMs,10)
  assert.equal(second.filtered.count,0)
  assert.equal(first.filtered.count,1)
})

test("viewport grids share world tiles across pans, including negative coordinates",()=>{
  const tiles=viewportTiles(new Rectangle(-256,-256,512,512),1)
  assert.equal(tiles.length,16)
  assert.deepEqual(tiles.filter(t=>t.visible).map(t=>[t.x,t.y]),[[-1,-1],[0,-1],[-1,0],[0,0]])
  const shifted=viewportTiles(new Rectangle(-255,-256,512,512),1,256,0)
  assert.equal(shifted.length,6)
  assert.ok(shifted.every(t=>tiles.some(old=>old.x===t.x && old.y===t.y)))
  assert.deepEqual(shifted[0].bounds,tiles.find(t=>t.visible).bounds)
  assert.equal(viewportTiles(new Rectangle(0,0,256,256),2,256,0).length,4)
  assert.equal(viewportTiles(new Rectangle(0,0,1e9,1e9),1),undefined)
  assert.throws(()=>viewportTiles(new Rectangle(0,0,1,1),0),RangeError)
})

test("camera preview reuses overscan and drops native snapshots on recapture and clear",t=>{
  const surface=skia.MakeSurface(800,600)
  const camera=new Camera()
  const cache=navigationPreview(skia)
  const images=[]
  const ctx=surface.getCanvas()
  const dest={makeSurface:info=>ctx.makeSurface(info),save(){},restore(){},translate(){},scale(){},clipRect(){},
    drawImageOptions:image=>images.push(image)}
  t.after(()=>{cache.clear();surface.dispose()})
  let draws=0
  const draw=moving=>cache.draw(dest,camera,1,800,600,moving,()=>draws++)
  assert.equal(draw(false),"detail")
  camera.panBy(new Point(80,0))
  assert.equal(draw(true),"navigation")
  assert.equal(images[0],images[1])
  camera.panBy(new Point(80,0))
  assert.equal(draw(true),"navigation")
  assert.ok(cache.builds>0)
  const panDraws=draws
  assert.equal(draw(false),"detail")
  assert.equal(draws,panDraws)
  camera.zoomAt(new Point(400,300),1.25)
  assert.equal(draw(true),"navigation")
  assert.equal(draw(false),"refining")
  assert.ok(cache.builds>0 && cache.builds<=4)
  const partial=images.at(-1)
  camera.panBy(new Point(10,0))
  assert.equal(draw(true),"navigation")
  assert.ok(partial.isDeleted())
  assert.equal(cache.refining,false)
  for(let i=0;i<30 && draw(false)==="refining";i++) assert.ok(cache.builds<=4)
  assert.equal(cache.refining,false)
  assert.ok(images[0].isDeleted())
  cache.clear()
  assert.ok(images.every(image=>image.isDeleted()))
  assert.equal(cache.bytes,0)
  assert.equal(cache.draw({makeSurface:()=>null},camera,1,800,600,true,()=>assert.fail()),undefined)
})

test("camera preview keeps live picking and invalidates after an edit and undo",t=>{
  const {editor,camera,key,drag,read}=rasterScene(t)
  const doc=read()
  const first=doc.objects[0]
  first.fill=true
  first.appearance=[{id:"f",kind:"fill",visible:true,blendMode:"normal",color:"#123456"}]
  for(let i=1;i<200;i++) {
    const item=structuredClone(first)
    item.id="copy"+i
    for(const n of item.paths[0].nodes) n.p.x+=1500
    doc.objects.push(item)
  }
  editor.openFile(JSON.stringify(doc))
  const surface=skia.MakeSurface(800,600)
  t.after(()=>{editor.clearRasterCache();surface.dispose()})
  const ctx=surface.getCanvas()
  function draw(moving) {
    ctx.clear(skia.TRANSPARENT)
    editor.draw(ctx,1,undefined,moving)
    surface.flush()
  }
  const alpha=(x,y)=>ctx.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  draw(false)
  camera.panBy(new Point(90,0))
  draw(true)
  assert.equal(editor.navigationPending(),true)
  assert.equal(alpha(130,160),0)
  assert.equal(alpha(300,160),255)
  drag(340,160,440,160)
  assert.equal(editor.navigationPending(),false)
  assert.equal(read().objects[0].paths[0].nodes[2].p.x,350)
  draw(true)
  assert.equal(alpha(220,160),255)
  assert.equal(alpha(400,160),255)
  key("KeyZ",{metaKey:true})
  draw(true)
  assert.equal(alpha(220,160),255)
  assert.equal(alpha(400,160),0)
  camera.zoomAt(new Point(310,150),1.25)
  draw(true)
  assert.equal(editor.navigationPending(),true)
  for(let i=0;i<20 && editor.navigationPending();i++) draw(false)
  assert.equal(editor.navigationPending(),false)
  const pixels=()=>ctx.readPixels(0,0,{width:800,height:600,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})
  const settled=pixels()
  draw(undefined)
  assert.ok(Buffer.from(settled).equals(Buffer.from(pixels())))
})

test("viewport tiles keep translucent shadows and blur continuous across intersecting seams",t=>{
  const cache=navigationPreview(skia)
  const camera=new Camera()
  const root=skia.MakeSurface(1,1)
  const surface=root.getCanvas().makeSurface({width:560,height:560,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB})
  root.dispose()
  const ctx=surface.getCanvas()
  const paint=new skia.Paint()
  const blur=skia.ImageFilter.MakeBlur(8,8,skia.TileMode.Decal,null)
  const shade=skia.ImageFilter.MakeDropShadow(36,28,5,5,skia.Color(10,20,60,.75),null)
  t.after(()=>{cache.clear();paint.delete();blur.delete();shade.delete();surface.dispose()})
  function artwork(target) {
    paint.setColor(skia.Color(80,40,25,.5))
    target.drawRect(skia.XYWHRect(-10,-10,580,580),paint)
    paint.setImageFilter(shade)
    target.drawRect(skia.XYWHRect(80,80,110,110),paint)
    paint.setImageFilter(blur)
    target.drawRect(skia.XYWHRect(200,190,115,100),paint)
    paint.setImageFilter(null)
  }
  function draw(direct=false) {
    ctx.clear(skia.TRANSPARENT)
    ctx.save()
    ctx.translate(camera.pan.x,camera.pan.y)
    ctx.scale(camera.zoom,camera.zoom)
    if (direct) artwork(ctx)
    else cache.draw(ctx,camera,1,560,560,false,artwork)
    ctx.restore()
    surface.flush()
    return ctx.readPixels(0,0,{width:560,height:560,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB})
  }
  draw()
  camera.zoomAt(new Point(0,0),1.25)
  let pixels=draw()
  for(let i=0;i<12 && cache.refining;i++) {
    // The old and replacement layers must never stack or leave gaps.
    for(let x=0;x<560;x++) assert.ok(Math.abs(pixels[(420*560+x)*4+3]-128)<=1)
    pixels=draw()
  }
  assert.equal(cache.refining,false)
  assert.equal(cache.count,9)
  const expected=draw(true)
  let worst=0
  for(let i=0;i<pixels.length;i++) worst=Math.max(worst,Math.abs(pixels[i]-expected[i]))
  assert.ok(worst<=1,"maximum channel error "+worst)
})

test("viewport tile queries include filters from a neighboring cell",()=>{
  const shape=vector({fill:true,paths:[box(new Point(220,20),new Point(240,60),false,false,false)],
    appearance:decodeAppearance([{kind:"fill",visible:true,id:"base",blendMode:"normal",color:"#123456"},
      {...shadow,x:40,blur:6}])})
  const index=sceneIndex([shape])
  assert.ok(index.tile(new Rectangle(256,0,256,256)).has(shape))
  assert.ok(!index.tile(new Rectangle(512,0,256,256)).has(shape))
})

test("viewport tiles keep the return path cached, bound memory and cancel on document changes",t=>{
  const cache=navigationPreview(skia)
  const camera=new Camera()
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas()
  t.after(()=>{cache.clear();surface.dispose()})
  function draw(moving) {
    ctx.clear(skia.TRANSPARENT)
    ctx.save()
    ctx.translate(camera.pan.x,camera.pan.y)
    ctx.scale(camera.zoom,camera.zoom)
    const result=cache.draw(ctx,camera,1,800,600,moving,target=>target.clear(skia.Color(80,40,25,.5)))
    ctx.restore()
    return result
  }
  draw(false)
  for(const x of [800,1600,800,0]) {
    camera.set(1,new Point(x,0))
    assert.equal(draw(true),"navigation")
    if (x===0) assert.equal(cache.builds,0)
    const pixels=ctx.readPixels(0,200,{width:800,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB})
    for(let i=3;i<pixels.length;i+=4) assert.ok(Math.abs(pixels[i]-128)<=1)
  }
  camera.set(1,new Point(800,0))
  draw(true)
  assert.equal(cache.builds,0)
  for(let i=2;i<=14;i++) {
    camera.set(1,new Point(800*i,0))
    draw(true)
    assert.ok(cache.count<=Math.floor(8_000_000/(260*260)))
  }
  camera.zoomAt(new Point(120,80),1.2)
  assert.equal(draw(false),"refining")
  cache.clear()
  assert.equal(cache.count,0)
  assert.equal(cache.refining,false)
  assert.equal(draw(true),"detail")
})

test("viewport tiles align to physical pixels at 2x after a fractional pan",t=>{
  const cache=navigationPreview(skia)
  const camera=new Camera()
  const surface=skia.MakeSurface(960,720)
  const ctx=surface.getCanvas()
  const paint=new skia.Paint()
  paint.setColor(skia.Color(40,100,170))
  paint.setAntiAlias(true)
  t.after(()=>{cache.clear();paint.delete();surface.dispose()})
  function artwork(target) {
    for(let i=-1;i<=5;i++) target.drawRect(skia.XYWHRect(i*84+.25,20.5,65,283.25),paint)
  }
  function draw(direct=false) {
    ctx.clear(skia.TRANSPARENT)
    ctx.save()
    ctx.scale(2,2)
    ctx.translate(camera.pan.x,camera.pan.y)
    ctx.scale(camera.zoom,camera.zoom)
    if (direct) artwork(ctx)
    else cache.draw(ctx,camera,2,480,360,false,artwork)
    ctx.restore()
    surface.flush()
  }
  const pixels=()=>ctx.readPixels(0,0,{width:960,height:720,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB})
  draw()
  camera.set(1.25,new Point(23.125,-17.375))
  draw()
  for(let i=0;i<30 && cache.refining;i++) draw()
  assert.equal(cache.refining,false)
  const tiled=pixels()
  draw(true)
  const direct=pixels()
  let max=0
  for(let i=0;i<tiled.length;i++) max=Math.max(max,Math.abs(tiled[i]-direct[i]))
  assert.ok(max<=1,"maximum channel error "+max)
})

test("local tile updates cover move, resize and history with a live pointer preview",t=>{
  const stats=new RenderStats()
  const {editor,key,pointer,read}=rasterScene(t,stats)
  const doc=read()
  const first=doc.objects[0]
  first.fill=true
  for(let i=1;i<200;i++) {
    const item=structuredClone(first)
    item.id="local"+i
    for(const n of item.paths[0].nodes) n.p.x+=1500
    doc.objects.push(item)
  }
  editor.openFile(JSON.stringify(doc))
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas()
  t.after(()=>{editor.clearRasterCache();surface.dispose()})
  function draw() {
    stats.begin()
    ctx.clear(skia.TRANSPARENT)
    editor.draw(ctx,1,undefined,false)
    surface.flush()
    return stats.finish(0,1,1,false).tiles.built
  }
  function drag(x,u) {
    pointer("pointerdown",x,175)
    pointer("pointermove",u,175)
    draw()
    pointer("pointerup",u,175)
  }
  const alpha=x=>ctx.readPixels(x,160,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB})[3]
  draw()
  pointer("pointerdown",60,60)
  pointer("pointerup",280,280)
  draw()
  drag(175,475)
  assert.equal(draw(),3)
  assert.equal(alpha(150),0)
  assert.equal(alpha(460),255)
  assert.equal(draw(),0)
  key("KeyZ",{metaKey:true})
  assert.equal(draw(),3)
  assert.equal(alpha(150),255)
  assert.equal(alpha(460),0)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.equal(draw(),3)
  assert.equal(alpha(150),0)
  assert.equal(alpha(460),255)
  drag(550,680)
  assert.equal(draw(),2)
  assert.equal(alpha(630),255)
  key("KeyZ",{metaKey:true})
  assert.equal(draw(),2)
  assert.equal(alpha(630),0)
  pointer("pointerdown",556,94)
  pointer("pointermove",590,175)
  draw()
  pointer("pointerup",590,175)
  assert.equal(draw(),4)
  assert.equal(alpha(560),255)
  key("KeyZ",{metaKey:true})
  assert.equal(draw(),4)
  assert.equal(alpha(560),0)
  const incoming=read()
  for (const n of incoming.objects[0].paths[0].nodes) n.p.x-=300
  editor.applyShared(drawing(incoming))
  assert.equal(draw(),3)
  assert.equal(alpha(150),255)
  assert.equal(alpha(460),0)
})

test("dirty seed cells stay transparent after eviction and edits during refinement",t=>{
  const cache=navigationPreview(skia)
  const camera=new Camera()
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas()
  const paint=new skia.Paint()
  paint.setColor(skia.Color(120,50,20,.5))
  t.after(()=>{cache.clear();paint.delete();surface.dispose()})
  let x=40
  const area=()=>new Rectangle(x,40,60,60)
  function move(to) {
    const old=area()
    x=to
    cache.invalidate([old,area()])
  }
  function draw() {
    ctx.clear(skia.TRANSPARENT)
    ctx.save()
    ctx.translate(camera.pan.x,camera.pan.y)
    ctx.scale(camera.zoom,camera.zoom)
    cache.draw(ctx,camera,1,800,600,false,target=>target.drawRect(skia.XYWHRect(x,40,60,60),paint))
    ctx.restore()
    surface.flush()
  }
  const alpha=x=>ctx.readPixels(x,70,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB})[3]
  draw()
  move(650)
  draw()
  assert.equal(cache.builds,2)
  assert.equal(alpha(60),0)
  assert.ok(Math.abs(alpha(670)-128)<=1)
  for(let i=1;i<=16;i++) {
    camera.set(1,new Point(-800*i,0))
    draw()
  }
  camera.set(1,new Point(0,0))
  draw()
  assert.equal(cache.builds,2)
  assert.equal(alpha(60),0)
  assert.ok(Math.abs(alpha(670)-128)<=1)
  camera.zoomAt(new Point(0,0),1.1)
  draw()
  assert.ok(cache.refining)
  move(380)
  do {
    draw()
    assert.equal(alpha(740),0)
    assert.ok(Math.abs(alpha(440)-128)<=1)
  } while(cache.refining)
  move(40)
  draw()
  assert.equal(cache.builds,2)
  assert.equal(alpha(440),0)
  assert.ok(Math.abs(alpha(60)-128)<=1)
})

test("mixed Resize checkpoints match export and survive Undo during deferred text layout",async t=>{
  const {editor,key,pointer}=textScene(t)
  const doc=newDocument()
  const appearance=decodeAppearance([{kind:"fill",visible:true,id:"ink",color:"#123456",blendMode:"normal"}])
  for(let i=0;i<1000;i++){
    const x=40+i%40*17,y=40+Math.floor(i/40)*20
    doc.objects.push(i%5===4 ? {...textBlock(new Point(x+5,y+5)),width:10,height:10,text:String(i),size:7} :
      vector({fill:true,appearance,paths:[box(new Point(x,y),new Point(x+10,y+10),false,false,false)]}))
  }
  editor.openFile(serializeDocument(doc))
  const states=[]
  editor.watchDocument(s=>states.push(s))
  const surface=skia.MakeSurface(800,600)
  t.after(()=>{editor.clearRasterCache(); surface.dispose()})
  const draw=()=>editor.draw(surface.getCanvas(),1,undefined,false)
  key("KeyA",{metaKey:true})
  draw()
  pointer("pointerdown",40,40)
  pointer("pointermove",65,60,{ctrlKey:true})
  draw()
  pointer("pointerup",70,60,{ctrlKey:true})
  draw()
  const after=states.at(-1).content
  assert.equal(after,editor.exportFile().content)
  assert.equal(JSON.parse(after).objects[0].paths[0].nodes[0].p.x,70)
  assert.ok(JSON.parse(after).objects[4].size<7)
  key("KeyZ",{metaKey:true})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(editor.exportFile().content,states[0].content)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.equal(editor.exportFile().content,after)
})

test("progressive release commits the last matrix, keeps siblings and cancels on Undo or new input",async t=>{
  const stats=new RenderStats()
  const {editor,key,pointer,read}=rasterScene(t,stats)
  const doc=newDocument()
  const rect=(x,y)=>vector({fill:true,paths:[box(new Point(x,y),new Point(x+18,y+18),false,false,false)]})
  for (let i=0;i<320;i++) doc.objects.push(rect(40+i%20*35,40+Math.floor(i/20)*32))
  doc.objects.push(rect(110,75))
  editor.openFile(serializeDocument(doc))
  editor.selectLayers(doc.objects.slice(0,-1).map(item=>item.id))
  const root=skia.MakeSurface(1,1)
  const surface=root.getCanvas().makeSurface({width:800,height:600,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB})
  root.dispose()
  const ctx=surface.getCanvas()
  t.after(()=>{editor.clearRasterCache(); surface.dispose()})
  function draw(navigating=false) {
    stats.begin()
    ctx.clear(skia.TRANSPARENT)
    editor.draw(ctx,1,undefined,navigating)
    surface.flush()
    return stats.finish(0,1,1,false)
  }
  const pixels=()=>ctx.readPixels(0,0,{width:800,height:600,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB})
  function checkFrame() {
    const data=pixels()
    const alpha=(x,y)=>data[(y*800+x)*4+3]
    assert.equal(alpha(50,50),0)
    assert.equal(alpha(75,70),255)
    assert.equal(alpha(116,84),255)
  }
  draw()
  const initial=read()
  function resize() {
    pointer("pointerdown",40,40)
    pointer("pointermove",55,50,{ctrlKey:true})
    draw()
    pointer("pointerup",66,61,{ctrlKey:true})
    assert.equal(read().objects[0].paths[0].nodes[0].p.x,66)
    const first=draw()
    assert.equal(first.kind,"refining")
    assert.equal(first.tiles.built,0)
    checkFrame()
  }
  resize()
  const svg=()=>editorFormats(skia).write(editor.exportFile(),"svg").blob.text()
  const pendingExport=await svg()
  assert.ok(editor.navigationPending())
  let passes=0
  while(editor.navigationPending()) {
    const frame=draw()
    assert.ok(frame.tiles.built>0 && frame.tiles.built<=4)
    checkFrame()
    assert.ok(++passes<=12)
  }
  assert.ok(passes>=2)
  assert.equal(await svg(),pendingExport)
  editor.selectLayers([])
  draw()
  const settled=pixels()
  ctx.clear(skia.TRANSPARENT);editor.draw(ctx,1);surface.flush()
  assert.ok(Buffer.from(settled).equals(Buffer.from(pixels())))
  key("KeyZ",{metaKey:true})
  draw()
  assert.deepEqual(read(),initial)
  resize()
  assert.equal(draw().kind,"refining")
  key("KeyZ",{metaKey:true})
  assert.equal(editor.navigationPending(),false)
  draw()
  assert.deepEqual(read(),initial)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.equal(await svg(),pendingExport)
  key("KeyZ",{metaKey:true})
  draw()
  resize()
  pointer("pointerdown",200,200)
  assert.equal(editor.navigationPending(),false)
  pointer("pointercancel",200,200)
  assert.equal(read().objects[0].paths[0].nodes[0].p.x,66)
  key("KeyZ",{metaKey:true})
  draw()
  resize()
  const incoming=read()
  for (const n of incoming.objects.at(-1).paths[0].nodes) n.p.x+=50
  editor.applyShared(drawing(incoming))
  assert.deepEqual(read(),incoming)
  for(let i=0;i<16 && editor.navigationPending();i++) draw()
  assert.equal(editor.navigationPending(),false)
  editor.selectLayers([])
  draw()
  const updated=pixels()
  ctx.clear(skia.TRANSPARENT);editor.draw(ctx,1);surface.flush()
  assert.ok(Buffer.from(updated).equals(Buffer.from(pixels())))
})

test("keyboard bursts reuse artwork and preserve each checkpoint through Undo and Redo",async t=>{
  const stats=new RenderStats()
  const {editor,key,read}=rasterScene(t,stats)
  const doc=newDocument()
  for(let i=0;i<400;i++) {
    const x=30+i%20*30,y=30+Math.floor(i/20)*24
    doc.objects.push(vector({fill:true,paths:[box(new Point(x,y),new Point(x+12,y+12),false,false,false)]}))
  }
  editor.openFile(serializeDocument(doc))
  editor.selectLayers(doc.objects.slice(0,320).map(s=>s.id))
  const states=[]
  editor.watchDocument(s=>states.push(s))
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas()
  t.after(()=>{editor.clearRasterCache();surface.dispose()})
  function draw() {
    stats.begin()
    ctx.clear(skia.TRANSPARENT)
    editor.draw(ctx,1,undefined,false)
    surface.flush()
    return stats.finish(0,1,1,false)
  }
  const alpha=(x,y)=>ctx.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB})[3]
  draw()
  function step(code,mods,x) {
    const previous=states.at(-1),count=states.length
    key(code,mods)
    assert.equal(states.length,count+1)
    const next=states.at(-1)
    assert.equal(next.vertices.from,previous.version)
    assert.equal(next.vertices.indices.length,320)
    assert.equal(JSON.parse(next.content).objects[0].paths[0].nodes[0].p.x,x)
    const frame=draw()
    assert.equal(frame.kind,"refining")
    assert.equal(frame.tiles.built,0)
    assert.equal(alpha(x+6,36),255)
    assert.equal(alpha(x+18,36),0)
    assert.equal(alpha(36,492),255)
    return frame.vector.count
  }
  assert.ok(step("ArrowRight",{},31)>=320)
  assert.ok(step("ArrowRight",{repeat:true,shiftKey:true},41)<320)
  assert.ok(step("ArrowRight",{metaKey:true,shiftKey:true},141)<320)
  for(const x of [41,31,30]) assert.ok(step("KeyZ",{metaKey:true},x)<320)
  assert.equal(states.at(-1).content,states[0].content)
  for(const x of [31,41,141]) assert.ok(step("KeyZ",{metaKey:true,shiftKey:true},x)<320)
  assert.deepEqual(read(),JSON.parse(states.at(-1).content))
  await new Promise(resolve=>setTimeout(resolve,150))
  for(let i=0;i<16 && editor.navigationPending();i++) assert.ok(draw().tiles.built<=4)
  assert.equal(editor.navigationPending(),false)
  assert.equal(alpha(147,36),255)
  key("KeyZ",{metaKey:true})
  key("ArrowLeft")
  const branched=states.at(-1)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.equal(states.at(-1),branched)
  assert.equal(read().objects[0].paths[0].nodes[0].p.x,40)
})

test("dense controls thin only the overlay and preserve nearest handles, ties and hover",()=>{
  const anchors=Array.from({length:500},(_,i)=>({p:new Point(1+i/100,2),right:new Point(.001,0)}))
  const path={nodes:anchors,closed:false}
  const picked=handle(anchors[322],"right")
  const group=[{paths:[path]}]
  assert.equal(shapeMarkerAt(group,picked.p,20),picked)
  const controls=knots(path)
  for(const x of [0,1.005,1.66,3.55,5.222,6.111,30]) {
    const p=new Point(x,2)
    assert.equal(shapeMarkerAt(group,p,20),markerAt(controls,p,20))
  }
  anchors[0].right=new Point(1,0)
  assert.equal(shapeMarkerAt(group,new Point(2,2),20),anchors[100])
  const paint={setColor(){},setStyle(){}}
  let slots
  const ctx={drawAtlas(image,sprites){ slots=Array.from(sprites).filter((_,i)=>i%4===0).map(x=>x/28) }}
  const draw=(z,selection,hovered)=>drawMarkers(skia,ctx,paint,anchors,selection,hovered,
    around(new Point(),100),z,skia.RED,skia.BLACK)
  draw(.2,new Set())
  assert.deepEqual(slots,[2])
  draw(.2,new Set([picked]))
  assert.deepEqual(slots,[3])
  draw(.2,new Set(controls),picked)
  assert.deepEqual(slots,[5,9])
  draw(1,new Set(controls))
  assert.equal(slots.length,1000)
})

test("dense numeric Skia commands preserve rounded corners, open and closing cubics and edits",()=>{
  const path={nodes:Array.from({length:300},(_,i)=>({p:new Point(i,i%3)})),closed:true}
  path.nodes[0].left=new Point(-20,10)
  path.nodes.at(-1).right=new Point(0,40)
  path.nodes[11].right=new Point(2,4)
  const corner=rectangle()
  corner.nodes[1].radius=10
  const shape=vector({fill:true,paths:[path,corner]})
  const cache=pathCache(skia)
  function check() {
    const expected=skia.Path.MakeFromSVGString(pathData(shape))
    const result=cache.get(shape)
    const a=expected.toCmds(),b=result.toCmds()
    expected.delete()
    assert.equal(a.length,b.length)
    assert.ok(a.every((x,i)=>Math.abs(x-b[i])<.0001))
    return result
  }
  const first=check()
  assert.equal(first,check())
  path.nodes[11].right.x=9
  check()
  assert.ok(first.isDeleted())
  path.closed=false
  check()
  cache.retain([])
})

test("segment culling includes the full cubic hull beyond both endpoints",()=>{
  const path={closed:false,nodes:[{p:new Point(0,0),right:new Point(0,100)},
    {p:new Point(100,0),left:new Point(0,100)}]}
  assert.equal(segmentAt(path,new Point(50,75),.1).t,.5)
  assert.equal(segmentAt(path,new Point(50,130),5),undefined)
})

test("dense editing picks a subpixel handle after cached Select All and restores it on Undo",t=>{
  const {editor,camera,key,read,pointer}=rasterScene(t)
  const doc=newDocument()
  const nodes=Array.from({length:2200},(_,i)=>({p:new Point(500+i,500+30*Math.sin(i/120)),
    left:new Point(-.25,0),right:new Point(.25,0),free:true}))
  doc.objects=[vector({fill:false,width:2,paths:[{closed:false,nodes}]})]
  editor.openFile(serializeDocument(doc))
  camera.set(.2,new Point(0,0))
  const initial=read()
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas()
  t.after(()=>{editor.clearRasterCache();surface.dispose()})
  function draw() {
    ctx.clear(skia.TRANSPARENT)
    editor.draw(ctx,1,undefined,false)
    surface.flush()
    return Buffer.from(ctx.readPixels(0,0,{width:800,height:600,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB}))
  }
  const plain=draw()
  key("KeyA",{metaKey:true})
  const selected=draw()
  assert.ok(!selected.equals(plain))
  assert.ok(selected.equals(draw()))
  key("Escape")
  assert.ok(plain.equals(draw()))
  pointer("pointerdown",100.05,100)
  pointer("pointermove",120.05,110,{ctrlKey:true})
  draw()
  pointer("pointerup",120.05,110,{ctrlKey:true})
  const edited=read().objects[0].paths[0].nodes
  assert.deepEqual(edited[0].p,initial.objects[0].paths[0].nodes[0].p)
  assert.ok(Math.abs(edited[0].right.x-100.25)<.001)
  assert.ok(Math.abs(edited[0].right.y-50)<.001)
  assert.deepEqual(edited[1],initial.objects[0].paths[0].nodes[1])
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),initial)
})

test("surface resets release the drag bitmap and preserve the pending transform",t=>{
  const items=Array.from({length:256},()=>vector({fill:true,paths:[rectangle()]}))
  const layer=transformPreview(items,new Set(items.flatMap(item=>item.paths[0].nodes)))
  const root=skia.MakeSurface(200,100)
  const images=[]
  const ctx={makeSurface:info=>root.getCanvas().makeSurface(info),save(){},restore(){},translate(){},scale(){},
    concat(matrix){assert.deepEqual(matrix,[1,0,9,0,1,7,0,0,1])},
    drawImageOptions:image=>images.push(image)}
  t.after(()=>root.dispose())
  let applied=0
  layer.move(new Point(9,7),()=>applied++)
  layer.draw(skia,ctx,1,()=>{})
  assert.equal(images[0].isDeleted(),false)
  layer.clearImage()
  layer.clearImage()
  assert.ok(images[0].isDeleted())
  layer.draw(skia,ctx,2,()=>{})
  assert.notEqual(images[0],images[1])
  assert.equal(applied,0)
  layer.end(true)
  assert.ok(images[1].isDeleted())
  assert.equal(applied,1)
})

test("whole scene arrow, Undo and Redo shift cached pixels without a new capture",t=>{
  const stats=new RenderStats()
  const {editor,key,read}=rasterScene(t,stats)
  const doc=newDocument()
  for(let i=0;i<400;i++) {
    const x=30+i%20*30,y=30+Math.floor(i/20)*24
    doc.objects.push(vector({fill:true,paths:[box(new Point(x,y),new Point(x+12,y+12),false,false,false)]}))
  }
  editor.openFile(serializeDocument(doc))
  editor.selectLayers(doc.objects.map(s=>s.id))
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas()
  t.after(()=>{editor.clearRasterCache();surface.dispose()})
  function draw() {
    stats.begin()
    ctx.clear(skia.TRANSPARENT)
    editor.draw(ctx,1,undefined,false)
    surface.flush()
    return stats.finish(0,1,1,false)
  }
  const pixels=()=>Buffer.from(ctx.readPixels(0,0,{width:800,height:600,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB}))
  draw()
  const original=pixels()
  for(const [code,mods,x] of [["ArrowRight",{},31],["KeyZ",{metaKey:true},30],["KeyZ",{metaKey:true,shiftKey:true},31]]) {
    key(code,mods)
    const frame=draw()
    assert.equal(frame.kind,"detail")
    assert.equal(frame.vector.count,0)
    assert.equal(read().objects[0].paths[0].nodes[0].p.x,x)
    assert.equal(original.equals(pixels()),x===30)
  }
  editor.selectLayers([])
  draw()
  const settled=pixels()
  ctx.clear(skia.TRANSPARENT)
  editor.draw(ctx,1)
  surface.flush()
  assert.ok(settled.equals(pixels()))
})

test("bulk resize batches matching filters without changing overlapping artwork",async t=>{
  const stats=new RenderStats()
  const {editor,pointer}=rasterScene(t,stats)
  const doc=newDocument()
  for(let i=0;i<1000;i++) {
    const x=40+i%40*17,y=40+Math.floor(i/40)*19
    const base={kind:"fill",visible:true,id:"base",blendMode:"normal",color:i%2 ? "#884433" : "#1288ee"}
    const effect={...shadow,type:["shadow","blur","inner"][i%3],x:2,y:1,blur:2}
    doc.objects.push(vector({fill:true,paths:[box(new Point(x,y),new Point(x+18,y+16),false,false,false)],
      appearance:decodeAppearance([base,effect])}))
  }
  editor.openFile(serializeDocument(doc))
  editor.selectLayers(doc.objects.map(s=>s.id))
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas()
  t.after(()=>{editor.clearRasterCache(); surface.dispose()})
  function draw(direct=false) {
    stats.begin()
    ctx.clear(skia.TRANSPARENT)
    editor.draw(ctx,1,undefined,direct ? undefined : false,direct)
    surface.flush()
    return stats.finish(0,1,1,false)
  }
  const pixels=()=>ctx.readPixels(0,0,{width:800,height:600,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB})
  draw()
  pointer("pointerdown",40,40)
  pointer("pointermove",55,50,{ctrlKey:true})
  draw()
  pointer("pointerup",66,61,{ctrlKey:true})
  assert.equal(draw().kind,"refining")
  let passes=0
  while(editor.navigationPending()) {
    await new Promise(resolve=>setTimeout(resolve,10))
    assert.equal(draw().filtered.count,0)
    assert.ok(++passes<64)
  }
  editor.selectLayers([])
  draw()
  const actual=pixels()
  draw(true)
  const reference=pixels()
  let max=0
  for(let i=0;i<actual.length;i++) max=Math.max(max,Math.abs(actual[i]-reference[i]))
  assert.ok(max<=3,"maximum channel error "+max)
})

test("shifted viewport grids invalidate in world space and reject subpixel reuse",t=>{
  const cache=navigationPreview(skia)
  const camera=new Camera()
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas()
  const paint=new skia.Paint()
  t.after(()=>{cache.clear();paint.delete();surface.dispose()})
  let shift=0,color=skia.RED
  function artwork(target) {
    paint.setColor(color)
    target.drawRect(skia.XYWHRect(239+shift,120,34,36),paint)
  }
  function draw() {
    ctx.clear(skia.TRANSPARENT)
    ctx.save()
    ctx.scale(camera.zoom,camera.zoom)
    cache.draw(ctx,camera,1,800,600,false,artwork)
    ctx.restore()
    surface.flush()
  }
  const pixels=()=>Buffer.from(ctx.readPixels(0,0,{width:800,height:600,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Premul,colorSpace:skia.ColorSpace.SRGB}))
  draw()
  cache.invalidate([new Rectangle(239,120,34,36)])
  draw()
  assert.ok(cache.count>0)
  assert.equal(cache.translate(.25,0),false)
  assert.equal(cache.translate(35,0),true)
  shift=35
  draw()
  assert.equal(cache.builds,0)
  color=skia.BLUE
  cache.invalidate([new Rectangle(239+shift,120,34,36)])
  draw()
  assert.equal(cache.builds,2)
  const result=pixels()
  ctx.clear(skia.TRANSPARENT)
  artwork(ctx)
  surface.flush()
  assert.ok(result.equals(pixels()))
})

test("package thumbnail repaints only intersecting roots, preserves overlap and falls back on refit",async t=>{
  const paint=new skia.Paint()
  t.after(()=>paint.delete())
  const session={}
  const item=(id,x,color)=>({id,type:"image",color,rotation:0,center:new Point(x,70),width:50,height:80})
  const items=[item("min",0,skia.RED),item("a",130,skia.BLUE),item("b",140,skia.Color(41,151,31,.37)),
    item("other",300,skia.BLACK),item("max",450,skia.RED)]
  const painted=[]
  async function render(old,fail=false){
    const snapshot={session,version:{},assets:[],content:JSON.stringify({objects:items}),
      candidates:{from:old?.version,indices:[1]}}
    const rows=new Map(items.map((item,i)=>[item.id,i]))
    return thumbnailPNG(skia,items,"main",rows,snapshot,old,()=>(ctx,item)=>{
      painted.push(item.id)
      paint.setColor(item.color)
      ctx.drawRect(skia.XYWHRect(item.center.x-25,30,50,80),paint)
      if(fail) throw Error("interrupted")
    },undefined,async()=>{})
  }
  let previous=await render()
  async function verify(expected){
    painted.length=0
    const next=await render(previous)
    assert.deepEqual(painted,expected)
    assert.deepEqual(next.bytes,(await render()).bytes)
    previous=next
  }
  await verify([])
  items[1].center.x=305
  const pixels=previous.raster.pixels.slice()
  await assert.rejects(render(previous,true),/interrupted/)
  assert.deepEqual(previous.raster.pixels,pixels)
  await verify(["a","b","other"])
  items.splice(1,1)
  await verify(["other"])
  items.splice(1,0,item("new",155,skia.RED))
  await verify(["new","b"])
  // The selection hint misses a second edit.
  items[1].center.x+=2
  items[3].color=skia.WHITE
  await verify(["new","b","other"])
  items.at(-1).center.x+=200
  await verify(items.map(i=>i.id))
  items.reverse()
  await verify(items.map(i=>i.id))
})

test("package thumbnail matches a cold render after edits, cancellation, Undo, Redo and shared updates",async t=>{
  const {editor,key,read,insert}=rasterScene(t)
  const cold=rasterScene(t).editor
  for(const instance of [editor,cold]) instance.watchDocument(()=>{})
  const signal=new AbortController().signal
  const preview=instance=>instance.packageThumbnail(instance.packageCheckpoint(),signal,()=>{})
  async function verify(){
    const png=await preview(editor)
    assert.ok(png?.length)
    assert.equal(await preview(editor),png)
    cold.openFile(editor.exportFile().content)
    assert.deepEqual(png,await preview(cold))
    return png
  }
  const doc=read()
  const shape=doc.objects[0]
  shape.appearance=[{id:"body",kind:"fill",visible:true,blendMode:"normal",color:"#3030ff"},
    {...shadow,blur:10,x:18,y:7}]
  doc.objects.unshift({type:"frame",id:"back",name:"Base",center:{x:400,y:300},width:800,height:600,
    rotation:0,clip:false,color:"#ebf1ff"})
  editor.openFile(JSON.stringify(doc))
  await insert()
  const first=await verify()
  key("ArrowRight",{shiftKey:true})
  const stop=new AbortController()
  await assert.rejects(editor.packageThumbnail(editor.packageCheckpoint(),stop.signal,()=>stop.abort()),{name:"AbortError"})
  const moved=await verify()
  assert.notDeepEqual(first,moved)
  key("KeyZ",{metaKey:true})
  assert.deepEqual(await verify(),first)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.deepEqual(await verify(),moved)
  const next=editor.packageCheckpoint()
  const content=JSON.parse(next.content)
  content.objects.find(item=>item.id===shape.id).appearance[0].color="#ff3030"
  editor.applyShared({content:JSON.stringify(content),assets:next.assets})
  assert.notDeepEqual(await verify(),moved)
})

test("package thumbnail respects nested clips, asset replacement, visibility and overflowing children",async t=>{
  const {editor}=rasterScene(t)
  const cold=rasterScene(t).editor
  for(const instance of [editor,cold]) instance.watchDocument(()=>{})
  const signal=new AbortController().signal
  function asset(color){
    const surface=skia.MakeSurface(8,8)
    surface.getCanvas().clear(color)
    const image=surface.makeImageSnapshot()
    const data=Buffer.from(image.encodeToBytes()).toString("base64")
    image.delete()
    surface.dispose()
    return {id:"picture",data}
  }
  const preview=instance=>instance.packageThumbnail(instance.packageCheckpoint(),signal,()=>{})
  const frame={type:"frame",rotation:0,clip:true,color:"#ddddff",center:{x:400,y:300},width:800,height:600}
  const objects=[{...frame,id:"outer",name:"Outer"},
    {...frame,id:"inner",name:"Inner",parentId:"outer",width:220,height:180,color:"#318ec3"},
    {id:"photo",type:"image",parentId:"inner",assetId:"picture",rotation:.1,width:90,height:90,center:{x:300,y:300}},
    {...frame,id:"corner",name:"Corner",parentId:"outer",width:30,height:30,center:{x:80,y:100}}]
  const data={format:"magenta",version:13,id:"nested",name:"Clips",assets:[asset(skia.RED)],
    pages:[{id:"first",name:"First"},{id:"second",name:"Second"}],
    objects:objects.map(o=>({...o,pageId:"second"}))}
  editor.openFile(JSON.stringify(data))
  let last=await preview(editor)
  for(const change of [
    d=>d.objects[2].center.y+=15,
    d=>d.objects[1].clip=false,
    (d,s)=>s.assets=[asset(skia.BLUE)],
    d=>d.objects[2].hidden=true,
    d=>delete d.objects[2].hidden,
    d=>d.objects[1].clip=true
  ]){
    const state=editor.packageCheckpoint()
    const doc=JSON.parse(state.content)
    change(doc,state)
    editor.applyShared({content:JSON.stringify(doc),assets:state.assets})
    const png=await preview(editor)
    assert.ok(png?.length)
    assert.notDeepEqual(png,last)
    cold.openFile(editor.exportFile().content)
    assert.deepEqual(png,await preview(cold))
    last=png
  }
})

test("package tiles use only transparent artwork and reject gaps, stale cells and insufficient detail",async t=>{
  const cache=navigationPreview(skia)
  const camera=new Camera()
  const surface=skia.MakeSurface(800,600)
  const ctx=surface.getCanvas()
  const paint=new skia.Paint()
  t.after(()=>{cache.clear();paint.delete();surface.dispose()})
  let color=skia.RED
  function draw(){
    ctx.clear(skia.BLACK)
    cache.draw(ctx,camera,1,800,600,false,target=>{
      paint.setColor(color)
      target.drawRect(skia.XYWHRect(216,210,120,100),paint)
    })
    ctx.clear(skia.GREEN)
    surface.flush()
  }
  const read=()=>cache.thumbnail(480,300,400,300,.5)
  assert.equal(await read(),undefined)
  draw()
  const before=await read()
  assert.equal(await cache.thumbnail(480,300,400,300,.5,async()=>cache.clear()),undefined)
  draw()
  await assert.rejects(cache.thumbnail(480,300,400,300,.5,async()=>{throw Error("cancel")}),/cancel/)
  assert.ok(before instanceof Uint8Array)
  assert.equal(before[3],0)
  assert.equal(before[(130*480+170)*4],255)
  assert.equal(await cache.thumbnail(480,300,400,300,2),undefined)
  assert.equal(await cache.thumbnail(480,300,950,300,.5),undefined)
  color=skia.BLUE
  cache.invalidate([new Rectangle(216,210,120,100)])
  assert.equal(await read(),undefined)
  draw()
  const updated=await read()
  assert.equal(updated[(130*480+170)*4+2],255)
  assert.ok(cache.count>0)
  cache.clear()
  assert.equal(await read(),undefined)
  draw()
  assert.ok(Buffer.from(updated).equals(Buffer.from(await read())))
})

test("package thumbnail switches from tiles to full painting without patching incompatible pixels",async()=>{
  const items=[0,200,400].map((x,i)=>({type:"image",id:String(i),rotation:0,center:new Point(x,0),width:50,height:80}))
  const rows=new Map(items.map((item,i)=>[item.id,i]))
  const session={}
  let count=0
  const render=(old,tiles)=>thumbnailPNG(skia,items,"main",rows,{
    session,version:{},assets:[],content:JSON.stringify({objects:items})
  },old,()=>()=>{count++},undefined,async()=>{},tiles)
  const tiled=await render(undefined,(w,h)=>new Uint8Array(w*h*4).fill(255))
  assert.equal(count,0)
  assert.equal(tiled.raster.pixels,undefined)
  items[1].center.x+=10
  const full=await render(tiled,()=>{throw Error("Lost context")})
  assert.equal(count,3)
  assert.ok(full.raster.pixels)
  assert.ok(Buffer.from(full.bytes).equals(Buffer.from((await render()).bytes)))
  assert.ok(!Buffer.from(full.bytes).equals(Buffer.from(tiled.bytes)))
  count=0
  items[1].center.x+=10
  const local=await render(full,()=>{throw Error("Unexpected readback")})
  assert.equal(count,1)
  assert.ok(Buffer.from(full.bytes).equals(Buffer.from(local.bytes)))
})

test("package cancellation after fitting cannot start a tile readback",async()=>{
  const item={id:"p",type:"image",rotation:0,center:new Point(10,20),width:500,height:300}
  let requested=false
  await assert.rejects(thumbnailPNG(skia,[item],"main",new Map([["p",0]]),
    {session:{},version:{},assets:[],content:JSON.stringify({objects:[item]})},undefined,
    ()=>()=>{},undefined,async()=>{throw Error("cancelled")},()=>{requested=true}),/cancelled/)
  assert.equal(requested,false)
})

test("export plans use Bézier extrema, deduplicate targets and preflight explicit raster sizes",()=>{
  const doc=newDocument()
  const lens=vector({fill:true,paths:[{closed:true,nodes:[
    {p:new Point(-100,0),left:new Point(0,100),right:new Point(0,-100)},
    {p:new Point(100,0),left:new Point(0,-100),right:new Point(0,100)}
  ]}]})
  doc.objects=[lens]
  const plan=planExport(skia,doc,{target:{kind:"selection",ids:[lens.id,lens.id]}})
  assert.equal(plan.roots.length,1)
  assert.deepEqual(plan.box.to_xywh,[-100,-75,200,150])
  assert.deepEqual(rasterSize(plan,3),{width:600,height:450})
  assert.throws(()=>rasterSize(plan,0),/scale/)
  assert.throws(()=>rasterSize({box:new Rectangle(0,0,10000,100)},1),/too large/)
  assert.throws(()=>rasterSize({box:new Rectangle(0,0,4096.1,4096)},1),/too large/)
  assert.throws(()=>planExport(skia,doc,{target:{kind:"frame",id:lens.id}}),/target/)
  assert.throws(()=>planExport(skia,doc,{target:{kind:"page"},time:NaN}),/time/)
})

test("rotated transparent frame exports retain padding at 2x and leave clipboard and document unchanged",async t=>{
  const {editor}=textScene(t)
  const doc=newDocument()
  const frame={type:"frame",name:"Card",id:"card",center:new Point(40,50),width:200,height:100,
    rotation:Math.PI/2,clip:false,color:"#00000000"}
  const shape=vector({fill:true,paths:[box(new Point(30,30),new Point(50,70),false,false,false)]})
  shape.parentId=frame.id
  doc.objects=[frame,shape]
  editor.openFile(serializeDocument(doc))
  const before=editor.exportFile().content
  const target={kind:"frame",id:frame.id}
  const svg=await editor.exportArtwork(target,"svg").text()
  assert.match(svg,/viewBox="0 0 200 100"/)
  assert.match(svg,/<clipPath /)
  const png=editor.exportArtwork(target,"png",2)
  const image=skia.MakeImageFromEncoded(new Uint8Array(await png.arrayBuffer()))
  t.after(()=>image.delete())
  assert.deepEqual([image.width(),image.height()],[400,200])
  const alpha=(x,y)=>image.readPixels(x,y,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})[3]
  assert.deepEqual([alpha(0,0),alpha(159,100),alpha(160,100),alpha(239,119),alpha(240,120)],[0,0,255,255,0])
  assert.throws(()=>editor.exportArtwork(target,"png",100),/too large/)
  assert.equal(editor.exportFile().content,before)
})

test("export sampling composes parent motion, remapped child time, visibility and ancestor clipping",()=>{
  const doc=newDocument()
  const frame={type:"frame",id:"card",name:"Card",center:new Point(100,50),width:200,height:100,
    color:"#ffffff",clip:true,rotation:0,timeline:{duration:2,fps:30,loop:false},
    tracks:[tween(["transform","x"],0,100),tween(["timeRemap"],2,0)]}
  const child=vector({fill:true,paths:[rectangle()]})
  child.parentId=frame.id
  child.tracks=[tween(["transform","x"],0,160)]
  const sibling=vector({fill:true,paths:[rectangle()]})
  sibling.parentId=frame.id
  doc.objects=[frame,child,sibling]
  const target={kind:"selection",ids:[child.id]}
  const plan=planExport(skia,doc,{target,time:.5})
  assert.deepEqual(plan.box.to_xywh,[145,0,80,50])
  assert.equal(plan.items.length,2)
  assert.equal(plan.roots[0].color,"#00000000")
  assert.equal(frame.color,"#ffffff")
  assert.deepEqual(planExport(skia,doc,{target,time:1,view:{id:"card",frozen:new Map([["",0]])}}).box.to_xywh,[80,0,100,50])
  assert.deepEqual(planExport(skia,doc,{target}).box.to_xywh,[0,0,100,50])
  frame.hidden=true
  assert.throws(()=>planExport(skia,doc,{target}),/nothing/)
})

test("animated component copies project child motion at instance scale",()=>{
  const doc=newDocument()
  const master={id:"source",type:"group",name:"Symbol",component:true,width:100,height:50,center:new Point(50,25),rotation:0}
  const child=vector({fill:true,paths:[rectangle()]})
  child.parentId=master.id
  child.tracks=[tween(["transform","x"],0,40)]
  const instance={...master,component:undefined,id:"copy",instanceOf:master.id,center:new Point(300,100),width:200,height:100}
  doc.objects=[master,child,instance]
  const target={kind:"selection",ids:[instance.id]}
  const plan=planExport(skia,doc,{target,time:1})
  assert.deepEqual(plan.box.to_xywh,[240,50,200,100])
  assert.equal(child.parentId,master.id)
  assert.equal(instance.instanceOf,master.id)
})

test("SVG and PNG use the visible playhead and ignore offscreen animation draws",async t=>{
  const {editor}=textScene(t)
  const doc=newDocument()
  const moving=vector({fill:true,paths:[rectangle()]})
  moving.tracks=[tween(["transform","x"],0,120),tween(["transform","opacity"],1,0)]
  doc.objects=[moving]
  editor.openFile(serializeDocument(doc))
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const target={kind:"page"}
  editor.animation.startPreview()
  editor.draw(surface.getCanvas(),1,1)
  editor.animation.drawFrame(surface.getCanvas(),1,0)
  assert.match(await editor.exportArtwork(target,"svg").text(),/viewBox="60 0 100 50"/)
  const png=editor.exportArtwork(target,"png")
  const bitmap=skia.MakeImageFromEncoded(new Uint8Array(await png.arrayBuffer()))
  t.after(()=>bitmap.delete())
  const pixel=bitmap.readPixels(50,25,{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
    alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})
  assert.ok(Math.abs(pixel[3]-128)<=1)
  editor.animation.endPreview()
  assert.match(await editor.exportArtwork(target,"svg").text(),/viewBox="0 0 100 50"/)
})

test("selection exports preserve a sibling mask without exporting other siblings",()=>{
  const doc=newDocument()
  const mask=vector({fill:true,paths:[box(new Point(20,5),new Point(60,40),false,false,false)]})
  const content=vector({fill:true,paths:[rectangle()]})
  const other=vector({fill:true,paths:[rectangle()]})
  const group={type:"group",id:"masked",maskId:mask.id,name:"Masked",center:new Point(50,25),width:100,height:50,rotation:0}
  for (const shape of [mask,content,other]) shape.parentId=group.id
  doc.objects=[group,mask,content,other]
  const select=id=>planExport(skia,doc,{target:{kind:"selection",ids:[id]}})
  const plan=select(content.id)
  assert.deepEqual(plan.items.map(i=>i.id),[group.id,mask.id,content.id])
  assert.deepEqual(plan.box.to_xywh,[20,5,40,35])
  assert.deepEqual(select(mask.id).box.to_xywh,[20,5,40,35])
  group.maskInverted=true
  assert.deepEqual(select(content.id).box.to_xywh,[0,0,100,50])
})

test("PNG panel pins active page and selection even after the document is replaced",async t=>{
  const {editor}=textScene(t)
  editor.pageAction("add",editor.pageId())
  const id=editor.pageId()
  const file=JSON.parse(editor.exportFile().content)
  const frame={type:"frame",pageId:id,id:"export-card",name:"Card",width:123.45,height:30,center:{x:0,y:0},
    color:"#ffffff",rotation:0,clip:true}
  file.objects.push(frame)
  editor.openFile(JSON.stringify(file))
  editor.pageAction("open",id)
  editor.selectLayers([frame.id])
  const session=editor.prepareExport("Sheet")
  t.after(()=>session.dispose())
  assert.equal(session.areas[session.initial].target.id,frame.id)
  editor.openFile(serializeDocument(newDocument()))
  const plan=await session.prepare(session.areas[0])
  assert.deepEqual(plan.size(1),{width:124,height:30})
  assert.equal(plan.size(500/plan.box.width).width,500)
  const bytes=new Uint8Array(await (await plan.render({format:"PNG",scale:1})).arrayBuffer())
  const image=skia.MakeImageFromEncoded(bytes)
  t.after(()=>image.delete())
  assert.deepEqual([image.width(),image.height()],[124,30])
  assert.equal(JSON.parse(editor.exportFile().content).objects.length,0)
})

test("export bitmap budget keeps recently reused data across IDs and releases oversized originals",()=>{
  const freed=[]
  const cache=imageCache({MakeImageFromEncoded:bytes=>({
    width:()=>bytes[0]===4?1024:128,height:()=>128,delete:()=>freed.push(bytes[0])
  })},2*128*128*4)
  const item=n=>({id:String(n),data:btoa(String.fromCharCode(n))})
  const first=cache.get(item(1))
  cache.get(item(2))
  assert.equal(cache.get({...item(1),id:"alias"}),first)
  cache.get(item(3))
  assert.deepEqual(freed,[2])
  cache.get(item(4))
  assert.deepEqual(freed,[2,1,3])
  cache.get(item(5))
  assert.deepEqual(freed,[2,1,3,4])
  cache.retain([])
  assert.deepEqual(freed,[2,1,3,4,5])
})

test("bulk geometry serialization preserves checked JSON and rejects non-finite coordinates",()=>{
  const doc=newDocument()
  for(let i=0;i<500;i++) doc.objects.push(vector({fill:true,
    paths:[box(new Point(i,2),new Point(i+1,3),false,false,false)]}))
  assert.equal(serializeDocument(doc),JSON.stringify(doc))
  doc.name="null island"
  assert.equal(serializeDocument(doc),JSON.stringify(doc))
  doc.name="Bulk"
  const last=doc.objects.at(-1)
  last.paths[0].nodes[0].p={x:Infinity,y:1}
  assert.throws(()=>serializeDocument(doc))
  last.paths[0].nodes[0].p=new Point(499,2)
  last.appearance=decodeAppearance([{kind:"fill",visible:true,id:"base",blendMode:"normal",color:"#0000ff"}])
  assert.equal(JSON.parse(serializeDocument(doc)).objects.at(-1).appearance[0].id,"base")
})

test("bulk page checkpoints match the checked point encoding",()=>{
  const doc=newDocument()
  for(let i=0;i<500;i++) doc.objects.push(vector({fill:true,
    paths:[box(new Point(i,2),new Point(i+1,3),false,false,false)]}))
  doc.objects[0].layerName="Imported shape"
  const wire=JSON.parse(serializeDocument(doc))
  assert.equal(wire.version,13)
  assert.ok(wire.objects.every(item=>item.pageId===wire.pages[0].id))
  const checked=JSON.parse(serializeDocument({...doc,assets:[{id:"extra",data:"data:image/png;base64,AA=="}]}))
  assert.deepEqual(wire.objects,checked.objects)
  doc.objects.at(-1).paths[0].nodes[0].p={x:Infinity,y:1}
  assert.throws(()=>serializeDocument(doc))
})

test("SVG batches reuse the visible and overscan queries independently",()=>{
  const items=Array.from({length:20},(_,i)=>vector({id:String(i),fill:true,paths:[rectangle()]}))
  const plan=importPasses(items,1)
  let calls=0
  const index={visible(area){calls++;return new Set(items.slice(0,area.width))}}
  const viewport=new Rectangle(0,0,3,3)
  const expanded=viewport.expanded(2)
  for(const _ of plan.passes){
    assert.equal(plan.visible(viewport,index).size,3)
    assert.equal(plan.visible(expanded,index,true).size,7)
  }
  assert.equal(calls,2)
  plan.visible(new Rectangle(1,0,3,3),index)
  assert.equal(calls,3)
})

test("SVG pacing responds to flush time, caps growth and stops after expensive groups",()=>{
  const pacing=importPacing()
  function frame(ms,elapsed=1){
    pacing.begin()
    while(pacing.more(elapsed)) assert.ok(pacing.used<12)
    const n=pacing.used
    pacing.submitted(ms)
    return n
  }
  assert.equal(frame(90),1)
  const next=frame(5)
  assert.ok(next>1)
  for(let i=0;i<8;i++) frame(5)
  assert.equal(frame(120),12)
  assert.ok(frame(120)<12)
  assert.equal(frame(45,28),1)
  assert.equal(frame(12),1)
  assert.ok(frame(10)>1)
  frame(150)
  assert.equal(frame(24),1)
  assert.equal(frame(24),2)
  assert.equal(frame(24),3)
})

test("staged import paths are isolated until publish and released on cancel",()=>{
  const shape=vector({fill:true,paths:[rectangle()]})
  shape.paths[0].nodes[0].right=new Point(4,8)
  const created=[]
  const cache=pathCache({...skia,Path:{MakeFromCmds(data){
    const path=skia.Path.MakeFromCmds(data)
    created.push(path)
    return path
  }}})
  const aborted=cache.stage()
  aborted.add(shape)
  aborted.dispose()
  assert.ok(created[0].isDeleted())
  const staged=cache.stage()
  staged.add(shape)
  cache.retain([])
  assert.ok(!created[1].isDeleted())
  const version={}
  staged.publish(version)
  staged.dispose()
  assert.equal(cache.get(shape,version),created[1])
  const reference=skia.Path.MakeFromSVGString(pathData(shape))
  assert.deepEqual(created[1].toCmds(),reference.toCmds())
  reference.delete()
  cache.retain([])
  assert.ok(created[1].isDeleted())
})

test("early SVG paths use final translation before Float32 conversion and discard unused paths",()=>{
  const delta=new Point(-1000000.125,0.125)
  const shape=vector({fill:true,paths:[rectangle()]})
  const nodes=shape.paths[0].nodes
  for(const node of nodes) node.p=node.p.add(new Point(1000000.012,0))
  nodes[0].right=new Point(4.56789,8.67891)
  const created=[]
  const cache=pathCache({...skia,Path:{MakeFromCmds(data){
    const path=skia.Path.MakeFromCmds(data)
    created.push(path)
    return path
  }}})
  const stage=cache.stage()
  const view=new Rectangle(999000,-1000,2000,2000)
  stage.preload(shape,delta,view)
  stage.preload({...shape,id:"discarded"},delta,view)
  for(const node of nodes) node.p=node.p.add(delta)
  stage.add(shape)
  assert.equal(stage.reused,1)
  const version={}
  stage.publish(version)
  stage.dispose()
  assert.equal(created.length,2)
  assert.ok(created[1].isDeleted())
  const ordinary=cache.stage()
  ordinary.add(shape)
  assert.deepEqual(cache.get(shape,version).toCmds(),created[2].toCmds())
  ordinary.dispose()
  cache.retain([])
  assert.ok(created.every(path=>path.isDeleted()))
})

test("staged SVG checkpoint matches live serialization including page changes and reordered roots",()=>{
  const base=newDocument('An "import" with null in its name')
  const items=Array.from({length:520},(_,i)=>vector({fill:true,paths:[box(
    new Point(i,2),new Point(i+1,3),false,false,false)]}))
  items[2].paths[0].nodes[0].right=new Point(4,8)
  items[5].paths[0].nodes[1].left=new Point(-1,2)
  // Shared stop identities span a chunk boundary, but geometry changes.
  // An equal-length palette with a different color must invalidate it.
  function ramp(color){
    return decodeAppearance([{kind:"fill",visible:true,id:"base",blendMode:"normal",
      gradient:{kind:"linear",start:{x:0,y:0},end:{x:1,y:0},
        stops:[{id:"b",offset:1,color},{id:"a",offset:0,color:"#ff0000"}]}}])
  }
  const first=ramp("#0000ff")
  items[255].appearance=first
  items[256].appearance=first.update("base",{paint:first.items[0].paint.with({end:{x:0,y:1}})})
  items[257].appearance=ramp("#00ff00")
  items[519].appearance=decodeAppearance([{kind:"fill",visible:true,id:"base",blendMode:"normal",color:"#0000ff"}])
  const pages=[{id:firstPage,name:"A",objects:[...items]},{id:"other",name:"B",objects:[]}]
  const doc=pageDocument(base,pages,firstPage)
  const staged=vectorChunks(items,firstPage)
  staged.encode(256)
  staged.encode(items.length)
  const check=()=>assert.equal(snapshotContent(doc,staged),snapshotContent(doc))
  check()
  const group={type:"group",id:"parent",center:new Point(0,0),width:10,height:10,rotation:0}
  doc.objects.unshift(group)
  items[0].parentId=group.id
  check()
  doc.objects.reverse()
  check()
  pages[1].objects=doc.objects.splice(0)
  check()
  items[0].paths[0].nodes[0].p={x:NaN,y:0}
  assert.throws(()=>vectorChunks(items,firstPage).encode(items.length))
})

test("pin a workspace library, preserve links on switching versions and localize removed styles",t=>{
  const {editor,key,read}=rasterScene(t)
  const id="11111111-2222-3333-4444-555555555555"
  const color={id:"a".repeat(64),kind:"color",name:"Brand",light:"#224466",dark:"#eeccaa"}
  const gap={id:"b".repeat(64),kind:"number",name:"Gap",light:8,dark:12}
  const text={family:"Inter",size:18,leading:110,tracking:0,bold:false}
  const type={id:"c".repeat(64),kind:"typography",name:"Body",light:text,dark:text}
  const fx={id:"d".repeat(64),kind:"effects",name:"Plain",light:[],dark:[]}
  const connect=(number,...entries)=>editor.styleAction({action:"connect",publication:{id,name:"Kit",number,entries}})
  assert.ok(editor.styleAction({action:"new",kind:"color",name:"Brand"}))
  assert.ok(connect(1,color,gap,type,fx))
  const first=read()
  assert.equal(first.library.entries[1].name,"Brand (2)")
  const local=first.library.entries[1].id
  editor.openFile(JSON.stringify(first))
  key("KeyA",{metaKey:true})
  assert.ok(editor.styleAction({action:"bind",id:local,field:"Fill 1 color"}))
  assert.ok(editor.styleAction({action:"theme",theme:"dark"}))
  const before=read()
  assert.ok(connect(2,{...color,name:"Surface",dark:"#ff0000"},type,fx))
  const after=read()
  assert.equal(after.library.entries[1].source.version,2)
  assert.equal(after.library.entries[1].id,local)
  assert.equal(after.library.entries[1].name,"Surface")
  assert.equal(after.library.entries[2].source,undefined)
  assert.equal(after.objects[0].links[0].styleId,local)
  assert.equal(after.objects[0].appearance[0].color,"rgba(255, 0, 0, 1)")
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),before)
  assert.equal(connect(3,color,{...gap,light:NaN}),false)
  assert.deepEqual(read(),before)
})

test("selective library updates survive mixed revisions, skipped additions and undo",t=>{
  const {editor,key,read}=rasterScene(t)
  const id="11111111-2222-3333-4444-555555555555"
  const color={id:"a".repeat(64),kind:"color",name:"Brand",light:"#224466",dark:"#eeccaa"}
  const gap={id:"b".repeat(64),kind:"number",name:"Gap",light:8,dark:12}
  const extra={...gap,id:"c".repeat(64),name:"Small"}
  const apply=(number,entries,selected)=>editor.styleAction({action:"connect",publication:{id,name:"Kit",number,entries},selected})
  assert.ok(apply(1,[color,gap]))
  const local=read().library.entries[0].id
  key("KeyA",{metaKey:true})
  assert.ok(editor.styleAction({action:"bind",id:local,field:"Fill 1 color"}))
  assert.ok(editor.styleUsage().get(local).length)
  const before=read()
  const next=[{...color,light:"#ff0000"},{...gap,name:"Large"},extra]
  assert.ok(apply(2,next,[color.id]))
  const mixed=read()
  assert.deepEqual(mixed.library.entries[1],before.library.entries[1])
  assert.equal(mixed.objects[0].appearance[0].color,"rgba(255, 0, 0, 1)")
  key("KeyZ",{metaKey:true})
  assert.deepEqual(read(),before)
  key("KeyZ",{metaKey:true,shiftKey:true})
  assert.deepEqual(read(),mixed)
  editor.openFile(JSON.stringify(mixed))
  assert.ok(apply(2,next,[gap.id]))
  const partial=read()
  assert.equal(partial.library.entries[1].name,"Large")
  assert.ok(partial.library.entries.every(s=>s.source.partial))
  assert.equal(apply(2,next,[color.id]),false)
  assert.deepEqual(read(),partial)
  assert.ok(apply(2,next,[extra.id]))
  assert.ok(read().library.entries.every(s=>s.source.version===2 && !s.source.partial))
  assert.ok(apply(3,[extra],[color.id]))
  assert.equal(read().library.entries[0].source,undefined)
  assert.equal(read().library.entries[1].source.version,2)
  assert.equal(read().objects[0].links[0].styleId,local)
})

test("two editors accepting one published addition converge on a single linked style",t=>{
  const {editor,read}=rasterScene(t)
  const id="11111111-2222-3333-4444-555555555555"
  const color={id:"a".repeat(64),kind:"color",name:"Brand",light:"#224466",dark:"#eeccaa"}
  const gap={id:"b".repeat(64),kind:"number",name:"Gap",light:8,dark:12}
  const connect=(number,entries)=>editor.styleAction({action:"connect",publication:{id,name:"Kit",number,entries}})
  assert.ok(connect(1,[color]))
  const base=read()
  assert.ok(connect(2,[color,gap]))
  const a=read()
  editor.openFile(JSON.stringify(base))
  assert.ok(connect(2,[color,gap]))
  const b=read()
  const merged=JSON.parse(mergeDrawing(drawing(base),drawing(a),drawing(b)).content)
  assert.deepEqual(merged.library,a.library)
  assert.deepEqual(merged.library,b.library)
  const first=a.library.entries[1].id
  assert.ok(editor.styleAction({action:"localize",id:first}))
  assert.ok(connect(3,[color,gap]))
  const styles=read().library.entries
  assert.equal(styles.length,3)
  assert.equal(styles[1].source,undefined)
  assert.notEqual(styles[2].id,first)
})

test("departing documents compress shared palette history and restore Unicode exactly",()=>{
  const codec=historyCodec(),assets=[]
  const prefix='{"name":"Палитра ✏️","library":'
  const layout={data:prefix+',"items":['+Array(10000).fill('{"name":"Красный","color":"\0"}').join(",")+']}'}
  const state=value=>({layout,offset:prefix.length,library:JSON.stringify({value}),colors:new Map([["ink",value]])})
  const base=state("red"),next=state("blue")
  const before=codec.decode(base),content=codec.decode(next)
  const entry=codec.store({content:before,assets,expected:{content,assets}},{base,next,content})
  codec.leaveDocument()
  assert.ok(layout.data instanceof Uint8Array && layout.data.length<before.length/10)
  assert.equal(codec.colors(content),undefined)
  assert.equal(codec.read(entry.content),before)
  assert.equal(codec.read(entry.expected.content),content)
})

test("bulk style snapshots match full JSON and preserve unrelated paints through history",t=>{
  const {editor,key}=rasterScene(t)
  const manager=new DraftManager({tab:"test",async put(){},async remove(){}},()=>{})
  editor.watchDocument(state=>manager.change(state))
  t.after(()=>manager.flush())
  const id="11111111-2222-3333-4444-555555555555"
  const color={id:"a".repeat(64),kind:"color",name:"Ink",light:"#224466",dark:"#eeccaa"}
  const cmd=(number,light)=>({action:"connect",publication:{id,name:"Kit",number,entries:[{...color,light}]}})
  assert.ok(editor.styleAction(cmd(1,color.light)))
  const data=JSON.parse(editor.exportFile().content)
  const local=data.library.entries[0].id
  const objects=Array.from({length:800},(_,i)=>({
    type:"vector",id:"v"+i,pageId:i<200?"one":"two",fill:true,layerName:'"appearance":[ rgb(34, 68, 102)',
    paths:[{id:"p",closed:true,nodes:[[0,0],[4,0],[4,4],[0,4]].map(([x,y],j)=>({id:"n"+j,p:{x:x+i,y}}))}],
    appearance:[{id:"a"+(i%3),kind:"fill",visible:true,blendMode:"normal",opacity:i%2?.5:1,color:color.light}],
    links:i%5?[{styleId:local,path:["layer","a"+(i%3),"color"]}]:undefined
  }))
  objects[1].tracks=[{path:["layer","a1","color"],keys:[{time:0,value:color.light},{time:1,value:"#ffffff"}]}]
  editor.openFile(JSON.stringify({...data,pages:[{id:"one",name:"One"},{id:"two",name:"Two"}],objects}))
  const check=expected=>{
    const current=editor.packageCheckpoint().content
    const saved=JSON.parse(current)
    const full=snapshotContent(parseDocument(current))
    assert.deepEqual(saved,JSON.parse(full))
    assert.deepEqual(JSON.parse(editor.exportFile().content),saved)
    assert.equal(saved.objects[1].tracks[0].keys[0].value,color.light)
    assert.ok(saved.objects.every((o,i)=>o.appearance[0].color===(i%5?expected:"rgba(34, 68, 102, 1)")))
    return current
  }
  const first=check("rgba(34, 68, 102, 1)")
  assert.equal(manager.dirty(),false)
  assert.ok(editor.styleAction(cmd(2,"#f00")))
  const second=check("rgba(255, 0, 0, 1)")
  assert.ok(editor.styleAction(cmd(3,"#aabbcc")))
  const third=check("rgba(170, 187, 204, 1)")
  assert.ok(third.length>262144)
  editor.openFile(JSON.stringify({...data,id:"other",name:"Other"}))
  assert.equal(manager.dirty(),false)
  key("KeyZ",{metaKey:true})
  assert.equal(editor.packageCheckpoint().content,third)
  assert.equal(manager.dirty(),true)
  for(const [shiftKey,target] of [[false,second],[false,first],[true,second],[true,third]]){
    key("KeyZ",{metaKey:true,shiftKey})
    assert.equal(editor.packageCheckpoint().content,target)
    assert.equal(manager.dirty(),target!==first)
  }
  assert.ok(editor.styleAction({action:"theme",theme:"dark"}))
  check("rgba(238, 204, 170, 1)")
  // Force a normal structural commit to serialize the live objects again.
  assert.ok(editor.styleAction({action:"new",kind:"number",name:"Spacing"}))
  check("rgba(238, 204, 170, 1)")
})

test("bulk palette replay paints the correct layers and survives intervening document edits",t=>{
  const {editor,key,read,camera}=rasterScene(t)
  const entries=[{id:"a",kind:"color",name:"Red",light:"#ff0000",dark:"#0000ff"},
    {id:"b",kind:"color",name:"Green",light:"#00ff00",dark:"#ffff00"}]
  const objects=Array.from({length:300},(_,i)=>{
    const x=i%20*12,y=Math.floor(i/20)*12
    return {type:"vector",id:"v"+i,pageId:"p",fill:true,
      paths:[{id:"path",closed:true,nodes:[[0,0],[10,0],[10,10],[0,10]].map(([dx,dy],j)=>({id:"n"+j,p:{x:x+dx,y:y+dy}}))}],
      appearance:[{id:"ink",kind:"fill",visible:true,blendMode:"normal",color:entries[i%2].light}],
      links:[{styleId:entries[i%2].id,path:["layer","ink","color"]}]}
  })
  editor.openFile(JSON.stringify({format:"magenta",version:20,id:"test",name:"Palette",assets:[],objects,
    pages:[{id:"p",name:"Page"}],library:{entries,theme:"light"}}))
  const surface=skia.MakeSurface(800,600)
  t.after(()=>surface.dispose())
  const ctx=surface.getCanvas()
  function verify(dark){
    ctx.clear(skia.TRANSPARENT)
    editor.draw(ctx,1,0) // Sample artwork without editor overlays.
    const rgb=x=>[...ctx.readPixels(Math.floor(camera.pan.x+x*camera.zoom),Math.floor(camera.pan.y+5*camera.zoom),{width:1,height:1,colorType:skia.ColorType.RGBA_8888,
      alphaType:skia.AlphaType.Unpremul,colorSpace:skia.ColorSpace.SRGB})]
    assert.deepEqual(rgb(5),dark?[0,0,255,255]:[255,0,0,255])
    assert.deepEqual(rgb(17),dark?[255,255,0,255]:[0,255,0,255])
    const doc=read()
    assert.equal(doc.library.theme,dark?"dark":"light")
    assert.ok(doc.objects.every((o,i)=>o.appearance[0].color===(dark?
      ["rgba(0, 0, 255, 1)","rgba(255, 255, 0, 1)"]:["rgba(255, 0, 0, 1)","rgba(0, 255, 0, 1)"])[i%2]))
  }
  verify(false)
  assert.ok(editor.styleAction({action:"theme",theme:"dark"}))
  verify(true)
  assert.ok(editor.styleAction({action:"rename",id:"b",name:"Accent"}))
  key("KeyZ",{metaKey:true})
  verify(true)
  key("KeyZ",{metaKey:true})
  verify(false)
  key("KeyZ",{metaKey:true,shiftKey:true})
  verify(true)
  assert.ok(editor.styleAction({action:"theme",theme:"light"}))
  verify(false)
})
