import type { Camera } from "@agasyanc/palka/camera"
import type { Matrix } from "@agasyanc/palka/geometry"
import type { Canvas, CanvasKit, Paint } from "canvaskit-wasm"
import type { VectorObject, ImageAsset } from "./document"
import type { GradientEditor } from "./gradient_editor"
import type { TextureEditor } from "./texture_editor"
import type { appearanceControls } from "./appearance_controls"
import { paintChanges, sampleObject } from "./animation"
import { appearance } from "./appearance"
import { recordChanges } from "./auto_key"

type Frame = {id:string,time:number,select:(id:string,path?:string[])=>void}

export function animatedAppearance(gradient:GradientEditor, bitmap:TextureEditor,
  camera:Camera, canvas:HTMLCanvasElement, refresh:()=>void,
  commit:(id:string,tracks:ReturnType<typeof recordChanges>,asset?:ImageAsset)=>void) {
  let frame: Frame | undefined
  let shape: VectorObject | undefined
  let revision = -1
  let cancel: (()=>void) | undefined
  function close() {
    cancel?.()
    if (gradient.active) gradient.close()
    if (bitmap.active) bitmap.close()
    shape = frame = undefined
  }

  // Keep the inspector's object identity stable across redraws. Its controls
  // own their edit sessions, including uncommitted colour previews.
  function sync(next:Frame | undefined, source:VectorObject | undefined, version:number,
    inspector?: ReturnType<typeof appearanceControls>) {
    if (!next || !source) {
      close()
      inspector?.show([])
      return
    }
    if (next.id !== frame?.id) close()
    if (!shape || next.time !== frame?.time || revision !== version) {
      cancel?.()
      const item = sampleObject(source,next.time).item as VectorObject
      if (shape) Object.assign(shape,item,{appearance:item.appearance,tracks:item.tracks})
      else shape = {...item}
      revision = version
    }
    frame = next
    if (gradient.active && !gradient.target([shape])) gradient.close()
    if (bitmap.active && !bitmap.target([shape])) bitmap.close()
    inspector?.show([shape])
  }

  function record(before:VectorObject, after:VectorObject, asset?:ImageAsset) {
    if (!frame || shape !== after) return
    const changes = paintChanges(before,after)
    if (!changes.length) return
    const tracks = recordChanges(before.tracks ?? [],frame.time,changes)
    commit(frame.id,tracks,asset)
    frame.select(frame.id,changes[0].path)
  }
  function change(update:()=>void, asset?:ImageAsset) {
    if (!shape || cancel) return
    const before = {...shape}
    update()
    record(before,shape,asset)
    refresh()
  }

  function down(event:PointerEvent, matrix?:Matrix) {
    if (cancel) return true
    if (!shape || !matrix?.isInvertible || event.button || event.ctrlKey || event.metaKey ||
        (!gradient.active && !bitmap.active)) return false
    const item = shape
    const before = {...item}
    const inverse = matrix.inverted()
    const local = (e:PointerEvent)=>inverse.transformPoint(camera.toWorld(e.clientX,e.clientY))
    const z = camera.zoom * Math.sqrt(Math.abs(matrix.determinant))
    let last = local(event)
    const ramp = gradient.target([item]), texture = bitmap.target([item])
    const drag = ramp ? gradient.down(ramp,last,z) : texture && bitmap.down(texture,last,z)
    if (!drag) {
      gradient.close()
      bitmap.close()
      return false
    }
    event.preventDefault()
    canvas.focus({preventScroll:true})
    canvas.setPointerCapture(event.pointerId)
    const listeners = new AbortController()
    const options = {capture:true,signal:listeners.signal}
    function move(e:PointerEvent) {
      const p = local(e)
      if (e.pointerId !== event.pointerId || p.equals(last)) return
      last = p
      drag!(p,e)
      refresh()
    }
    function finish(save:boolean) {
      listeners.abort()
      cancel = undefined
      if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
      if (save) record(before,item)
      else item.appearance = before.appearance
      refresh()
    }
    cancel = ()=>finish(false)
    window.addEventListener("pointermove",move,options)
    window.addEventListener("pointerup",e=>{
      if (e.pointerId !== event.pointerId) return
      move(e)
      finish(true)
    },options)
    window.addEventListener("pointercancel",e=>{
      if (e.pointerId === event.pointerId) finish(false)
    },options)
    window.addEventListener("blur",cancel,options)
    window.addEventListener("keydown",e=>{
      if (e.code === "Escape") finish(false)
      e.preventDefault()
      e.stopImmediatePropagation()
    },options)
    refresh()
    return true
  }

  function draw(kit:CanvasKit,ctx:Canvas,paint:Paint,matrix?:Matrix) {
    if (!shape || !matrix?.isInvertible) return false
    const ramp = gradient.target([shape]), texture = bitmap.target([shape])
    if (!ramp && !texture) return false
    const {a,b,c,d,tx,ty} = matrix
    const zoom = camera.zoom * Math.sqrt(Math.abs(matrix.determinant))
    ctx.save()
    ctx.concat([a,c,tx,b,d,ty,0,0,1])
    if (ramp) gradient.draw(ramp,kit,ctx,paint,zoom)
    if (texture) bitmap.draw(texture,kit,ctx,paint,zoom)
    ctx.restore()
    return true
  }

  function preview(item:VectorObject, inspector?:ReturnType<typeof appearanceControls>) {
    if (!shape || item.id !== shape.id) return item
    const stack = inspector?.preview.get(shape) ?? appearance(shape)
    return {...item,appearance:stack}
  }
  return {sync,change,down,draw,preview,close,owns:(item:VectorObject)=>shape===item}
}
