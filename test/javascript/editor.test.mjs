import { test } from "node:test"
import assert from "node:assert/strict"
import { build } from "esbuild"

const result = await build({
  stdin: { contents: `
    export { pathCache, sceneIndex, around } from "./app/javascript/render_cache"
    export { trimHistory, shareAssets } from "./app/javascript/history"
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
    export * from "./app/javascript/geometry"
    export * from "./app/javascript/document"
    export * from "./app/javascript/text"
    export * from "./app/javascript/text_runs"
    export * from "./app/javascript/outlines"
    export * from "./app/javascript/files"
    export * from "./app/javascript/files/formats"
    export * from "./app/javascript/files/storage"
    export { DraftManager } from "./app/javascript/files/drafts"
    export * from "./app/javascript/knots"
    export * from "./app/javascript/contours"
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
const { pathCache, sceneIndex, around, trimHistory, shareAssets, drawMarkers, distances, drawingDelta, applyDelta, mergeDrawing, EditConflict, commentScene, DraftManager, recordChanges, paintChanges, textChanges, editTracks, offsetKeys, playbackTime, snapTime, frameTimes, timelineScopes, localTime, clipTime, defaultTimeline, sampleObject, animationProperties, validateTracks, pruneTracks, reverse, sharedLayers, decodeAppearance, editorFormats, ServerStorageAdapter, pathData, outlineText, registerFont, replaceText, commonStyle, formatRange, textLayout, textBlock, bindDocumentFiles, newDocument, vector, serializeDocument, parseDocument, removePoints, knots, handle, translation, curvePull, selectedParts, edgeKnots, breakEdge, connect, segmentAt, toggleSmooth, frameHit,
  createEditor, Camera, binding, Point, box, corners, roundDrag, frame, frameDrag, references, extrude, insertAt, transformNodes, brush } =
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
function scene(t, canvasKit, fonts) {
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
  const editor = createEditor(kit, new Camera(), canvas, () => {}, fonts)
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
  return { key, pointer, geometry, editor, host, canvas, input, family, bold, sizing, size }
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

function rasterScene(t) {
  const sceneState = scene(t, skia)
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
