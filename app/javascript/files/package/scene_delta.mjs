// The editor already committed a compact, canonical JSON snapshot for
// history. Index complete object and page records without parsing geometry.
// Only trusted snapshotContent output enters this scanner.
function* scan(content,cooperative){
  const rows={objects:[],pages:[]},layout=[]
  let depth=0,field,start=0,row=0,next=cooperative ? 262144 : Infinity
  for(let i=0;i<content.length;i++){
    if(i>=next){next=i+262144;yield i}
    const c=content.charCodeAt(i)
    if(c===34){
      const key=i
      while(++i<content.length && content.charCodeAt(i)!==34){
        if(content.charCodeAt(i)===92) i++
      }
      if(depth===1 && content[i+1]===":" && content[i+2]==="["){
        const name=content.slice(key+1,i)
        if(name==="objects" || name==="pages"){
          field=name
          layout.push(content.slice(start,i+3),name)
          row=i+3
        }
      }
    } else if(c===91 || c===123) depth++
    else if(c===93 || c===125){
      if(field && depth===2){
        if(i>row) rows[field].push(content.slice(row,i))
        start=i
        field=undefined
      }
      depth--
    } else if(c===44 && field && depth===2){
      rows[field].push(content.slice(row,i))
      row=i+1
    }
  }
  layout.push(content.slice(start))
  return {layout,...rows}
}

export function indexScene(content){
  return scan(content,false).next().value
}

// The renderer and worker dispatch consume the same immutable checkpoint.
// Keep no strong reference to it after this save attempt.
const prepared=new WeakMap()
export function preparedIndex(snapshot){
  const cached=prepared.get(snapshot)
  return cached?.content===snapshot.content ? cached?.index : undefined
}

export async function prepareIndex(snapshot,pause){
  const {content}=snapshot
  const scanner=scan(content,true)
  let start=performance.now()
  for(;;){
    const step=scanner.next()
    if(step.done){
      prepared.set(snapshot,{content,index:step.value})
      return step.value
    }
    if(performance.now()-start>=6){
      await pause(step.value/content.length)
      start=performance.now()
    }
  }
}

// Stable positions need only replacements. For inserts, moves or deletes
// send a permutation of old indices, with new records in the changed slots.
function changes(before,after){
  if(!before) return {rows:after}
  let lookup,order
  const put=[]
  for(let i=0;i<after.length;i++){
    if(before[i]===after[i]) continue
    lookup??=new Map(before.map((value,index)=>[value,index]))
    const from=lookup.get(after[i])
    if(from===undefined) put.push([i,after[i]])
    else (order??=[]).push([i,from])
  }
  if(put.length || order || before.length!==after.length) return {length:after.length,order,put}
}

export function sceneDelta(before,after){
  if(before===after) return {}
  return {
    layout:before?.layout.length===after.layout.length && after.layout.every((s,i)=>s===before.layout[i]) ? undefined : after.layout,
    objects:changes(before?.objects,after.objects),
    pages:changes(before?.pages,after.pages)
  }
}

function apply(before,delta){
  if(!delta) return before
  if(delta.rows) return delta.rows
  const rows=before.slice(0,delta.length)
  for(const [to,from] of delta.order ?? []) rows[to]=before[from]
  for(const [to,value] of delta.put) rows[to]=value
  return rows
}

export function applyScene(before,delta){
  if(!delta.layout && !delta.objects && !delta.pages) return before
  const layout=delta.layout ?? before.layout
  const state={layout,objects:apply(before?.objects,delta.objects),pages:apply(before?.pages,delta.pages)}
  state.content=layout.map((part,i)=>i%2 ? state[part].join(",") : part).join("")
  return state
}

// A hint can miss layout, component or frame side effects. Verify the
// untouched spans against the last acknowledged checkpoint before sending
// replacements. Read the new rows from history, never from mutable objects.
function rowEnd(text,start){
  if(text[start]!=="{") return
  let depth=0
  for(let i=start;i<text.length;i++){
    const c=text.charCodeAt(i)
    if(c===34){
      while(++i<text.length && text.charCodeAt(i)!==34){
        if(text.charCodeAt(i)===92) i++
      }
    } else if(c===123) depth++
    else if(c===125 && --depth===0) return i+1
  }
}

export function indexedScene(base,content,indices){
  if(!indices?.length) return
  const {objects,layout,pages}=base.index
  let offset=0
  for(let i=0;i<layout.length;i+=2){
    offset+=layout[i].length
    if(layout[i+1]==="objects") break
    if(layout[i+1]==="pages"){
      for(const row of pages) offset+=row.length
      offset+=Math.max(0,pages.length-1)
    }
  }
  let cursor=0,old=0,next=0
  const put=[]
  for(const index of indices){
    if(!Number.isInteger(index) || index<cursor || index>=objects.length) return
    while(cursor<index) offset+=objects[cursor++].length+1
    const start=next+offset-old
    if(content.slice(next,start)!==base.content.slice(old,offset)) return
    const end=rowEnd(content,start)
    if(!end) return
    const row=content.slice(start,end)
    // Detach small slices from successive multi-megabyte JSON strings.
    if(row!==objects[index]) put.push([index,structuredClone(row)])
    next=end
    old=offset+objects[index].length
    offset=old+1
    cursor++
  }
  if(content.slice(next)!==base.content.slice(old)) return
  const rows=objects.slice()
  for(const [index,row] of put) rows[index]=row
  return {index:{layout,pages,objects:rows},delta:{objects:{length:rows.length,put}}}
}
