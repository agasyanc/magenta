import { binaryAsset } from "../../app/javascript/binary_asset"
import { unpack } from "./container.mjs"
export { packageSession } from "../../app/javascript/files/package/session.mjs"

export function openPackage(bytes){
  const {content,assets}=unpack(bytes,data=>data)
  return {content,assets:assets.map(({id,data})=>binaryAsset(id,data))}
}
