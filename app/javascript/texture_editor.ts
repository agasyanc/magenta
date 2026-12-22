import { Matrix, Point } from "@agasyanc/palka/geometry"
import { Stroke } from "@agasyanc/palka/appearance"
import type { Canvas, CanvasKit, Image, Paint } from "canvaskit-wasm"
import { appearance, layers } from "./appearance"
import type { VectorObject } from "./document"
import { gradientFrame } from "./gradients"
import { dimensions, isTexture, textureMatrix } from "./texture"
import type { Drag } from "./selection"

export class TextureEditor {
  private focus?: {shape:string,layer:string}
  constructor(readonly image: (id:string) => Image, private refresh: () => void) {}

  get active() { return !!this.focus }
  selected(shape: VectorObject, layer: string) {
    return this.focus?.shape === shape.id && this.focus.layer === layer
  }
  select(shape: VectorObject, layer: string) {
    this.focus = { shape:shape.id,layer }
    this.refresh()
  }
  close() {
    this.focus = undefined
    this.refresh()
  }

  target(shapes: VectorObject[]) {
    const shape = shapes[0]
    if (!this.focus || shapes.length !== 1 || shape.id !== this.focus.shape) return
    const stack = appearance(shape)
    const layer = layers(stack).find(item => item.id === this.focus!.layer)
    if (!layer?.visible || !isTexture(layer.paint)) return
    const value = layer.paint
    const frame = gradientFrame(shape,layer instanceof Stroke ? layer.width : 1)
    const source = dimensions(this.image(value.asset))
    const matrix = textureMatrix(value,source,frame)
    const corners = [[0,0],[source.width,0],[source.width,source.height],[0,source.height]]
      .map(([x,y]) => matrix.transformPoint({x,y}))
    const origin = new Point(frame.x+frame.w/2,frame.y+frame.h/2)
    const center = corners[0].add(corners[2]).multiply(.5)
    const set = (world: Matrix) => {
      const transform = Matrix.translation(-origin.x,-origin.y).multiply(world)
        .translate(origin.x,origin.y).multiply(value.transform)
      if (transform.isInvertible) shape.appearance = stack.update(layer.id,{paint:value.with({transform})})
    }
    return {corners,center,frame,source,matrix,layer,set}
  }

  hit(target: Target, p: Point, z: number) {
    const {corners,matrix,source,frame} = target
    const {knob} = rotationHandle(target,z)
    if (p.distance(knob)*z < 10) return "rotate"
    const corner = corners.findIndex(q => p.distance(q)*z < 9)
    if (corner !== -1) return corner
    const local = matrix.inverted().transformPoint(p)
    if ((local.x >= 0 && local.y >= 0 && local.x <= source.width && local.y <= source.height) ||
      (p.x >= frame.x && p.x <= frame.x+frame.w && p.y >= frame.y && p.y <= frame.y+frame.h)) return "move"
  }

  down(target: Target,p: Point,z: number): Drag | undefined {
    const hit = this.hit(target,p,z)
    const {center,corners,set} = target
    if (hit === undefined) return
    if (hit === "move") return q => set(Matrix.translation(q.x-p.x,q.y-p.y))
    if (hit === "rotate") return (q,keys) => {
      let angle = q.subtract(center).angle()-p.subtract(center).angle()
      if (keys.shiftKey) {
        const base = corners[1].subtract(corners[0]).angle()
        angle = Math.round((angle+base)*12/Math.PI)*Math.PI/12-base
      }
      set(Matrix.translation(center.x,center.y).rotate(angle).translate(-center.x,-center.y))
    }
    return (q,keys) => {
      const anchor = keys.altKey ? center : corners[(hit+2)%4]
      const v = corners[hit].subtract(anchor)
      const scale = Math.max(.001,Math.min(1000,1+q.subtract(p).dot(v)/v.dot(v)))
      set(Matrix.translation(anchor.x,anchor.y).scale(scale,scale).translate(-anchor.x,-anchor.y))
    }
  }

  draw(target: Target,kit: CanvasKit,ctx: Canvas,paint: Paint,z: number) {
    const {corners,center} = target
    const {mid,knob} = rotationHandle(target,z)
    const accent = kit.Color(237,0,124)
    paint.setStyle(kit.PaintStyle.Stroke)
    for (const [width,color] of [[3,kit.WHITE],[1,accent]] as const) {
      paint.setColor(color)
      paint.setStrokeWidth(width/z)
      corners.forEach((p,i) => {
        const q = corners[(i+1)%4]
        ctx.drawLine(p.x,p.y,q.x,q.y,paint)
      })
      ctx.drawLine(mid.x,mid.y,knob.x,knob.y,paint)
    }
    paint.setStyle(kit.PaintStyle.Fill)
    for (const [size,color] of [[6,accent],[4.5,kit.WHITE]] as const) {
      paint.setColor(color)
      const r = size/z
      for (const p of corners) ctx.drawRect(kit.XYWHRect(p.x-r,p.y-r,2*r,2*r),paint)
      ctx.drawCircle(knob.x,knob.y,r,paint)
      ctx.drawCircle(center.x,center.y,r*.7,paint)
    }
  }
}

type Target = NonNullable<ReturnType<TextureEditor["target"]>>
function rotationHandle({corners,center}: Target,z: number) {
  const mid = corners[0].add(corners[1]).multiply(.5)
  return { mid,knob:mid.add(mid.subtract(center).normalize().multiply(28/z)) }
}
