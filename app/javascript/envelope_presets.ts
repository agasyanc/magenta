import { Point } from "@agasyanc/palka/geometry"
import type { VectorEffect } from "./vector_effects"

export const presets=["None","Arc","Bulge","Wave","Flag","Fish","Perspective"] as const
export type Preset=typeof presets[number]

export function clampIntensity(n:number) {
  return Math.max(-100,Math.min(100,n))
}

export function validPreset(effect:VectorEffect) {
  if (!("preset" in effect || "intensity" in effect)) return true
  return !!effect.preset && effect.preset!=="None" && presets.includes(effect.preset) &&
    typeof effect.intensity==="number" && Number.isFinite(effect.intensity) && clampIntensity(effect.intensity)===effect.intensity
}

export function hasPreset(effect:VectorEffect) {
  return !!effect.preset && effect.preset!=="None" && !!effect.intensity
}

// Convert a global cubic to the controls of each cell using the value
// and derivative at its endpoints. This keeps the same silhouette even
// on a 2×2 mesh where the wave's endpoints have zero displacement.
function profile(cells:number,a:number,b:number,c:number,d:number) {
  return Array.from({length:3*cells+1},(_,i)=>{
    const step=i%3===1 ? 1 : i%3===2 ? -1 : 0
    const t=(i-step)/(3*cells),s=1-t
    const value=s*s*s*a+3*s*s*t*b+3*s*t*t*c+t*t*t*d
    const tangent=s*s*(b-a)+2*s*t*(c-b)+t*t*(d-c)
    return value+step*tangent/cells
  })
}

export function applyPreset(net:Point[][],effect:VectorEffect,width:number,height:number) {
  if (!hasPreset(effect)) return
  const w=net.length-1,h=net[0].length-1
  const gain=effect.intensity!/100
  const arch=profile(w/3,0,4/3,4/3,0)
  const wave=profile(w/3,0,-2*Math.sqrt(3),2*Math.sqrt(3),0)
  const flag=profile(w/3,0,-1.7,2.1,-.8)
  const fish=profile(w/3,-.55,2,-1.8,.25)
  const side=profile(h/3,0,4/3,4/3,0)
  for (let i=0;i<=w;i++) for (let j=0;j<=h;j++) {
    const x=i/w-.5,y=j/h-.5
    let dx=0,dy=0
    switch (effect.preset) {
      case "Arc": dy=-.55*arch[i];break
      case "Bulge": dx=.4*x*side[j];dy=.55*y*arch[i];break
      case "Wave": dy=.36*wave[i];break
      case "Flag": dy=.5*flag[i];break
      case "Fish": dy=y*fish[i];dx=.14*side[j];break
      case "Perspective": dx=1.35*x*y;break
    }
    net[i][j]=net[i][j].add(new Point(dx*gain*width,dy*gain*height))
  }
}
