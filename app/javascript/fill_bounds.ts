import { cubicPoint, cubicExtrema } from "@agasyanc/palka/bezier"
import { Matrix, Point, Rectangle } from "@agasyanc/palka/geometry"
import { roundedPath } from "./corners"
import type { Shape } from "./geometry"

// Project the actual cubic before finding extrema. Rotating a local AABB
// would introduce empty margins even for a circle.
export function fillBounds(shape:Shape,world:Matrix) {
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  const identity=world.is_identity()
  const map=(p:Point)=>identity ? p : world.transformPoint(p)
  function include(p:Point) {
    left=Math.min(left,p.x)
    top=Math.min(top,p.y)
    right=Math.max(right,p.x)
    bottom=Math.max(bottom,p.y)
  }
  for (const contour of shape.paths) {
    const {nodes,closed}=roundedPath(contour)
    for (let i=0;i<nodes.length;i++) {
      const a=nodes[i],b=nodes[i+1] ?? (closed ? nodes[0] : undefined)
      const p0=map(a.p)
      include(p0)
      if (!b || !a.right && !b.left) continue
      const p3=map(b.p)
      const curve={p0,p1:a.right ? map(a.p.add(a.right)) : p0,p2:b.left ? map(b.p.add(b.left)) : p3,p3}
      for (const t of cubicExtrema(curve,0)) include(cubicPoint(curve,t))
    }
  }
  if (right>left && bottom>top) return new Rectangle(left,top,right-left,bottom-top)
}
