import { rectanglePath, type Primitive } from "./primitives"
import { roundedPath } from "./corners"
import type { Animated } from "./animation"
import { newId, type ImageAsset } from "./document"
import type { Appearance } from "@agasyanc/palka/appearance"
import { decodeAppearance } from "./appearance"
import { affine } from "./knots"
import { Point } from "@agasyanc/palka/geometry"
import { fitCurveSegmentAdaptively, cubicPoint, newtonNearestT, splitCubic, douglasPeucker } from "@agasyanc/palka/bezier"
import type { CanvasKit } from "canvaskit-wasm"

export type Anchor = { id?: string, p: Point, radius?:number, smoothing?:number, left?: Point, right?: Point, free?: boolean }
export type Contour = { widths?:import("./width_profile").WidthPoint[], id?: string, nodes: Anchor[], closed: boolean }
export type Shape = Animated & { primitive?:Primitive, appearance?: Appearance, paths: Contour[], fill?: boolean, evenOdd?: boolean, width?: number, lastWidth?: number }
export const nodes = (shape: Shape) => shape.paths.flatMap(path => path.nodes)

export function box(a: Point, b: Point, ellipse: boolean, equal: boolean, centered: boolean): Contour {
  let { x, y } = b.subtract(a)
  if (equal) {
    const size = Math.max(Math.abs(x), Math.abs(y))
    x = Math.sign(x || 1) * size
    y = Math.sign(y || 1) * size
  }
  const corner = centered ? a.subtract(new Point(x, y)) : a
  const end = a.add(new Point(x, y))
  if (!ellipse) {
    const path=rectanglePath(end.x-corner.x,end.y-corner.y)
    for (const n of path.nodes) n.p=corner.add(new Point(n.p.x*Math.sign(x),n.p.y*Math.sign(y)))
    return path
  }
  const mid = corner.add(end).multiply(0.5)
  const dx = new Point((end.x - corner.x) * 0.2759575122467553, 0)
  const dy = new Point(0, (end.y - corner.y) * 0.2759575122467553)
  return { closed: true, nodes: [
    { p: new Point(mid.x, corner.y), left: dx.multiply(-1), right: dx },
    { p: new Point(end.x, mid.y), left: dy.multiply(-1), right: dy },
    { p: new Point(mid.x, end.y), left: dx, right: dx.multiply(-1) },
    { p: new Point(corner.x, mid.y), left: dy, right: dy.multiply(-1) }
  ] }
}

export function brush(points: Point[], zoom: number): Anchor[] {
  const samples = douglasPeucker(points, Math.min(14, 3 / zoom))
  if (samples.length < 3) return samples.map(p => ({ p }))
  const result: Anchor[] = [{ p: samples[0] }]
  for (const { bezier } of fitCurveSegmentAdaptively(samples, null, null, 2 / zoom, 10, 6)) {
    const { p0, p1, p2, p3 } = bezier
    result.at(-1)!.right = p1.subtract(p0)
    result.push({ p: p3, left: p2.subtract(p3) })
  }
  return result
}

const xy = (p: Point) => `${p.x} ${p.y}`
export function pathData(shape: Shape, project?:(p:Point)=>Point) {
  const coord=project ? (p:Point)=>xy(project(p)) : xy
  return shape.paths.map(path => {
    const {nodes,closed}=roundedPath(path)
    let d = "M" + coord(nodes[0].p)
    for (let i = 1; i < nodes.length + Number(closed); i++) {
      const a = nodes[i - 1], b = nodes[i % nodes.length]
      if (a.right || b.left) {
        d += "C" + coord(a.right ? a.p.add(a.right) : a.p) + " " +
          coord(b.left ? b.p.add(b.left) : b.p) + " " + coord(b.p)
      } else d += "L" + coord(b.p)
    }
    return d + (closed ? "Z" : "")
  }).join(" ")
}

// CanvasKit normalizes relative commands, shorthand curves and arcs.
export function decode(kit: CanvasKit, d: string, matrix = new DOMMatrix()): Contour[] {
  const path = kit.Path.MakeFromSVGString(d)
  if (!path) return []
  try {
    return decodeCommands(kit,path.toCmds(),matrix)
  } finally { path.delete() }
}

export function decodeCommands(kit:CanvasKit,data:Float32Array,matrix?:DOMMatrix) {
  const paths: Contour[] = []
  let i = 0
  function read() {
    const point={x:data[i++],y:data[i++]}
    const {x,y}=matrix ? matrix.transformPoint(point) : point
    if (!Number.isFinite(x + y)) throw Error("Invalid path")
    return new Point(x, y)
  }
  let list: Anchor[] = []
  while (i < data.length) {
    const verb = data[i++]
    if (verb === kit.MOVE_VERB) {
      list = [{ p: read() }]
      paths.push({ nodes: list, closed: false })
      continue
    }
    const last = list.at(-1)!
    if (verb === kit.CLOSE_VERB) {
      closeContour(paths.at(-1)!)
    } else if (verb === kit.LINE_VERB) list.push({ p: read() })
    else if (verb === kit.CUBIC_VERB) {
      last.right = read().subtract(last.p)
      const control = read(), p = read()
      list.push({ p, left: control.subtract(p) })
    } else if (verb === kit.QUAD_VERB || verb === kit.CONIC_VERB) {
      const control = read(), p = read()
      const weight = verb === kit.CONIC_VERB ? data[i++] : 1
      const factor = 4 * weight / (3 * (1 + weight))
      last.right = control.subtract(last.p).multiply(factor)
      list.push({ p, left: control.subtract(p).multiply(factor) })
    } else throw Error("Unknown path command")
  }
  inferSmooth(paths)
  return paths.filter(path => path.nodes.length > 0)
}

