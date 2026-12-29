import { Button, ColorInput, Input, NumberInput, Select } from "@agasyanc/palka/ui"
import { Color, applyColorChange } from "@agasyanc/palka/color"
import { applyNumberChange } from "@agasyanc/palka/number"
import type { createEditor } from "./editor"
import type { StyleAction, StyleKind, StyleValue, Theme } from "./styles"
import { effectNames, type EffectKind } from "./effects"
import { LocalStorageAdapter } from "./files/storage"
import { publishColor, readPublication, reviewColor, sourceKey } from "./shared_colors"

const kinds={color:"Color",number:"Number",typography:"Typography",effects:"Effects"}

export function bindStyles(editor:ReturnType<typeof createEditor>,panel:HTMLElement,libraries:()=>void) {
  const sharing=new URLSearchParams(location.search).has("sharedColors")
  const files=new LocalStorageAdapter()
  const section=document.createElement("details")
  section.id="styles"
  const title=document.createElement("summary")
  title.textContent="Styles & variables"
  const body=document.createElement("div")
  section.append(title,body)
  panel.append(section)
  let entryId="",property="",key="",revision=-1,selection=""
  const controls:{destroy():void}[]=[]
  function keep<T extends {destroy():void}>(control:T) {controls.push(control);return control}
  function line(...children:(string|HTMLElement)[]) {
    const r=document.createElement("div")
    r.append(...children)
    return r
  }
  function row(...children:(string|HTMLElement)[]) {
    const r=line(...children)
    body.append(r)
    return r
  }
  function button(label:string,onClick:()=>void,disabled=false) {
    return keep(new Button({label,onClick,disabled})).element
  }
  function select<T extends string>(label:string,value:T,options:{label:string,value:T}[],onChange:(value:T)=>void) {
    return keep(new Select({label,hideLabel:true,value,options,onChange})).root
  }
  function number(label:string,n:number,set:(n:number)=>void) {
    return keep(new NumberInput({label,hideLabel:true,value:n,onCommit:change=>{
      const value=applyNumberChange(n,change)
      if (value!=null && value!==n) set(value)
    }})).root
  }
  function color(label:string,s:string,set:(s:string)=>void) {
    return keep(new ColorInput({label,hideLabel:true,value:new Color(s),alpha:true,onCommit:patch=>
      set(applyColorChange(new Color(s),patch).toRgbaString())})).root
  }
  function action(cmd:StyleAction) {
    const ok=editor.styleAction(cmd)
    if (ok && (cmd.action==="new" || cmd.action==="create")) entryId=editor.styleSelection().library?.entries.at(-1)?.id ?? ""
    if (ok && cmd.action==="receive")
      entryId=editor.styleSelection().library?.entries.find(s=>s.source && !("libraryId" in s.source) && sourceKey(s.source)===sourceKey(cmd.color.source))?.id ?? ""
    key=""
    sync(true)
  }
  function sync(force=false) {
    if (!section.open) return
    const ids=JSON.stringify([editor.layerSelection(),document.body.classList.contains("animating")])
    if (!force && revision===editor.animation.revision() && selection===ids) return
    revision=editor.animation.revision()
    const {documentId,library,fields,disabled}=editor.styleSelection()
    if (ids!==selection) {property="";entryId=""}
    selection=ids
    const theme=library?.theme ?? "light"
    const entries=library?.entries ?? []
    const field=fields.find(f=>f.label===property) ?? fields.find(f=>f.linked) ?? fields.find(f=>f.kind==="color") ?? fields[0]
    property=field?.label ?? ""
    const entry=entries.find(s=>s.id===entryId) ?? entries.find(s=>s.id===field?.linked) ?? entries.find(s=>s.kind===field?.kind) ?? entries[0]
    entryId=entry?.id ?? ""
    const signature=JSON.stringify([documentId,ids,disabled,library,fields.map(f=>[f.label,f.linked,f.any,f.value]),property,entryId])
    if (signature===key) return
    key=signature
    controls.splice(0).forEach(c=>c.destroy())
    body.replaceChildren()
    if (disabled) {row("Finish editing to manage document styles.");return}
    if (document.getElementById("account")) row(button("Libraries…",libraries))
    row("Theme",select<Theme>("Document theme",theme,[{value:"light",label:"Light"},{value:"dark",label:"Dark"}],
      theme=>action({action:"theme",theme})))
    function name(kind:StyleKind) {
      let n=1
      while (entries.some(s=>s.name===kinds[kind]+" "+n)) n++
      return kinds[kind]+" "+n
    }
    if (field) {
      row("Property",select("Style property",property,fields.map(f=>({value:f.label,
        label:f.label+(f.linked?" · "+entries.find(s=>s.id===f.linked)?.name:f.any?" · Mixed":"")})),
        label=>{property=label;entryId="";sync(true)}))
      row(button("Save as style",()=>action({action:"create",field:property,name:name(field.kind)})),
        button("Unlink",()=>action({action:"detach",field:property}),!field.any))
    }
    let next=field?.kind ?? "color"
    const kind=select<StyleKind>("New style type",next,
      (Object.keys(kinds) as StyleKind[]).map(value=>({value,label:kinds[value]})),v=>{next=v})
    row(kind,button("New",()=>action({action:"new",kind:next,name:name(next)})))
    function sample(label:string,value:string,old?:string) {
      function swatch(css:string) {
        const node=document.createElement("span")
        node.className="shared-swatch"
        const color=new Color(css)
        node.style.backgroundColor=color.toRgbaString()
        node.title=color.toRgbaString()
        node.textContent=color.toHexString()+(color.alpha<1?" · "+Math.round(color.alpha*100)+"%":"")
        return node
      }
      return old ? line(label,swatch(old),"→",swatch(value)) : line(label,swatch(value))
    }
    if (sharing) {
      const review=document.createElement("section")
      review.setAttribute("aria-live","polite")
      const reset=()=>{key="";sync(true)}
      const load=()=>files.pick(".json",async file=>{
        try {
          if (file.size>8192) throw Error("Choose a shared color file under 8 KiB.")
          const color=readPublication(JSON.parse(await file.text()))
          if (!review.isConnected || editor.styleSelection().documentId!==documentId) return
          const {previous,unchanged}=reviewColor(documentId,entries,color)
          review.replaceChildren(line(color.name+(unchanged?" · Already current":"")),
            sample("Light",color.light,previous && String(previous.light)),
            sample("Dark",color.dark,previous && String(previous.dark)))
          if (!unchanged) {
            buttons.hidden=true
            review.append(line(button(previous?"Update color":"Add color",()=>action({
              action:"receive",color,expected:previous?.source?.snapshot
            })),button("Cancel",reset)))
          }
        } catch (error) {
          review.textContent=error instanceof SyntaxError?"Invalid shared color file.":String(error)
        }
      })
      const buttons=row(button("Load color",load))
      if (entry?.kind==="color" && !entry.source) buttons.append(button("Publish color",async()=>{
        try {
          const color=publishColor(documentId,entry)
          await files.write({name:"shared-color.json",blob:new Blob([JSON.stringify(color)],{type:"application/json"})})
        } catch (error) { review.textContent=String(error) }
      }))
      body.append(review)
    }
    if (!entry) return
    row(select("Library style",entry.id,entries.map(s=>({value:s.id,label:kinds[s.kind]+" · "+s.name})),
      id=>{entryId=id;sync(true)}))
    if (entry.source) {
      row("libraryId" in entry.source ? entry.source.libraryName+" · v"+entry.source.version : entry.name+" · Shared color")
      if (entry.kind==="color") body.append(sample("Light",String(entry.light)),sample("Dark",String(entry.dark)))
      if (field?.kind===entry.kind) row(button(field.linked===entry.id?"Linked":"Apply",()=>
        action({action:"bind",field:property,id:entry.id}),field.linked===entry.id))
      row(button("Make local",()=>action({action:"localize",id:entry.id})),
        button("Delete style",()=>action({action:"delete",id:entry.id})))
      return
    }
    const input=keep(new Input({label:"Style name",hideLabel:true,value:entry.name,onCommit:text=>{
      if (text.trim()!==entry.name) action({action:"rename",id:entry.id,name:text})
    }}))
    input.element.maxLength=120
    row("Name",input.root)
    const match=field?.kind===entry.kind
    if (field && match) row(button(field.linked===entry.id?"Linked":"Apply",()=>action({action:"bind",field:property,id:entry.id}),
      field.linked===entry.id),button("Update from layer",()=>set(theme,field.value)))
    else if (field) row("Select a matching property to apply this style.")
    function set(mode:Theme,value:StyleValue) {action({action:"value",id:entry!.id,theme:mode,value})}
    if (entry.kind==="number" || entry.kind==="color") {
      for (const mode of ["light","dark"] as const) {
        const label=mode==="light"?"Light":"Dark"
        const value=entry[mode]
        row(label,typeof value==="number" ? number(label+" value",value,n=>set(mode,n)) :
          color(label+" value",String(value),s=>set(mode,s)))
      }
    } else {
      const value=entry[theme]
      if (Array.isArray(value)) {
        if (!value.length) row("No effects in this theme.")
        value.forEach((effect,i)=>{
          const name=effectNames[effect.type]+" "+(i+1)
          const edit=(key:string,v:number|string)=>set(theme,value.map((e,j)=>i===j?{...e,[key]:v}:e))
          const remove=button("×",()=>set(theme,value.filter((_,index)=>index!==i)))
          remove.setAttribute("aria-label","Remove "+name)
          row(select<EffectKind>("Effect "+(i+1),effect.type,
            (Object.keys(effectNames) as EffectKind[]).map(value=>({value,label:effectNames[value]})),
            kind=>edit("type",kind)),remove).className="style-effect"
          if (effect.type!=="blur") {
            row("Color",color(name+" color",effect.color,s=>edit("color",s)))
            row("X",number(name+" X",effect.x,n=>edit("x",n)),"Y",number(name+" Y",effect.y,n=>edit("y",n)))
          }
          row("Blur",number(name+" blur",effect.blur,n=>edit("blur",n)))
        })
        row(button("Add effect",()=>set(theme,[...value,{type:"shadow",visible:true,x:0,y:4,blur:8,color:"rgba(0,0,0,0.25)"}])))
      } else if (typeof value==="object") {
        row("Font",select("Style font",value.family,[{value:"Inter",label:"Inter"},{value:"NotoSerif",label:"Noto Serif"}],
          family=>set(theme,{...value,family})))
        row("Slant",select("Style slant",value.italic?"italic":"regular",
          [{value:"regular",label:"Regular"},{value:"italic",label:"Italic"}],slant=>set(theme,{...value,italic:slant==="italic"})))
        for (const key of ["size","weight","leading","tracking"] as const)
          row(key[0].toUpperCase()+key.slice(1),number("Style "+key,value[key] ?? (value.bold?700:400),n=>set(theme,{...value,[key]:n})))
      }
      const other=theme==="light"?"dark":"light"
      row(button("Copy to "+other,()=>set(other,value)))
    }
    row(button("Delete style",()=>action({action:"delete",id:entry.id})))
  }
  section.ontoggle=()=>sync(true)
  return ()=>sync()
}
