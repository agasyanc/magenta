// Blob URLs live for the lifetime of this editor tab. Both CanvasKit
// instances can load the same files after network loss or worker termination.
export type Runtime={script:string,wasm:string,fonts:string[]}
export const runtimes=new WeakMap<HTMLCanvasElement,Runtime>()

export async function exportRuntime(canvas:HTMLCanvasElement) {
  const wasm=canvas.dataset.wasm!,fonts=canvas.dataset.fonts!.split(" ")
  const script=canvas.dataset.exportWorker
  if (!script || typeof Worker==="undefined" || !globalThis.OffscreenCanvas?.prototype.convertToBlob) return {wasm,fonts}
  async function local(url:string) {
    const response=await fetch(url)
    if (!response.ok) throw Error("Could not load "+url)
    return URL.createObjectURL(await response.blob())
  }
  const [code,binary,...faces]=await Promise.all([local(script).catch(()=>""),local(wasm),...fonts.map(local)])
  const runtime={script:code,wasm:binary,fonts:faces}
  if (code) runtimes.set(canvas,runtime)
  return runtime
}
