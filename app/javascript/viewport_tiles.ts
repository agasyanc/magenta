import { Rectangle } from "@agasyanc/palka/geometry"

// The caller owns a separate grid for each page and raster density.
// Bounds are in world units. The grid origin does not move with the camera.
export function viewportTiles(view:Rectangle,density:number,pixels=256,overscan=1) {
  if (!(density>0 && Number.isFinite(density)) || !Number.isSafeInteger(pixels) || pixels<1 ||
      !Number.isSafeInteger(overscan) || overscan<0) throw new RangeError("Invalid tile grid")
  const step=pixels/density
  if (!(view.width>0 && view.height>0)) return []
  // Half-open ranges avoid painting the next tile at an exact boundary.
  const x0=Math.floor(view.x/step),y0=Math.floor(view.y/step)
  const x1=Math.ceil((view.x+view.width)/step),y1=Math.ceil((view.y+view.height)/step)
  const left=x0-overscan,top=y0-overscan,right=x1+overscan,bottom=y1+overscan
  // Fall back to direct painting for unrepresentable or oversized grids.
  if (![left,top,right,bottom].every(Number.isSafeInteger) || !Number.isFinite(step) ||
      x0>=x1 || y0>=y1 || (right-left)*(bottom-top)>4096) return undefined
  const tiles=[]
  for (let y=top;y<bottom;y++) for (let x=left;x<right;x++) {
    tiles.push({x,y,visible:x>=x0 && x<x1 && y>=y0 && y<y1,
      bounds:new Rectangle(x*step,y*step,step,step)})
  }
  return tiles
}
