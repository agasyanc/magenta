import {trackCanvasKit} from "./wasm_stream"
import {svgRuntimes} from "./svg_session"

// Blob URLs live for the lifetime of this editor tab. All CanvasKit
// instances can load the same files after network loss or worker termination.
export type Runtime={script:string,wasm:string,fonts:string[]}
export const runtimes=new WeakMap<HTMLCanvasElement,Runtime>()

export async function exportRuntime(canvas:HTMLCanvasElement) {
  const wasm=canvas.dataset.wasm!,fonts=canvas.dataset.fonts!.split(" ")
  const script=typeof globalThis.OffscreenCanvas?.prototype.convertToBlob==="function" && canvas.dataset.exportWorker
  const svg=canvas.dataset.svgWorker
  if (typeof Worker==="undefined" || (!script && !svg)) return {wasm,fonts}
  async function local(url:string) {
    const response=await fetch(url)
    if (!response.ok) throw Error("Could not load "+url)
    return URL.createObjectURL(await response.blob())
  }
  const [code,geometry,binary,...faces]=await Promise.all([script ? local(script).catch(()=>"") : "",
    svg ? local(svg).catch(()=>"") : "",local(wasm),...fonts.map(local)])
  if(geometry){
    trackCanvasKit(binary)
    svgRuntimes.set(canvas,{script:geometry,wasm:binary})
  }
  const runtime={script:code,wasm:binary,fonts:faces}
  if (code) runtimes.set(canvas,runtime)
  return runtime
}
