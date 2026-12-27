import { TransformGizmo } from "@agasyanc/palka/gizmo"
import { affine, handle, Handle } from "./knots"
import { resizeScale, type ResizeSnap } from "./resize"
import { Line, Point, Rectangle, SnapResolver } from "@agasyanc/palka/geometry"
import { cubicPoint } from "@agasyanc/palka/bezier"
import type { Anchor, Shape } from "./geometry"

export type Modifiers = Pick<KeyboardEvent, "shiftKey" | "altKey" | "ctrlKey" | "metaKey">
export type Drag = (p: Point, event: Modifiers) => void
export function bounds(points: Point[]) {
  let x = Infinity, y = Infinity, r = -Infinity, b = -Infinity
  for (const p of points) {
    x = Math.min(x, p.x)
    y = Math.min(y, p.y)
    r = Math.max(r, p.x)
    b = Math.max(b, p.y)
  }
  return new Rectangle(x, y, r - x, b - y)
}

export function references<T extends Shape>(shapes: T[], exclude = new Set<Anchor>(), view?: Rectangle,
  movement?:{project:(shape:T,p:Point)=>Point}) {
  const resolver = new SnapResolver()
  function register(p: Point) {
    if (!view || view.contains(p)) resolver.addPoint(p)
  }
  if (!movement && exclude.size > 1) {
    const box = bounds([...exclude].map(n => n.p))
    for (const point of [box.a, box.b, box.c, box.d, box.center]) register(point)
  }
  const handles = [...exclude].some(n => n instanceof Handle)
  for (const shape of shapes) {
    const add = (point:Point)=>register(movement ? movement.project(shape,point) : point)
    if (movement && shape.paths.length && !shape.paths.some(path=>path.nodes.some(n=>exclude.has(n)))) {
      const nodes=shape.paths.flatMap(path=>path.nodes.map(n=>movement.project(shape,n.p)))
      if (nodes.length) register(bounds(nodes).center)
    }
    for (const path of shape.paths) {
      path.nodes.forEach((a, i, list) => {
        if (exclude.has(a)) {
          const prev = list[i-1] ?? (path.closed ? list.at(-1) : undefined)
          const next = list[i+1] ?? (path.closed ? list[0] : undefined)
          for (const n of [!a.left && prev && !prev.right && prev, !a.right && next && !next.left && next]) {
            if (n && !exclude.has(n) && a.p.distance(n.p) > 0.001) resolver.addLine(n.p, a.p.subtract(n.p), undefined, a.p)
          }
          return
        }
        if (handles) for (const side of ["left", "right"] as const) {
          if (a[side] && !exclude.has(handle(a, side))) add(handle(a, side).p)
        }
        add(a.p)
        const b = list[i+1] ?? (path.closed ? list[0] : null)
        if (!b || exclude.has(b) || handles && (exclude.has(handle(a, "right")) || exclude.has(handle(b, "left")))) return
        add(cubicPoint({
          p0: a.p, p1: a.right ? a.p.add(a.right) : a.p,
          p2: b.left ? b.p.add(b.left) : b.p, p3: b.p
        }, 0.5))
      })
    }

  }
  return resolver
}

export function frame(list: Anchor[], zoom: number) {
  const box = bounds(list.map(n => n.p))
  return new TransformGizmo(box, { rotateOffset: 4 / zoom })
}

export function frameHit(list: Anchor[], start: Point, zoom: number) {
  if (list.length < 2) return
  const tolerance = 4 / zoom
  if (list.length === 2 && new Line(list[0].p, list[1].p).distance(start) < tolerance) {
    return { type: "body", axis: "center" } as const
  }
  return frame(list, zoom).hitTest({ point: start, tolerance, zoom })
}

export function frameDrag(list: Anchor[], start: Point, zoom: number, skew: boolean,
  snap?: ResizeSnap, preview?:(origin:Point,vector:(v:Point)=>Point,apply:()=>void)=>void): Drag | undefined {
  const grip = frameHit(list, start, zoom)
  if (!grip || grip.type === "body") return
  const box = frame(list, zoom).bounds
  const apply = affine(list, skew && grip.type !== "rotate")
  const pivot = grip.type === "rotate" ? new Point() : grip.pivot
  const anchor = box.position_at_magnet(pivot.multiply(-1))
  const fixed = box.position_at_magnet(pivot)
  return (p, keys) => {
    const delta = p.subtract(start)
    let origin = fixed
    let vector: (v: Point) => Point
    if (grip.type === "rotate") {
      origin = box.center
      const angle = p.subtract(origin).angle() - start.subtract(origin).angle()
      const theta = keys.shiftKey ? Math.round(angle / (Math.PI / 4)) * Math.PI / 4 : angle
      vector = v => v.rotate(theta)
    } else if (skew) {
      function shear(amount: number, span: number) {
        if (!span) return 0
        const step = Math.PI / 36
        const radians = Math.atan(amount / span)
        return Math.tan(Math.max(-17 * step, Math.min(17 * step, keys.shiftKey ? Math.round(radians / step) * step : radians)))
      }
      const sx = shear(delta.x, anchor.y - fixed.y), sy = shear(delta.y, anchor.x - fixed.x)
      vector = v => new Point(v.x + sx * v.y, v.y + sy * v.x)
    } else {
      const scale = resizeScale(box,pivot,delta,keys,6/zoom,snap)
      origin = scale.origin
      vector = v => v.multiply(scale.factor)
    }
    if (preview) preview(origin,vector,()=>apply(origin,vector))
    else apply(origin, vector)
  }
}

// Keep stationary copies at boundaries of each selected run. The selected
// anchors retain their identity, so the drag and undo use the same targets.
export function extrude(shapes: Shape[], selected: Set<Anchor>) {
  for (const shape of shapes) {
    if (shape.width) continue
    for (const path of shape.paths) {
      path.nodes = path.nodes.flatMap((n, i, list) => {
        if (!selected.has(n)) return [n]
        const left = list[i-1] ?? (path.closed ? list.at(-1) : undefined)
        const right = list[i+1] ?? (path.closed ? list[0] : undefined)
        const run = [n]
        if (left && !selected.has(left)) {
          run.unshift({ p: n.p, left: n.left, free: true })
          n.left = undefined
          n.free = true
        }
        if (right && !selected.has(right)) {
          run.push({ p: n.p, right: n.right, free: true })
          n.right = undefined
          n.free = true
        }
        return run
      })
    }
  }
}
