// Grid capacity estimate only. No offscreen allocations or GPU timing.
import { build } from "esbuild"
import { Camera } from "@agasyanc/palka/camera"
import { Point } from "@agasyanc/palka/geometry"

const bundle=await build({entryPoints:["app/javascript/viewport_tiles.ts"],bundle:true,
  write:false,format:"esm",platform:"node"})
const {viewportTiles}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"))
const camera=new Camera({pan:new Point(640,400)})
const view=camera.visibleRect(1280,800)
for (const ratio of [1,2]) for (const pixels of [256,512]) {
  const tiles=viewportTiles(view,camera.zoom*ratio,pixels)
  const visible=tiles.filter(t=>t.visible).length
  const mib=count=>count*pixels*pixels*4/1048576
  console.log({ratio,pixels,visible,visibleMiB:mib(visible),overscanMiB:mib(tiles.length)})
}
