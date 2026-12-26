import { WidthTool, widthGesture, type AddedWidth } from "./width_tool"
import { effectOverlay, type EffectGrip } from "./effect_overlay"
import { effectFields } from "./vector_effects"
import { basisOf, grips, local, clampParameter, generate } from "./primitives"
import { movementSnap, type Guides } from "./movement"
import { motionOverlay, type MotionHost } from "./motion_overlay"
import { textBoxGesture, type Typography } from "./animated_text"
import { inspectDistances } from "./distances"
import { selectedPoints, drawPoints, pointGesture, pointHit, type RecordedChange } from "./auto_points"
import { resizeScale, type ResizeSnap } from "./resize"
import { Matrix, Point, snapDirection } from "@agasyanc/palka/geometry"
import { TransformGizmo, type TransformHit } from "@agasyanc/palka/gizmo"
import type { Camera } from "@agasyanc/palka/camera"
import type { Canvas, CanvasKit, Paint } from "canvaskit-wasm"
import { initialPose, type AnimationTrack, type Pose } from "./animation"
import { contains, extent, type Item } from "./frames"
import { bounds, type Modifiers } from "./selection"
import { blockHit } from "./images"
import { pathData, segmentAt, type Anchor } from "./geometry"

const channels = ["rotation","scaleX","scaleY","x","y"] as const
type Channel = typeof channels[number]
type Changes = Partial<Pick<Pose,Channel>>

// A new channel starts at its sampled base value. Existing keys retain easing.
export function recordChanges(tracks: AnimationTrack[], time: number, changes: RecordedChange[]) {
  const next = structuredClone(tracks)
  const index = new Map(next.map(t=>[JSON.stringify(t.path),t]))
  for (const {path,value,initial} of changes) {
    let track = index.get(JSON.stringify(path))
    if (!track) {
      track = {path,keys:[]}
      if (time > 0) track.keys.push({time:0,value:initial})
      next.push(track)
      index.set(JSON.stringify(path),track)
    }
    const key = track.keys.find(k => Math.abs(k.time-time) < 1e-9)
    if (key) key.value = value
    else track.keys.push({time,value})
  }
  return next
}

type Target = {
  item: Item, baseCenter:Point, pose: Pose, heading:number, parent: Matrix, matrix: Matrix, axes: Matrix,
  gizmo: TransformGizmo, handle: Point, clip?: (point:Point) => boolean
}
type Selection = {width?:boolean, members?:ReadonlySet<string>, motion?:MotionHost, id:string, time:number, select:(id:string, path?:string[])=>void}

type Align = (delta:Point,keys:Modifiers)=>Point
function transform(target: Target, hit: TransformHit, start: Point, zoom: number, align:Align, snap?:ResizeSnap) {
  const {pose, parent, axes, gizmo} = target
  const local = axes.inverted(), origin = local.transformPoint(start)
  let previous = origin.angle(), angle = 0
  return (point: Point, keys: Modifiers): Changes => {
    const cursor = local.transformPoint(point)
    if (hit.type === "body") {
      const inverse = parent.inverted()
      const raw = inverse.transformPoint(point).subtract(inverse.transformPoint(start))
      const d = align(keys.shiftKey ? snapDirection(raw,Math.PI/4) : raw,keys)
      return {x:pose.x+d.x,y:pose.y+d.y}
    }
    if (hit.type === "rotate") {
      const delta = cursor.angle()-previous
      angle += Math.atan2(Math.sin(delta),Math.cos(delta))
      previous = cursor.angle()
      return {rotation:pose.rotation+(keys.shiftKey ? Math.round(angle/(Math.PI/4))*Math.PI/4 : angle)}
    }
    const {factor,origin:fixed} = resizeScale(gizmo.bounds,hit.pivot,cursor.subtract(origin),keys,2/zoom,snap)
    // The gizmo is in rotated, pivot-relative coordinates. Compensate for
    // scaling about the opposite grip instead of the animation pivot.
    const delta = fixed.subtract(fixed.multiply(factor)).rotate(pose.rotation)
    return {scaleX:pose.scaleX*factor.x,scaleY:pose.scaleY*factor.y,
      x:pose.x+delta.x,y:pose.y+delta.y}
  }
}

