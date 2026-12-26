import { bindRulers } from "./rulers"
import { bindInspector } from "./inspector"
import { bindLayers } from "./layer_controls"
import { bindPages } from "./page_controls"
import { bindAdmin } from "./admin"
import { bindSetup } from "./setup"
import { bindPresence } from "./presence"
import { bindComments } from "./comments"
import { Button, Toolbar, Tooltip } from "@agasyanc/palka/ui"
import { loadFonts } from "./text"
import { editorFormats } from "./files/formats"
import { LocalStorageAdapter, ServerStorageAdapter } from "./files/storage"
import { bindAccount } from "./accounts"
import { bindDocumentFiles } from "./files"
import { createEditor } from "./editor"
import { bindTimeline } from "./timeline"
import CanvasKitInit, { type Surface } from "canvaskit-wasm"
import { Camera, CameraControls } from "@agasyanc/palka/camera"
import { Point, Rectangle } from "@agasyanc/palka/geometry"

const canvas = document.querySelector("canvas")!
const status = document.querySelector("p")!

async function start() {
  const reset = document.querySelector<HTMLButtonElement>("#reset")!
  const center = () => new Point(canvas.clientWidth / 2, canvas.clientHeight / 2)
  const camera = new Camera({ minZoom: 0.01, maxZoom: 64, pan: center() })
  const controls = new CameraControls(camera)
  const kit = await CanvasKitInit({ locateFile: () => canvas.dataset.wasm! })
  const paint = new kit.Paint()
  const background = kit.Color(248, 248, 250)
  const grid = kit.Color(185, 184, 194)
  const origin = kit.Color(237, 0, 124)
  let surface: Surface | null = null
  let frame = 0
  const fonts = await loadFonts(kit, canvas.dataset.fonts!.split(" "))
  const editor = createEditor(kit, camera, canvas, refresh, fonts,()=>inspector.open())
  const timeline = bindTimeline(editor, refresh)
  const pages = bindPages(editor)
  const layers = bindLayers(editor,()=>inspector.open())
  const inspector = bindInspector(editor)
  const rulers=bindRulers(editor,camera,refresh)
  const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? ""
  const change = bindDocumentFiles(editor,editorFormats(kit,fonts),new LocalStorageAdapter(),
    canvas.dataset.files && !document.getElementById("account") ? new ServerStorageAdapter(canvas.dataset.files,token,canvas.dataset.workspace) : undefined)
  const comments = bindComments(editor.comments,camera,change,refresh)
  const presence = bindPresence(canvas,camera,editor,change,comments,refresh)
  bindAccount((next,claimed,account)=>{change(next,claimed,account);comments.check();presence.check()},change.start)

  function draw() {
    frame = 0
    const ratio = window.devicePixelRatio
    const width = Math.round(canvas.clientWidth * ratio)
    const height = Math.round(canvas.clientHeight * ratio)
    if (!width || !height) return
    if (!surface || canvas.width !== width || canvas.height !== height) {
      editor.clearRasterCache()
      surface?.dispose()
      canvas.width = width
      canvas.height = height
      surface = kit.MakeWebGLCanvasSurface(canvas)
      if (!surface) {
        status.textContent = "Canvas unavailable. Check WebGL support."
        status.hidden = false
        return
      }
    }

    const ctx = surface.getCanvas()
    ctx.clear(background)
    const { zoom, pan } = camera
    // Keep dots 16–32 CSS pixels apart and generate only visible points.
    const step = 16 * zoom / 2 ** Math.floor(Math.log2(zoom)) * ratio
    const x = pan.x * ratio
    const y = pan.y * ratio
    const dots: number[] = []
    for (let i = x % step; i < width; i += step) {
      for (let j = y % step; j < height; j += step) dots.push(i, j)
    }
    paint.setColor(grid)
    paint.setStrokeWidth(1.5 * ratio)
    paint.setAntiAlias(true)
    ctx.drawPoints(kit.PointMode.Points, dots, paint)
    const r = 6 * ratio
    if (x >= -r && y >= -r && x <= width + r && y <= height + r) {
      paint.setColor(origin)
      ctx.drawPoints(kit.PointMode.Lines, [x-r, y, x+r, y, x, y-r, x, y+r], paint)
    }
    pages()
    editor.draw(ctx, ratio, timeline())
    layers()
    inspector.sync()
    rulers()
    comments.draw()
    presence.draw()
    const region = controls.zoomBox
    if (region) {
      const corner = camera.toScreen(region.x, region.y)
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setColor(origin)
      paint.setStrokeWidth(ratio)
      ctx.drawRect(kit.XYWHRect(corner.x * ratio, corner.y * ratio, region.width * zoom * ratio, region.height * zoom * ratio), paint)
      paint.setStyle(kit.PaintStyle.Fill)
    }
    surface.flush()
    reset.textContent = Math.round(zoom * 100) + "%"
    status.hidden = true
  }

  function refresh() {
    frame ||= requestAnimationFrame(draw)
  }

  function zoomBy(factor: number) {
    camera.zoomAt(center(), factor)
    refresh()
  }

  for (const element of document.querySelectorAll<HTMLElement>("#tools, nav, .alignment")) {
    new Toolbar({ element, label: element.getAttribute("aria-label") ?? "Text alignment" })
  }
  for (const trigger of document.querySelectorAll<HTMLElement>("[title]")) {
    new Tooltip({ trigger, text: trigger.title })
  }
  new Button({ element: reset, onClick: () => {
    camera.set(1, center())
    refresh()
  } })
  new Button({ element: document.querySelector("#in")!, onClick: () => zoomBy(1.25) })
  new Button({ element: document.querySelector("#out")!, onClick: () => zoomBy(0.8) })
  window.addEventListener("keydown", event => {
    if (document.querySelector("dialog[open]") || !(event.metaKey || event.ctrlKey) || event.altKey) return
    switch (event.code) {
      case "Digit0": reset.click(); break
      case "NumpadAdd":
      case "Equal": zoomBy(1.25); break
      case "NumpadSubtract":
      case "Minus": zoomBy(0.8); break
      default: return
    }
    event.preventDefault()
  })

  canvas.addEventListener("wheel", event => {
    event.preventDefault()
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1
    const delta = event.deltaY * unit
    // Trackpad pinch arrives as a wheel event with ctrlKey set.
    if (event.ctrlKey || event.metaKey) {
      camera.zoomAt(new Point(event.clientX, event.clientY), Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.002)))
    } else if (event.shiftKey && !event.deltaX) {
      camera.panBy(new Point(-delta, 0))
    } else {
      camera.panBy(new Point(-event.deltaX * unit, -delta))
    }
    refresh()
  }, { passive: false })

  const pointers = new Map<number, Point>()
  const position = (p: Point) => ({ screenX: p.x, screenY: p.y })
  canvas.onpointerdown = event => {
    if (comments.down(event) || editor.down(event)) return
    if (event.button > 1 || pointers.size >= 2) return
    canvas.setPointerCapture(event.pointerId)
    const point = new Point(event.clientX, event.clientY)
    pointers.set(event.pointerId, point)
    if (pointers.size === 1) controls.begin(event.button === 0 && (event.metaKey || event.ctrlKey) ? "zoom" : "pan", position(point))
    else controls.cancel()
  }
  window.addEventListener("pointermove", event => {
    const prev = pointers.get(event.pointerId)
    if (!prev) return
    const next = new Point(event.clientX, event.clientY)
    pointers.set(event.pointerId, next)
    if (pointers.size === 1) {
      controls.move(position(next))
    } else {
      const other = [...pointers.values()].find(p => p !== next)!
      const distance = (p: Point) => Math.hypot(p.x - other.x, p.y - other.y)
      if (distance(prev) && distance(next)) camera.zoomAt(other, distance(next) / distance(prev))
    }
    refresh()
  }, true)
  function endNavigation(event: PointerEvent) {
    if (!pointers.delete(event.pointerId)) return
    if (event.type === "pointercancel") controls.cancel()
    else {
      const box = controls.end({ screenX: event.clientX, screenY: event.clientY }, event.shiftKey ? 1 / 1.5 : 1.5)
      if (box) camera.fit(box, new Rectangle(0, 0, canvas.clientWidth, canvas.clientHeight))
    }
    for (const point of pointers.values()) controls.begin("pan", position(point))
    refresh()
  }
  window.addEventListener("pointerup", endNavigation, true)
  window.addEventListener("pointercancel", endNavigation, true)
  window.addEventListener("blur", () => {
    pointers.clear()
    controls.cancel()
    refresh()
  })
  new ResizeObserver(refresh).observe(canvas)
  window.addEventListener("resize", refresh)
  draw()
}

const setup = document.querySelector<HTMLElement>("#setup")
if (document.querySelector("#administration")) bindAdmin()
else if (setup) bindSetup(setup)
else if (!canvas) bindAccount()
else start().catch(error => {
  status.textContent = "Could not load CanvasKit. Reload to try again."
  console.error(error)
})
