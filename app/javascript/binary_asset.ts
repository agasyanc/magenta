import type { ImageAsset } from "./document"

// Package originals are immutable and can be shared by multiple IDs and
// history entries. Legacy JSON callers can still request data on demand.
const originals=new WeakMap<ImageAsset,Uint8Array>()

export function binaryAsset(id:string, bytes:Uint8Array):ImageAsset {
  const asset={id,get data(){ return imageData(bytes) }}
  originals.set(asset,bytes)
  return Object.freeze(asset)
}

export function assetPayload(asset:ImageAsset) {
  return originals.get(asset) ?? asset.data
}

export function imageData(bytes:Uint8Array) {
  const native=bytes as Uint8Array & {toBase64?:()=>string}
  if (native.toBase64) return native.toBase64()
  let binary = ""
  for (let i = 0; i < bytes.length; i += 32768) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768))
  }
  return btoa(binary)
}
