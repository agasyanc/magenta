import type { Point, Rectangle } from "@agasyanc/palka/geometry"
import type { Canvas, CanvasKit, Paint, TypefaceFontProvider } from "canvaskit-wasm"

type Axis = "x" | "y"
type Interval = { lo:number, hi:number, top:number, bottom:number }
export type Measure = { angle?:number, axis:Axis, cross:number, gaps:[number,number][] }
type Match = { offset:number, measure:Measure }

function interval(box:Rectangle,axis:Axis):Interval {
  return axis==="x" ? {lo:box.left,hi:box.right,top:box.top,bottom:box.bottom}
    : {lo:box.top,hi:box.bottom,top:box.left,bottom:box.right}
}

// Only adjacent objects sharing a strip through the selection form a row.
// Find immediate neighbors in linear time, without enumerating box pairs.
export function spacing(box:Rectangle, stationary:Rectangle[]) {
  const rows = {x:stationary.map(b=>interval(b,"x")),y:stationary.map(b=>interval(b,"y"))}
  function match(axis:Axis, delta:Point, tolerance:number, edge=0, centered=false):Match | undefined {
    const source = interval(box,axis)
    const cross = edge ? 0 : delta[axis==="x" ? "y" : "x"]
    const loSpeed = edge===1 ? (centered ? -1 : 0) : 1
    const hiSpeed = edge===-1 ? (centered ? -1 : 0) : 1
    const current = {lo:source.lo+delta[axis]*loSpeed,hi:source.hi+delta[axis]*hiSpeed,
      top:source.top+cross,bottom:source.bottom+cross}
    if (current.hi<=current.lo) return
    function neighbor(from:Interval, before:boolean) {
      let best:Interval | undefined
      for (const other of rows[axis]) {
        if (other===from || other.top>=Math.min(from.bottom,current.bottom) || other.bottom<=Math.max(from.top,current.top)) continue
        if (before ? other.hi<=from.lo && (!best || other.hi>best.hi)
                   : other.lo>=from.hi && (!best || other.lo<best.lo)) best=other
      }
      return best
    }
    const left=neighbor(current,true), right=neighbor(current,false)
    let best:Match | undefined
    function consider(a:Interval,b:Interval,c:Interval,offset:number) {
      if (Math.abs(offset)>tolerance || (best && Math.abs(offset)>=Math.abs(best.offset))) return
      const top=Math.max(a.top,b.top,c.top), bottom=Math.min(a.bottom,b.bottom,c.bottom)
      if (bottom<=top) return
      const next={lo:current.lo+loSpeed*offset,hi:current.hi+hiSpeed*offset}
      if (next.hi<=next.lo || (left && next.lo<=left.hi) || (right && next.hi>=right.lo)) return
      const first=a===current ? next : a, middle=b===current ? next : b, last=c===current ? next : c
      if (middle.lo-first.hi<1e-6) return
      best={offset,measure:{axis,cross:(top+bottom)/2,gaps:[[first.hi,middle.lo],[middle.hi,last.lo]]}}
    }
    if (left && right && loSpeed+hiSpeed)
      consider(left,current,right,(right.lo-current.hi-(current.lo-left.hi))/(loSpeed+hiSpeed))
    if (left && loSpeed) {
      const prev=neighbor(left,true)
      if (prev) consider(prev,left,current,(left.lo-prev.hi-(current.lo-left.hi))/loSpeed)
    }
    if (right && hiSpeed) {
      const next=neighbor(right,false)
      if (next) consider(current,right,next,(right.lo-current.hi-(next.lo-right.hi))/hiSpeed)
    }
    return best
  }
  return {box,match}
}
export type Spacing = ReturnType<typeof spacing>

export function drawMeasures(kit:CanvasKit,ctx:Canvas,paint:Paint,fonts:TypefaceFontProvider|undefined,
  measures:Measure[],zoom:number) {
  ctx.save()
  ctx.scale(1/zoom,1/zoom)
  paint.setStrokeWidth(1)
  const badges:{x:number,y:number,width:number}[]=[]
  for (const {axis,cross,gaps,angle=0} of measures) {
    const horizontal=axis==="x"
    const at=cross*zoom
    const [a,b]=gaps[0]
    const style=new kit.ParagraphStyle({textStyle:new kit.TextStyle({fontFamilies:["Inter"],fontSize:11,color:kit.WHITE})})
    const builder=fonts && kit.ParagraphBuilder.MakeFromFontProvider(style,fonts)
    builder?.addText(String(Number((b-a).toFixed(2))))
    const label=builder?.build()
    builder?.delete()
    label?.layout(300)
    const width=Math.ceil(label?.getMaxIntrinsicWidth() ?? 0)+10
    const separation=gaps.length>1 ? (gaps[1][0]-gaps[0][0])*zoom : Infinity
    const stagger=separation<(horizontal ? width+4 : 22)
    for (const [i,[start,end]] of gaps.entries()) {
      const from=start*zoom,to=end*zoom,mid=(from+to)/2
      ctx.save()
      if (angle) ctx.rotate(angle*180/Math.PI,0,0)
      paint.setStyle(kit.PaintStyle.Stroke)
      if (horizontal) ctx.drawLine(from,at,to,at,paint)
      else ctx.drawLine(at,from,at,to,paint)
      for (const pos of [from,to]) {
        if (horizontal) ctx.drawLine(pos,at-4,pos,at+4,paint)
        else ctx.drawLine(at-4,pos,at+4,pos,paint)
      }
      ctx.restore()
      if (!label) continue
      const flip=stagger && i===1
      const cx=horizontal ? mid : at, cy=horizontal ? at : mid
      const mx=cx*Math.cos(angle)-cy*Math.sin(angle), my=cx*Math.sin(angle)+cy*Math.cos(angle)
      const alongX=horizontal === (Math.abs(Math.cos(angle))>=Math.SQRT1_2)
      const x=mx+(alongX ? -width/2 : flip ? -width-7 : 7)
      let y=my+(alongX ? (flip ? 6 : -24) : -9)
      const collides=()=>badges.some(b=>x<b.x+b.width+3 && x+width+3>b.x && Math.abs(y-b.y)<21)
      if (collides() && alongX) y=my+(flip ? -24 : 6)
      while (collides()) y+=21
      badges.push({x,y,width})
      paint.setStyle(kit.PaintStyle.Fill)
      ctx.drawRRect(kit.RRectXY(kit.XYWHRect(x,y,width,18),4,4),paint)
      ctx.drawParagraph(label,x+5,y+(18-label.getHeight())/2)
    }
    label?.delete()
  }
  ctx.restore()
  paint.setStyle(kit.PaintStyle.Stroke)
  paint.setStrokeWidth(1/zoom)
}
