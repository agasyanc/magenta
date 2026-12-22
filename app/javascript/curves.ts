import { cubicPoint, cubicTangent, cubicExtrema, autoHandles } from "@agasyanc/palka/bezier"
import { Point } from "@agasyanc/palka/geometry"
import { type Anchor, type Contour, type Shape, type segmentAt } from "./geometry"
import { edgeKnots } from "./knots"
import { bounds } from "./selection"

export type Segment = NonNullable<ReturnType<typeof segmentAt>>

function curve(a: Anchor, b: Anchor) {
  return { p0: a.p, p1: a.right ? a.p.add(a.right) : a.p, p2: b.left ? b.p.add(b.left) : b.p, p3: b.p }
}

// Capture the original geometry once, including each contour's own center.
export function curvePull(shapes: Shape[], selected: Set<Anchor>, leader: Segment) {
  const edges: { a: Anchor, b: Anchor, right?: Point, left?: Point, normal: Point, quadrant: Point }[] = []
  for (const shape of shapes) for (const path of shape.paths) {
    const points = path.nodes.map(n => n.p)
    const candidates = []
    let area = 0
    for (const [i, a] of path.nodes.entries()) {
      const b = path.nodes[i+1] ?? (path.closed ? path.nodes[0] : undefined)
      if (!b) continue
      area += a.p.x * b.p.y - a.p.y * b.p.x
      if (!a.right && !b.left) continue
      const c = curve(a, b)
      for (const t of cubicExtrema(c)) points.push(cubicPoint(c, t))
      if (edgeKnots(a,b).every(n => selected.has(n))) candidates.push({ a, b, c })
    }
    const center = bounds(points).center
    for (const { a, b, c } of candidates) {
      const tangent = cubicTangent(c, leader.t) ?? new Point()
      const normal = new Point(-tangent.y, tangent.x)
      const bulge = c.p1.add(c.p2).subtract(c.p0).subtract(c.p3).dot(normal)
      const sign = Math.abs(bulge) > 0.04 * c.p0.distance(c.p3) ? Math.sign(bulge) : area >= 0 ? -1 : 1
      const offset = cubicPoint(c, 0.5).subtract(center)
      edges.push({ a, b, right: a.right, left: b.left, normal: normal.multiply(sign),
        quadrant: new Point(offset.x < 0 ? -1 : 1, offset.y < 0 ? -1 : 1) })
    }
  }
  const source = edges.find(edge => edge.a === leader.a && edge.b === leader.b)
  if (!source) return
  return {
    count: edges.length,
    apply(delta: Point, shift: boolean) {
      for (const edge of edges) {
        const d = shift && edges.length > 1 ? edge.normal.multiply(delta.dot(source.normal))
          : delta.multiply(edge.quadrant).multiply(source.quadrant)
        if (edge.right?.length()) edge.a.right = edge.right.add(d.projectOn(edge.right).multiply(2 * (1 - leader.t)))
        if (edge.left?.length()) edge.b.left = edge.left.add(d.projectOn(edge.left).multiply(2 * leader.t))
      }
    }
  }
}

export function toggleSmooth(path: Contour, n: Anchor) {
  const index = path.nodes.indexOf(n), count = path.nodes.length
  const prev = path.nodes[index-1] ?? (path.closed ? path.nodes.at(-1) : undefined)
  const next = path.nodes[index+1] ?? (path.closed ? path.nodes[0] : undefined)
  n.free = !(n.free ?? (!n.left && !n.right))
  if (n.free || (!n.left && !n.right)) return
  if (n.left && n.right) {
    const fallback = autoHandles(prev?.p ?? null, n.p, next?.p ?? null)
    let tangent = n.right.normalize().subtract(n.left.normalize())
    if (tangent.length() < 0.001 || !n.left.length() || !n.right.length()) {
      tangent = fallback.outgoing.length() ? fallback.outgoing : fallback.incoming.multiply(-1)
    }
    const axis = tangent.length() ? tangent.normalize() : new Point(1,0)
    n.left = axis.multiply(-(n.left.length() || fallback.incoming.length() || 50))
    n.right = axis.multiply(n.right.length() || fallback.outgoing.length() || 50)
  } else {
    const side = n.left ? "left" : "right"
    const neighbour = n.left ? next ?? prev : prev ?? next
    if (!neighbour) return
    const direction = n.p.subtract(neighbour.p)
    n[side] = direction.normalize().multiply(n[side]!.length() || direction.length() / 3)
  }
}