export function closeContour(path: Contour) {
  path.closed = true
  const list = path.nodes
  const last = list.at(-1)!
  if (list.length > 1 && last.p.equals(list[0].p)) {
    list[0].left = last.left
    list.pop()
  }
}

export function inferSmooth(paths: Contour[]) {
  for (const {nodes} of paths) for (const n of nodes) {
    if (n.left || n.right) n.free = !(n.left && n.right && n.left.normalize().dot(n.right.normalize()) < -0.995)
  }
}

function svgGeometry(el: Element) {
  const num = (key: string) => Number(el.getAttribute(key) ?? 0)
  switch (el.localName) {
    case "path": return el.getAttribute("d")
    case "line": return `M${num("x1")} ${num("y1")}L${num("x2")} ${num("y2")}`
    case "polyline":
    case "polygon": return "M" + el.getAttribute("points") + (el.localName === "polygon" ? "Z" : "")
    case "rect": {
      const x = num("x"), y = num("y"), w = num("width"), h = num("height")
      if (!(w>0 && h>0)) return
      return `M${x} ${y}h${w}v${h}h${-w}Z`
    }
    case "circle":
    case "ellipse": {
      const x = num("cx"), y = num("cy"), rx = num("r") || num("rx"), ry = num("r") || num("ry")
      if (!(rx>0 && ry>0)) return
      return pathData({ paths: [box(new Point(x-rx,y-ry),new Point(x+rx,y+ry),true,false,false)] })
    }
  }
}

