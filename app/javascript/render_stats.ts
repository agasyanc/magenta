// Opt-in submission timings. No references to documents or native images.
type Bucket="vector"|"filtered"|"image"|"text"
const counter=()=>({count:0,ms:0})
function sample() {
  return {
    kind:"detail" as "detail"|"transform"|"navigation"|"refining",
    tiles:{built:0,retained:0},
    vector:counter(),filtered:counter(),image:counter(),text:counter(),
    cache:{hits:0,misses:0,builds:0,evictions:0,entries:0,bytes:0}
  }
}

export class RenderStats {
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

  record(bucket:Bucket,start:number) {
    if (!this.current) return
    const measurement=this.current[bucket]
    measurement.count++
    measurement.ms+=this.now()-start
  }

  finish(beforeFlush:number,zoom:number,ratio:number,gpu:boolean) {
    const end=this.now()
    const result={
      ...this.current!,zoom,ratio,gpu,
      input:this.pending?.type,
      inputMs:this.pending && end-this.pending.time,
      intervalMs:this.last===undefined ? undefined : end-this.last,
      frameMs:end-this.start,flushMs:end-beforeFlush
    }
    this.current=undefined
    this.pending=undefined
    this.last=end
    return result
  }
}
