import type { ImportMetrics } from "./files/import_plan"

// Opt-in submission timings. No references to documents or native images.
type Bucket="vector"|"filtered"|"image"|"text"
const counter=()=>({count:0,ms:0})
function sample() {
  return {
    kind:"detail" as "detail"|"transform"|"navigation"|"refining",
    copies:0,runs:0,importBatches:0,
    tiles:{built:0,retained:0},
    vector:counter(),filtered:counter(),image:counter(),text:counter(),
    cache:{hits:0,misses:0,builds:0,evictions:0,entries:0,bytes:0}
  }
}

export class RenderStats {
  release?:{geometry:number,validation:number,serialization:number,history:number,publish:number,text:number,atlas:number,slices:number}
  private imported?:{prepareMs:number,placementMs:number,validationMs:number,serializeMs:number,historyMs:number,ready:number,slices:number,maxSliceMs:number,encodeMs?:number}

  svg(start:number,prepared:number,commit:number,validated:number,serialized:number,recorded:number,frame?:{slices:number,maxMs:number,preloaded?:number},encodeMs?:number,metrics?:ImportMetrics) {
    this.imported={...metrics,...(frame?.preloaded!==undefined && {preloaded:frame.preloaded}),prepareMs:prepared-start,placementMs:commit-prepared,validationMs:validated-commit,
      serializeMs:serialized-validated,historyMs:recorded-serialized,ready:recorded,slices:frame?.slices??0,maxSliceMs:frame?.maxMs??0,...(encodeMs!==undefined && {encodeMs})}
  }

  private start=0
  private last?:number
  private pending?:{type:string,time:number}
  private current?:ReturnType<typeof sample>
  constructor(private now=()=>performance.now()) {}

  input(type:string) {
    this.pending={type,time:this.now()}
  }

  begin() {
    this.start=this.now()
    this.current=sample()
  }

  get frame() { return this.current }

  record(bucket:Bucket,start:number,count=1) {
    if (!this.current) return
    const measurement=this.current[bucket]
    measurement.count+=count
    measurement.ms+=this.now()-start
  }

  finish(beforeFlush:number,zoom:number,ratio:number,gpu:boolean) {
    const end=this.now()
    const {ready,...phases}=this.imported ?? {}
    const result={
      ...this.current!,zoom,ratio,gpu,release:this.release && {...this.release},
      input:this.pending?.type,
      inputMs:this.pending && end-this.pending.time,
      intervalMs:this.last===undefined ? undefined : end-this.last,
      svg:ready===undefined ? undefined : {...phases,waitMs:this.start-ready},
      frameMs:end-this.start,flushMs:end-beforeFlush
    }
    this.imported=undefined
    if (result.kind!=="refining") this.release=undefined
    this.current=undefined
    this.pending=undefined
    this.last=end
    return result
  }
}
