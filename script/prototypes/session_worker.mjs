import { attachMirror } from "../../app/javascript/files/package/mirror.mjs"
import { writePackage } from "./stream.mjs"
attachMirror(self,writePackage)
