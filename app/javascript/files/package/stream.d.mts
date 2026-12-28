export const packageMarker: "magenta-package"
export const packageVersion: 1
export function from64(value:string): Uint8Array
type Asset = { id:string, data:Uint8Array }
export function indexAssets(assets:Asset[]): {paths:Map<Uint8Array,string>,manifest:string}
export function streamPackage(file:{content:string,assets:Asset[],thumbnail?:Uint8Array},
  level:number,writer:{write(bytes:Uint8Array):Promise<void>},signal?:AbortSignal,onInput?:(bytes:number)=>void):
  Promise<{bytes:number,writes:number,writeMs:number}>
export function fixZipDirectory(data:Uint8Array):void
