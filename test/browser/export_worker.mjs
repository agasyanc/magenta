import assert from "node:assert/strict"

export async function exportWorker(page) {
  const worker=page.workers().find(worker=>worker.url().startsWith("blob:"))
  assert.ok(worker,"Expected live export worker")
  assert.equal(await worker.evaluate(()=>self.name),"magenta-export")
  return worker
}

// Hold an actual encoded image until the test releases it or terminates
// the worker. No timers or delays in the production renderer.
export async function holdJPEG(page) {
  const worker=await exportWorker(page)
  await worker.evaluate(()=>{
    const encode=OffscreenCanvas.prototype.convertToBlob
    OffscreenCanvas.prototype.convertToBlob=async function(options){
      const blob=await encode.call(this,options)
      if(options.type!=="image/jpeg")return blob
      OffscreenCanvas.prototype.convertToBlob=encode
      return new Promise(resolve=>{self.finishJPEG=()=>resolve(blob)})
    }
  })
  return worker
}
