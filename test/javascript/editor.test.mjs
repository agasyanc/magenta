import { test } from "node:test"
import assert from "node:assert/strict"
import { build } from "esbuild"

const result = await build({
  stdin: { contents: `
    export { sharedLayers, decodeAppearance } from "./app/javascript/appearance"
    export * from "./app/javascript/animation"
    export * from "./app/javascript/geometry"
    export * from "./app/javascript/document"
    export * from "./app/javascript/text"
    export * from "./app/javascript/text_runs"
    export * from "./app/javascript/outlines"
    export * from "./app/javascript/files"
    export * from "./app/javascript/files/formats"
    export * from "./app/javascript/files/storage"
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
const { sampleObject, animationProperties, validateTracks, pruneTracks, reverse, sharedLayers, decodeAppearance, editorFormats, ServerStorageAdapter, pathData, outlineText, registerFont, replaceText, commonStyle, formatRange, textLayout, textBlock, bindDocumentFiles, newDocument, vector, serializeDocument, parseDocument, removePoints, knots, handle, translation, curvePull, selectedParts, edgeKnots, breakEdge, connect, segmentAt, toggleSmooth, frameHit,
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
  const drag = frameDrag(knots(path), start, 1, false, (_, delta) => delta)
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