export function parsePaste(kit: CanvasKit, text: string, center: Point, assets: ImageAsset[] = []): Shape[] {
  const result: Shape[] = []
  if (/^m/i.test(text)) {
    const paths = decode(kit, text)
    if (paths.length) result.push({ paths, fill: paths.some(p => p.closed) })
  } else {
    // Read geometry and embedded Magenta paints. Never mount clipboard markup.
    const doc = new DOMParser().parseFromString(text, "image/svg+xml")
    const resources = new Map<string,string>()
    for (const el of doc.querySelectorAll("defs image[data-magenta-asset]")) {
      const match = el.getAttribute("href")?.match(/^data:image\/(?:png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/)
      if (!match) continue
      const data = match[1]
      let asset = assets.find(item => item.data === data)
      if (!asset) { asset = { id:newId(),data }; assets.push(asset) }
      resources.set(el.getAttribute("data-magenta-asset")!,asset.id)
    }
    for (const el of doc.querySelectorAll("path[d],rect,circle,ellipse,line,polygon[points],polyline[points]")) {
      if (el.hasAttribute("data-magenta-layer") || el.closest("defs,clipPath,mask,symbol")) continue
      const d = el.getAttribute("data-magenta-path") ?? svgGeometry(el)
      if (!d || d.includes("NaN") || d.includes("Infinity")) continue
      let matrix = new DOMMatrix()
      for (let parent: Element | null = el; parent; parent = parent.parentElement) {
        if (!parent.hasAttribute("transform")) continue
        const proxy = document.createElementNS("http://www.w3.org/2000/svg", "g")
        proxy.setAttribute("transform", parent.getAttribute("transform")!)
        const transform = proxy.transform.baseVal.consolidate()
        if (transform) matrix.preMultiplySelf(transform.matrix)
      }
      const paths = decode(kit, d, matrix)
      const width = Number(el.getAttribute("stroke-width"))
      const stroke = el.getAttribute("data-magenta-open") !== "true" && Number.isFinite(width) && width > 0
      const data = el.getAttribute("data-magenta-appearance")
      let appearance: Appearance | undefined
      let fill = el.getAttribute("fill") !== "none" && paths.some(p => p.closed)
      let pathWidth = stroke ? width : undefined
      if (data) {
        try {
          const meta = JSON.parse(decodeURIComponent(data))
          for (const layer of meta.layers) if (layer.texture) {
            layer.texture.asset = resources.get(encodeURIComponent(layer.texture.asset))
          }
          appearance = decodeAppearance(meta.layers)
          fill = meta.fill === true
          pathWidth = Number.isFinite(meta.width) && meta.width > 0 ? meta.width : undefined
        }
        catch { /* Fall back to the SVG geometry for unrecognized metadata. */ }
      }
      if (paths.length) result.push({ paths, appearance, width: pathWidth, fill,
        evenOdd: el.getAttribute("fill-rule") === "evenodd" })
    }
  }
  const all = result.flatMap(nodes)
  if (!all.length) return []
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity
  for (const { p } of all) {
    x = Math.min(x, p.x)
    y = Math.min(y, p.y)
    right = Math.max(right, p.x)
    bottom = Math.max(bottom, p.y)
  }
  const delta = center.subtract(new Point((x + right) / 2, (y + bottom) / 2))
  for (const node of all) node.p = node.p.add(delta)
  return result
}

export function reverse(path: Contour, shape?: Shape) {
  if (shape?.tracks) {
    const ids = new Set(path.nodes.map(n=>n.id))
    const widths=new Set(path.widths?.map(p=>p.id))
    shape.tracks = shape.tracks.map(track=>{
      const [kind,id,side,axis] = track.path
      if (kind==="widthPoint" && widths.has(id)) {
        if (side==="at") return {...track,keys:track.keys.map(k=>({...k,value:1-Number(k.value)}))}
        return {...track,path:[kind,id,side==="left" ? "right" : "left"]}
      }
      if (kind!=="node" || !ids.has(id) || (side!=="left" && side!=="right")) return track
      return {...track,path:[kind,id,side==="left"?"right":"left",axis]}
    })
  }
  if (path.widths) path.widths=path.widths.map(({id,at,left,right})=>({
    id,at:path.closed && at===0 && path.widths?.at(-1)?.at!==1 ? 0 : 1-at,left:right,right:left
  })).sort((a,b)=>a.at-b.at)
  path.nodes.reverse()
  if (path.closed && path.nodes.length) path.nodes.unshift(path.nodes.pop()!)
  for (const n of path.nodes) [n.left, n.right] = [n.right, n.left]
}

// Split the actual curve at the projection, keeping both adjoining tangents.
export function segmentAt(path: Contour, p: Point, radius: number) {
  const list = path.nodes
  for (let i = 0; i < list.length - Number(!path.closed); i++) {
    const a = list[i], b = list[(i + 1) % list.length]
    // A cubic stays inside its control hull. Reject distant segments
    // before allocating Points or running the nearest-point solver.
    const x1=a.p.x+(a.right?.x ?? 0),y1=a.p.y+(a.right?.y ?? 0)
    const x2=b.p.x+(b.left?.x ?? 0),y2=b.p.y+(b.left?.y ?? 0)
    if (p.x+radius<Math.min(a.p.x,b.p.x,x1,x2) || p.x-radius>Math.max(a.p.x,b.p.x,x1,x2) ||
        p.y+radius<Math.min(a.p.y,b.p.y,y1,y2) || p.y-radius>Math.max(a.p.y,b.p.y,y1,y2)) continue
    const edge = b.p.subtract(a.p)
    const curved = a.right || b.left
    const curve = {
      p0: a.p, p1: a.right ? a.p.add(a.right) : a.p,
      p2: b.left ? b.p.add(b.left) : b.p, p3: b.p
    }
    let t = p.subtract(a.p).dot(edge) / edge.dot(edge)
    if (curved) {
      let best = Infinity
      for (let j = 0; j <= 20; j++) {
        const d = cubicPoint(curve, j / 20).distance(p)
        if (d < best) { best = d; t = j / 20 }
      }
      for (let k = 0; k < 5; k++) t = newtonNearestT(curve, p, t)
    }
    if (!(t > 0 && t < 1)) continue
    const node: Anchor = { p: curved ? cubicPoint(curve, t) : a.p.add(edge.multiply(t)) }
    if (node.p.distance(p) > radius) continue
    return { a, b, t, i, curve, curved, node, path }
  }
}

export function insertAt(path: Contour, p: Point, radius: number): Anchor | undefined {
  const match = segmentAt(path, p, radius)
  if (!match) return
  const { a, b, t, i, curve, curved, node } = match
  if (curved) {
    const [l, r] = splitCubic(curve, t)
    a.right = l.p1.subtract(a.p)
    node.left = l.p2.subtract(node.p)
    node.right = r.p1.subtract(node.p)
    b.left = r.p2.subtract(b.p)
  }
  path.nodes.splice(i + 1, 0, node)
  return node
}

export function transformNodes(list: Anchor[], code: string, backwards: boolean) {
  let x = Infinity, y = Infinity, r = -Infinity, b = -Infinity
  for (const {p} of list) {
    x = Math.min(x,p.x)
    y = Math.min(y,p.y)
    r = Math.max(r,p.x)
    b = Math.max(b,p.y)
  }
  const center = new Point((x+r)/2, (y+b)/2)
  function transform({ x, y }: Point) {
    if (code === "KeyV") return new Point(x, -y)
    if (code === "KeyH") return new Point(-x, y)
    return backwards ? new Point(y, -x) : new Point(-y, x)
  }
  affine(list, true)(center, transform)
}
