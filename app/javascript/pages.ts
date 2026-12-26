import { activePage, pageDocument, scenes, viewPage, newId, parseDocument, snapshotContent, type MagentaDocument, type Scene } from "./document"

export type PageAction = "open" | "add" | "duplicate" | "rename" | "up" | "down" | "delete"

// Clone through the native codec to preserve typed geometry, paints and keys.
// Nested part IDs are local to the owner. Only document-wide IDs change.
function copyScene(doc:MagentaDocument, source:Scene):Scene {
  const copy = scenes(parseDocument(snapshotContent(doc),doc.assets)).find(page=>page.id===source.id)!
  const ids = new Map(copy.objects.map(item=>[item.id,newId()]))
  const sets=new Map<string,string>()
  for (const item of copy.objects) {
    if (item.type==="group" && item.variant) {
      const id=item.variant.setId
      if (!sets.has(id)) sets.set(id,newId())
      item.variant.setId=sets.get(id)!
    }
    if (item.type==="group" && item.instanceOf) item.instanceOf=ids.get(item.instanceOf) ?? item.instanceOf
    if (item.type==="group" && item.overrides) item.overrides=item.overrides.map(o=>({...o,
      target:ids.get(o.target) ?? o.target,
      path:o.path[0]==="instanceOf" ? ["instanceOf",...o.path.slice(1).map(id=>ids.get(id) ?? id)] : o.path,
      value:o.path[0]==="instanceOf" ? ids.get(String(o.value)) ?? o.value : o.value
    }))
    item.id = ids.get(item.id)!
    if (item.type==="group" && item.maskId) item.maskId=ids.get(item.maskId)!
    if (item.parentId) item.parentId = ids.get(item.parentId)!
  }
  const name = source.name.slice(0,115).replace(/[\uD800-\uDBFF]$/,"")+" copy"
  return {id:newId(),name,objects:copy.objects,timeline:copy.timeline,guides:copy.guides?.map(g=>({...g,id:newId()}))}
}

export function changePage(doc:MagentaDocument, action:PageAction, id:string, name="") {
  const pages = [...scenes(doc)]
  const index = pages.findIndex(page=>page.id===id)
  const source = pages[index]
  if (!source) return doc
  let target = activePage(doc)
  switch (action) {
    case "open": return viewPage(doc,id)
    case "add":
    case "duplicate": {
      const names = new Set(pages.map(page=>page.name))
      let number = pages.length + 1
      while (names.has("Page "+number)) number++
      const page = action==="duplicate" ? copyScene(doc,source) :
        {id:newId(),name:"Page "+number,objects:[]}
      pages.splice(index+1,0,page)
      target = page.id
      break
    }
    case "rename":
      name = name.trim()
      if (!name || name===source.name || name.length>120) return doc
      pages[index] = {...source,name}
      break
    case "delete":
      if (pages.length===1) return doc
      pages.splice(index,1)
      if (target===id) target = (pages[index] ?? pages[index-1]).id
      break
    case "up":
    case "down": {
      const to = index+(action==="up" ? -1 : 1)
      if (!pages[to]) return doc
      pages.splice(index,1)
      pages.splice(to,0,source)
      break
    }
  }
  return pageDocument(doc,pages,target)
}