export function autoKeyController(kit:CanvasKit, camera:Camera, canvas:HTMLCanvasElement,
  refresh:()=>void, commit:(id:string,time:number,changes:RecordedChange[],added?:AddedWidth)=>void, typography?:Typography) {
  let selection: Selection | undefined
  const widthTool=new WidthTool()
  let overlay:ReturnType<typeof motionOverlay>
  const targets = new Map<string,Target>()
  let selected = new Set<string>()
  let guides:Guides = {}
  let whole = false
  let ownerId: string | undefined
  let draft: {id:string, changes:Changes, geometry?:Item, points?:ReturnType<typeof pointGesture>, text?:ReturnType<typeof textBoxGesture>} | undefined
  let cancel: (()=>void) | undefined
  const world = (e:PointerEvent) => camera.toWorld(e.clientX,e.clientY)

  function configure(next?: Selection) {
    if (next?.width!==selection?.width || next?.time !== selection?.time || next?.id !== selection?.id || !!next?.motion !== !!selection?.motion) cancel?.()
    if (next?.id !== ownerId) {
      selected.clear()
      whole = false
      ownerId = next?.id
    }
    selection = next
    if (!next) {
      targets.clear()
      canvas.style.removeProperty?.("--auto-cursor")
    }
  }
  function collect(item:Item, pose:Pose, pivot:Point,baseCenter:Point,heading:number) {
    if (!selection) return
    const ancestor = item.parentId ? targets.get(item.parentId) : undefined
    const parent = ancestor?.matrix ?? new Matrix()
    const axes = parent.translate(pivot.x+pose.x,pivot.y+pose.y).rotate(pose.rotation)
    const stretch = new Matrix(pose.scaleX,0,pose.shear,pose.scaleY).translate(-pivot.x,-pivot.y)
    const matrix = axes.multiply(stretch)
    const textAxes = item.type==="text" ? matrix.translate(item.center.x,item.center.y).rotate(item.rotation) : undefined
    const rect = item.type==="text" ? bounds([new Point(-item.width/2,-item.height/2),new Point(item.width/2,item.height/2)]) :
      bounds(extent(item).map(p=>stretch.transformPoint(p)))
    const gizmo = new TransformGizmo(rect,{rotateOffset:6/camera.zoom})
    const handle = new Point(rect.center.x,rect.y-23/camera.zoom)
    const clip = ancestor && ((p:Point) => {
      if (ancestor.clip && !ancestor.clip(p)) return false
      return ancestor.item.type !== "frame" || !ancestor.item.clip ||
        (parent.isInvertible && contains(ancestor.item,parent.inverted().transformPoint(p)))
    })
    targets.set(item.id,{item,baseCenter,pose,heading,parent,matrix,axes:textAxes ?? axes,gizmo,handle,clip})
  }
  let groups:Map<string|undefined,Item[]>|undefined
  let meshPoint:{id:string,index:number}|undefined
  let hiddenMesh:string|undefined
  function effectHandles(target:Target) {
    if (target.item.id===hiddenMesh) return
    return effectOverlay(target.item,groups?.get(target.item.id),camera.zoom,target.matrix,meshPoint?.id===target.item.id ? meshPoint.index : undefined)
  }
  function shapeHandles(target:Target) {
    const {item,matrix}=target
    if (item.type!=="vector" || !item.primitive || !matrix.isInvertible) return []
    const basis=basisOf(item)
    if (!basis || !basis.x.length() || !basis.y.length()) return []
    const inverse=matrix.inverted()
    return grips(item.primitive,basis,camera.zoom).map(h=>({
      key:h.key,point:matrix.transformPoint(h.p),value:(p:Point)=>h.value(local(basis,inverse.transformPoint(p))),
      basis,source:item
    }))
  }
  function pickWidth(p:Point) {
    if (!selection) return
    const entries=[...targets.values()].reverse()
    const active=targets.get(selection.id)
    if (active) {entries.splice(entries.indexOf(active),1);entries.unshift(active)}
    for (const target of entries) {
      const {matrix,item,clip}=target
      if (item.type!=="vector" || !matrix.isInvertible || clip && !clip(p) ||
          selection.members && !selection.members.has(item.id)) continue
      const width=widthGesture(widthTool,item,matrix.inverted().transformPoint(p),
        camera.zoom*Math.sqrt(Math.abs(matrix.determinant)),target===active)
      if (width) return {target,width}
    }
  }
  type Pick = {target:Target,effect:EffectGrip} | {target:Target,param:ReturnType<typeof shapeHandles>[number]} | {target:Target,hit:TransformHit} | {target:Target,knot:Anchor | NonNullable<ReturnType<typeof segmentAt>>}
  function pick(p:Point, shift:boolean, inspect=false): Pick | undefined {
    if (!selection) return
    const current = targets.get(selection.id)
    const zoom = camera.zoom
    const overlay=current && !inspect && (!current.clip || current.clip(p)) ? effectHandles(current) : undefined
    const handle=overlay?.hit(p,false)
    if (current && handle) return {target:current,effect:handle}
    if (current && !inspect && !shift && (!current.clip || current.clip(p))) {
      const param=shapeHandles(current).find(h=>h.point.distance(p)*zoom<=6)
      if (param) return {target:current,param}
    }
    // As in Move, a whole-object selection owns its bounding box. Shift
    // reaches the underlying geometry when a grip and a knot coincide.
    if (!inspect && current?.axes.isInvertible && (current.item.type !== "vector" || (whole && !shift))) {
      const {gizmo,handle,axes} = current
      if (axes.transformPoint(handle).distance(p) <= 7/zoom)
        return {target:current,hit:{type:"rotate",axis:"ne",position:handle,corner:gizmo.corners[1].position}}
      const hit = gizmo.hitTest({point:axes.inverted().transformPoint(p),tolerance:5/zoom,zoom})
      if (hit && hit.type !== "body") return {target:current,hit}
    }
    const axis=overlay?.hit(p)
    if (current && axis) return {target:current,effect:axis}
    for (const target of [...targets.values()].reverse()) {
      if (selection.members && !selection.members.has(target.item.id)) continue
      if (!target.matrix.isInvertible || target.clip && !target.clip(p)) continue
      const point = target.matrix.inverted().transformPoint(p)
      const {item} = target
      if (item.type === "vector") {
        if (!target.gizmo.bounds.contains(target.axes.inverted().transformPoint(p),7/zoom)) continue
        const knot = pointHit(item,target.matrix,p,zoom)
        if (knot) return {target,knot}
        for (const contour of item.paths) {
          const edge = segmentAt(contour,point,4/zoom)
          if (edge?.a.id && edge.b.id) return {target,knot:edge}
        }
        const path = kit.Path.MakeFromSVGString(pathData(item))
        if (item.evenOdd) path?.setFillType(kit.FillType.EvenOdd)
        const inside = path?.contains(point.x,point.y)
        path?.delete()
        if (!inside) continue
      } else if (!blockHit(item,point,zoom,false)) continue
      return {target,hit:{type:"body",axis:"center"}}
    }
  }

  function draw(ctx:Canvas, paint:Paint) {
    if (selection?.width) {
      const target=targets.get(draft?.id ?? selection.id)
      if (target?.item.type==="vector" && target.matrix.isInvertible) {
        const {a,b,c,d,tx,ty,determinant}=target.matrix
        ctx.save()
        ctx.concat([a,c,tx,b,d,ty,0,0,1])
        widthTool.draw(kit,ctx,paint,camera.zoom*Math.sqrt(Math.abs(determinant)),target.item,[])
        ctx.restore()
      }
      return
    }
    drawSelection(ctx,paint)
    const selectedTarget=selection && targets.get(selection.id)
    if (selectedTarget) effectHandles(selectedTarget)?.draw(kit,ctx,paint)
    const target = selection?.motion && targets.get(selection.id)
    overlay = target?.item.tracks && selection ? motionOverlay(target.item.tracks,selection.time,
      target.parent.translate(target.baseCenter.x,target.baseCenter.y),camera.zoom) : undefined
    overlay?.draw(kit,ctx,paint)
  }
  function drawSelection(ctx:Canvas, paint:Paint) {
    const target = targets.get(draft?.id ?? selection?.id ?? "")
    if (!selection) return
    const showFrame = draft ? !draft.points : whole
    const empty = new Set<string>()
    for (const entry of targets.values()) {
      if (selection.members && !selection.members.has(entry.item.id)) continue
      if (entry.item.type !== "vector" || (entry.item.parentId && entry !== target)) continue
      drawPoints(kit,ctx,paint,entry.item,entry.matrix,camera.zoom,
        entry === target ? draft?.points?.group ?? selected : empty)
    }
    if (target) for (const {point} of shapeHandles(target)) {
      paint.setStyle(kit.PaintStyle.Fill)
      paint.setColor(kit.Color(237,0,124))
      ctx.drawCircle(point.x,point.y,5/camera.zoom,paint)
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setStrokeWidth(1.5/camera.zoom)
      paint.setColor(kit.WHITE)
      ctx.drawCircle(point.x,point.y,5/camera.zoom,paint)
    }
    if (!target || !target.axes.isInvertible || (target.item.type === "vector" && !showFrame)) return
    const {axes,gizmo,handle} = target
    const size = 1/camera.zoom
    const points = gizmo.corners.map(c=>axes.transformPoint(c.position))
    const color = kit.Color(237,0,124)
    paint.setColor(color)
    paint.setStyle(kit.PaintStyle.Stroke)
    paint.setStrokeWidth(size)
    function line(a:Point,b:Point) { ctx.drawLine(a.x,a.y,b.x,b.y,paint) }
    points.forEach((p,i)=>line(p,points[(i+1)%points.length]))
    const top = axes.transformPoint(new Point(handle.x,gizmo.bounds.y))
    const knob = axes.transformPoint(handle)
    line(top,knob)
    for (const grip of [...gizmo.corners,...gizmo.sides]) {
      const p = axes.transformPoint(grip.position)
      const rect = kit.XYWHRect(p.x-3*size,p.y-3*size,6*size,6*size)
      paint.setStyle(kit.PaintStyle.Fill)
      paint.setColor(kit.WHITE)
      ctx.drawRect(rect,paint)
      paint.setStyle(kit.PaintStyle.Stroke)
      paint.setColor(color)
      ctx.drawRect(rect,paint)
    }
    paint.setStyle(kit.PaintStyle.Fill)
    ctx.drawCircle(knob.x,knob.y,4*size,paint)
  }
  function down(e:PointerEvent) {
    if (cancel) return true
    if (!selection || e.button !== 0 || !e.isPrimary || e.ctrlKey || e.metaKey || e.pointerType === "touch") return false
    if (!selection.width && selection.motion && overlay) {
      cancel = overlay.begin(e,canvas,world,selection.motion,()=>{cancel=undefined})
      if (cancel) return true
    }
    const start = world(e)
    const picked = selection.width ? pickWidth(start) : pick(start,e.shiftKey)
    if (!picked) {
      selected.clear()
      whole = false
      refresh()
      return false
    }
    const width="width" in picked ? picked.width : undefined
    const effect="effect" in picked ? picked.effect : undefined
    if (effect?.index!==undefined) meshPoint={id:picked.target.item.id,index:effect.index}
    let effectChanges:RecordedChange[]=[]
    const param="param" in picked ? picked.param : undefined
    let parameterChange:RecordedChange|undefined
    const {target} = picked
    const {time,select} = selection
    const {id} = target.item
    const {pose} = target
    const points = "knot" in picked && target.item.type === "vector" ?
      pointGesture(target.item,target.matrix,picked.knot,start,id === ownerId ? selected : new Set(),e,camera.zoom) : undefined
    const text = typography && target.item.type==="text" && "hit" in picked &&
      (picked.hit.type==="side" || picked.hit.type==="corner" && target.item.fixedHeight!==undefined) ?
      textBoxGesture(typography,{...target.item},target.matrix,start,picked.hit.axis,target.baseCenter) : undefined
    const movement = width || effect || "hit" in picked && picked.hit.type==="rotate" ? undefined : movementSnap(
      [...targets.values()].map(entry=>entry.item),[target.item],new Set(),
      camera.visibleRect(canvas.clientWidth,canvas.clientHeight),
      (item,p)=>targets.get(item.id)!.matrix.transformPoint(p),points?.sources
    )
    const snap: ResizeSnap | undefined = movement && {resolver:movement.resolver,gaps:movement.gaps,axes:target.axes,zoom:camera.zoom,show:next=>{ guides=next }}
    // Key values are relative to the parent (or the animated path for a
    // knot). Align in world space before converting the correction back.
    const axes = points ? target.matrix : target.parent
    const align:Align = (delta,keys)=>{
      if (!movement) return delta
      const origin = axes.transformPoint(Point.zero())
      const worldDelta = axes.transformPoint(delta).subtract(origin)
      const result = movement.snap(worldDelta,keys,camera.zoom)
      guides = result.guides
      return result.delta.equals(worldDelta) ? delta : axes.inverted().transformPoint(origin.add(result.delta))
    }
    const change = "hit" in picked ? transform(target,picked.hit,start,camera.zoom,align,snap) : undefined
    const listeners = new AbortController()
    const options = {signal:listeners.signal,capture:true}
    e.preventDefault()
    canvas.focus({preventScroll:true})
    canvas.setPointerCapture(e.pointerId)
    draft = {id,changes:{},points,text,geometry:width?.shape}
    refresh()
    let last = start
    function move(event:PointerEvent) {
      if (!draft || event.pointerId !== e.pointerId) return
      const point = world(event)
      if (point.equals(last)) return
      last = point
      if (width) {
        width.move(target.matrix.inverted().transformPoint(point),event)
        refresh()
        return
      }
      if (effect && target.item.type==="group" && target.item.vectorEffect) {
        const original=target.item.vectorEffect
        const value=effect.move(point,event.shiftKey,event.altKey)
        draft.geometry={...target.item,vectorEffect:value}
        effectChanges=effectFields(original).flatMap(key=>original[key]===value[key] ? [] :
          [{path:["vectorEffect",key],initial:original[key] ?? 0,value:value[key] ?? 0}])
        refresh()
        return
      }
      if (param) {
        const {key,source,basis}=param
        const original=source.primitive!
        const value=clampParameter(key,param.value(point))
        if (!Number.isFinite(value)) return
        const spec={...original,[key]:value}
        draft.geometry={...source,primitive:spec,paths:generate(spec,basis,source.paths)}
        parameterChange=value===original[key] ? undefined : {path:["primitive",key],initial:original[key]!,value}
        refresh()
        return
      }
      if (points || text) {
        points?.move(point,event,align)
        text?.move(point,event,snap)
        refresh()
        return
      }
      const changes = change!(point,event)
      for (const key of channels) {
        const value = changes[key]
        if (value !== undefined && Math.abs(value-pose[key]) < 1e-9) delete changes[key]
      }
      draft.changes = changes
      refresh()
    }
    function finish() {
      listeners.abort()
      guides = {}
      cancel = draft = undefined
      if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
      refresh()
    }
    cancel = finish
    window.addEventListener("pointermove",move,options)
    window.addEventListener("pointerup",event=>{
      if (event.pointerId !== e.pointerId) return
      move(event)
      const changes = draft!.changes
      finish()
      ownerId = id
      whole = !points
      if (width) {
        selected.clear()
        const result=width.changes()
        if (result.length || width.added) commit(id,time,result,width.added)
        select(id,result[0]?.path ?? width.path)
      } else if (effect) {
        selected.clear()
        if (effectChanges.length) commit(id,time,effectChanges)
        select(id,effectChanges[0]?.path)
      } else if (param) {
        selected.clear()
        if (parameterChange) commit(id,time,[parameterChange])
        select(id,["primitive",param.key])
      } else if (text) {
        const result = text.changes()
        if (result.length) commit(id,time,result)
        select(id,result[0]?.path)
      } else if (points) {
        selected = points.finish()
        const {result,path} = points.changes()
        if (result.length) commit(id,time,result)
        select(id,path)
      } else {
        selected.clear()
        // The gizmo previews the composed angle. Only key the manual offset.
        if (changes.rotation!==undefined) changes.rotation -= target.heading
        const result = channels.flatMap(name=>changes[name] === undefined ? [] :
          [{path:["transform",name],initial:initialPose[name],value:changes[name]}])
        if (result.length) commit(id,time,result)
        select(id,result[0]?.path)
      }
    },options)
    window.addEventListener("pointercancel",event=>{
      if (event.pointerId === e.pointerId) finish()
    },options)
    window.addEventListener("blur",finish,options)
    window.addEventListener("keydown",event=>{
      if (event.code === "Escape") finish()
      event.preventDefault()
      event.stopImmediatePropagation()
    },options)
    return true
  }
  canvas.addEventListener("pointermove",e=>{
    if (!selection || draft) return
    if (selection.width) {
      canvas.style.setProperty?.("--auto-cursor","crosshair")
      return
    }
    if (selection.motion && overlay?.hit(world(e))) {
      canvas.style.setProperty?.("--auto-cursor","move")
      return
    }
    const picked = pick(world(e),e.shiftKey)
    const hit = picked && ("hit" in picked ? picked.hit : {type:"body"} as const)
    const cursor = picked && "effect" in picked ? picked.effect.cursor : !hit ? "grab" : hit.type === "body" ? "move" : hit.type === "rotate" ? "crosshair" :
      hit.axis === "n" || hit.axis === "s" ? "ns-resize" : hit.axis === "e" || hit.axis === "w" ? "ew-resize" :
      hit.axis === "nw" || hit.axis === "se" ? "nwse-resize" : "nesw-resize"
    canvas.style.setProperty?.("--auto-cursor",cursor)
  })
  function inspect(p:Point) {
    if (!selection || draft) return
    const source=targets.get(selection.id)
    const hit=pick(p,false,true)?.target.item
    if (!source || !hit) return
    const {item,matrix}=source
    const points=item.type==="vector" && !whole && selected.size ? selectedPoints(item,selected) : extent(item)
    return inspectDistances([...targets.values()].map(t=>t.item),[item],points.map(q=>matrix.transformPoint(q)),
      hit,(other,q)=>targets.get(other.id)!.matrix.transformPoint(q))
  }
  return { configure, down, collect, draw, inspect, guides:()=>guides,
    active:()=>!!selection,
    selection:()=>selection,
    matrix:()=>selection && targets.get(selection.id)?.matrix,
    begin:(children?:Map<string|undefined,Item[]>,hidden?:string)=>{hiddenMesh=hidden;groups=children;targets.clear(); overlay=undefined},
    preview:(item:Item)=>draft?.id === item.id ? draft.geometry ?? draft.points?.shape ?? draft.text?.item ?? item : item,
    changes:(id:string)=>draft?.id === id ? draft.changes : undefined }
}
