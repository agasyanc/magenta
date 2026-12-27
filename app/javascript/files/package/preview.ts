import { zlibSync } from "fflate"
import { crc32 } from "./zip"

// PNG color type 6 stores straight RGBA. Avoid a canvas round trip through
// premultiplied pixels, which loses color information along translucent edges.
export async function encodePreview(pixels:Uint8Array){
  const width=480,height=300,stride=4*width
  if(pixels.length!==stride*height) throw Error("Invalid preview buffer.")
  const rows=new Uint8Array((stride+1)*height)
  for(let y=0;y<height;y++){
    const start=y*stride,offset=start+y
    // Choose None, Sub or Up by the sum of absolute signed residuals.
    let none=0,sub=0,up=0
    for(let i=start;i<start+stride;i++){
      const v=pixels[i]
      none+=Math.abs(v<<24>>24)
      sub+=Math.abs((v-(i<start+4 ? 0 : pixels[i-4]))<<24>>24)
      up+=Math.abs((v-(y ? pixels[i-stride] : 0))<<24>>24)
    }
    const filter=none<=Math.min(sub,up) ? 0 : sub<=up ? 1 : 2
    rows[offset]=filter
    for(let j=0;j<stride;j++){
      const i=start+j
      rows[offset+1+j]=pixels[i]-(filter===2 && y ? pixels[i-stride] : filter===1 && j>=4 ? pixels[i-4] : 0)
    }
  }
  // Native streaming deflate avoids JS compression overhead in the worker.
  const compressed=typeof CompressionStream==="undefined" ? zlibSync(rows,{level:3}) :
    new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer())
  const header=new Uint8Array(13)
  const size=new DataView(header.buffer)
  size.setUint32(0,width)
  size.setUint32(4,height)
  header.set([8,6],8)
  const png=new Uint8Array(8+3*12+header.length+compressed.length)
  png.set([137,80,78,71,13,10,26,10])
  const view=new DataView(png.buffer)
  let pos=8
  function chunk(name:string,data:Uint8Array){
    view.setUint32(pos,data.length)
    png.set(new TextEncoder().encode(name),pos+4)
    png.set(data,pos+8)
    const end=pos+8+data.length
    view.setUint32(end,crc32(png.subarray(pos+4,end)))
    pos=end+4
  }
  chunk("IHDR",header)
  chunk("IDAT",compressed)
  chunk("IEND",new Uint8Array())
  return png
}
