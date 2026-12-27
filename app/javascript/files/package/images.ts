import { check, crc32, limits, PackageError } from "./zip"

// Header preflight only. The editor must still decode each original before
// replacing the active document, even when its dimensions are valid.
export function dimensions(data:Uint8Array,thumbnail=false){
  const view=new DataView(data.buffer,data.byteOffset,data.length)
  const tag=(i:number,n:number)=>String.fromCharCode(...data.subarray(i,i+n))
  if(data.length>=33 && view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a &&
    view.getUint32(8)===13 && tag(12,4)==="IHDR") return [view.getUint32(16),view.getUint32(20)]
  check(!thumbnail,"image","Expected a PNG thumbnail.")
  if(data.length>=13 && (tag(0,6)==="GIF87a" || tag(0,6)==="GIF89a"))
    return [view.getUint16(6,true),view.getUint16(8,true)]
  if(data.length>=30 && tag(0,4)==="RIFF" && tag(8,4)==="WEBP"){
    const chunk=tag(12,4)
    if(chunk==="VP8X") return [1+(view.getUint32(24,true)&0xffffff),1+(view.getUint32(26,true)>>>8)]
    if(chunk==="VP8L" && data[20]===47){
      const size=view.getUint32(21,true)
      return [1+(size&16383),1+((size>>>14)&16383)]
    }
    if(chunk==="VP8 " && tag(23,3)==="\x9d\x01\x2a")
      return [view.getUint16(26,true)&16383,view.getUint16(28,true)&16383]
  }
  if(data[0]===255 && data[1]===216){
    let pos=2
    while(pos+4<=data.length && data[pos]===255){
      while(data[pos]===255) pos++
      const marker=data[pos++]
      if(pos+2>data.length || marker===218 || marker===217) break
      const length=view.getUint16(pos)
      if(length<2 || pos+length>data.length) break
      if(length>=8 && marker>=192 && marker<=207 && ![196,200,204].includes(marker))
        return [view.getUint16(pos+5),view.getUint16(pos+3)]
      pos+=length
    }
  }
  throw new PackageError("image","Invalid or unsupported image header.")
}

export function pixels(data:Uint8Array,thumbnail=false){
  const [width,height]=dimensions(data,thumbnail)
  const side=thumbnail ? 1024 : limits.side
  check(width && height && width<=side && height<=side && width*height<=limits.pixels,
    "limit","Invalid or oversized image dimensions.")
  return width*height
}


// A valid ZIP checksum only covers the supplied bytes. A damaged thumbnail
// can have a complete IHDR but no usable image data or end marker.
export function checkThumbnail(data:Uint8Array){
  pixels(data,true)
  const view=new DataView(data.buffer,data.byteOffset,data.length)
  let hasPixels=false
  for(let offset=8;offset+12<=data.length;){
    const length=view.getUint32(offset)
    const type=view.getUint32(offset+4)
    const end=offset+8+length
    check(end+4<=data.length && crc32(data.subarray(offset+4,end))===view.getUint32(end),
      "image","Corrupt PNG thumbnail.")
    if(type===0x49444154 && length) hasPixels=true // IDAT
    if(type===0x49454e44){ // IEND
      check(hasPixels && !length && end+4===data.length,"image","Invalid PNG thumbnail.")
      return
    }
    offset=end+4
  }
  throw new PackageError("image","Incomplete PNG thumbnail.")
}
