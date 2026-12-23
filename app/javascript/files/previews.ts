import type { Formats } from "./formats"
import type { DocumentCard, RecentCard, ServerStorageAdapter } from "./storage"

// Only small raster thumbnails survive closing the dialog. Never insert document SVG into the DOM.
const thumbnails = new Map<string,string>()

export function previews(root:HTMLElement,resolve:(file:DocumentCard|RecentCard)=>Pick<ServerStorageAdapter,"preview"|"workspace">,formats:Formats) {
  const waiting = new Map<HTMLElement,DocumentCard|RecentCard>()
  const entries = new WeakMap<HTMLElement,DocumentCard|RecentCard>()
  let running = 0

  const observer = new IntersectionObserver(changes=>{
    for (const change of changes) {
      const tile = change.target as HTMLElement
      const file = entries.get(tile)
      if (!file || !tile.isConnected) continue
      if (change.isIntersecting) waiting.set(tile,file)
      else waiting.delete(tile)
    }
    pump()
  },{root,rootMargin:"80px"})

  function pump() {
    while (running < 2 && waiting.size) {
      const [tile,file] = waiting.entries().next().value!
      waiting.delete(tile)
      observer.unobserve(tile)
      running++
      void render(tile,file).catch(()=>{tile.textContent="Preview unavailable"}).finally(()=>{
        running--
        pump()
      })
    }
  }

  async function render(tile:HTMLElement,file:DocumentCard|RecentCard) {
    const server = resolve(file)
    const key = [server.workspace,file.id,file.lock_version].join("/")
    let thumbnail = thumbnails.get(key)
    if (!thumbnail) {
      const {content,lock_version} = await server.preview(file.id)
      if (!tile.isConnected) return
      if (lock_version !== file.lock_version) {tile.textContent="Document changed";return}
      if (JSON.parse(content).objects?.length===0) {tile.textContent="Blank canvas";return}
      const url = URL.createObjectURL(formats.write({name:file.name,content},"svg").blob)
      try {
        const image = new Image()
        image.src = url
        await image.decode()
        const canvas = document.createElement("canvas")
        canvas.width = 480
        canvas.height = 300
        const scale = Math.min(canvas.width/image.naturalWidth,canvas.height/image.naturalHeight)
        const w = image.naturalWidth*scale, h = image.naturalHeight*scale
        canvas.getContext("2d")!.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h)
        thumbnail = canvas.toDataURL("image/webp",0.86)
        if (thumbnails.size>=64) thumbnails.delete(thumbnails.keys().next().value!)
        thumbnails.set(key,thumbnail)
      } finally { URL.revokeObjectURL(url) }
    }
    const img = new Image()
    img.alt = ""
    img.src = thumbnail
    tile.replaceChildren(img)
  }

  return {
    add(tile:HTMLElement,file:DocumentCard|RecentCard) {
      entries.set(tile,file)
      observer.observe(tile)
    },
    clear() { observer.disconnect();waiting.clear() }
  }
}
