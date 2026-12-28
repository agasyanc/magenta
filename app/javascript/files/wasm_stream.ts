// CanvasKit 0.42's distributed loader calls instantiateStreaming directly.
// esbuild binds only the bundled call sites. The browser API stays untouched.
// Match the tab-local binary URL so unrelated WASM loads pass through.
let url:string|undefined
let compiled:WebAssembly.Module|undefined
export function trackCanvasKit(binary:string,module?:WebAssembly.Module){
  url=binary
  compiled=module
}
export function canvasKitModule(binary:string){
  return url===binary ? compiled : undefined
}

const native=globalThis.WebAssembly.instantiateStreaming
const stream=native && (async(source:Response|PromiseLike<Response>,imports?:WebAssembly.Imports)=>{
  const response=await source
  if(response.url!==url || !response.ok) return native(response,imports)
  if(compiled){
    const module=compiled
    const instance=await WebAssembly.instantiate(module,imports)
    performance.mark("svg-module-reused")
    return {module,instance}
  }
  const result=await native(response,imports)
  compiled=result.module
  return result
})
export {stream as "WebAssembly.instantiateStreaming"}
