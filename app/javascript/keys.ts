export type Tool = "move" | "polygon" | "star" | "line" | "arrow" | "knife" | "width" | "pen" | "brush" | "rectangle" | "ellipse" | "frame" | "text" | "hand"
const tools: Record<string, Tool> = {
  KeyV: "move", KeyY:"polygon", KeyS:"star", KeyN:"line", KeyK:"knife", KeyW:"width", KeyF:"frame", KeyT: "text", KeyP: "pen", KeyB: "brush", KeyR: "rectangle", KeyL: "ellipse", KeyH: "hand"
}
const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
}
export type Keys = Pick<KeyboardEvent, "code" | "shiftKey" | "altKey" | "metaKey" | "ctrlKey">

// Physical codes keep the same bindings on Latin and Cyrillic layouts.
export function binding({ code, metaKey, ctrlKey, shiftKey, altKey }: Keys, tool: Tool) {
  const mod = metaKey || ctrlKey
  if (code === "Escape") return { action: "cancel" } as const
  if (code === "Space" && !altKey) return { action: "hold" } as const
  if (arrows[code] && !altKey && (!mod || shiftKey)) {
    const [x, y] = arrows[code], scale = mod ? 100 : shiftKey ? 10 : 1
    return { action: "nudge", x: x * scale, y: y * scale } as const
  }
  if (mod) {
    if (code==="KeyG" && !altKey && !shiftKey) return { action:"group" } as const
    if (code==="KeyG" && altKey && !shiftKey) return { action:"wrapFrame" } as const
    if (code==="KeyG" && shiftKey && !altKey) return { action:"unframe" } as const
    if (altKey && !shiftKey && code==="KeyK") return { action:"component" } as const
    if (altKey && !shiftKey && code==="KeyB") return { action:"detach" } as const
    if (altKey && !shiftKey && code==="KeyM") return { action:"mask" } as const
    if (!altKey && code==="KeyJ") return {action:shiftKey ? "weld" : "joinEnds"} as const
    if (altKey) return
    if (shiftKey && code === "KeyC") return { action: "copyImage" } as const
    if (shiftKey && code === "KeyO") return { action: "outline" } as const
    if (code === "KeyZ") return { action: "history", redo: shiftKey } as const
    if (!shiftKey && code === "KeyA") return { action: "all" } as const
    if (!shiftKey && code === "KeyD") return { action: "duplicate" } as const
    return
  }
  if (shiftKey && (code === "KeyR" || (!altKey && ["KeyH", "KeyV"].includes(code)))) {
    return { action: "transform", code, backwards: altKey } as const
  }
  if (altKey) return
  if (code === "BracketLeft" || code === "BracketRight") {
    if (tool !== "move" && tool !== "brush") return
    const step = shiftKey ? 10 : tool === "brush" ? 5 : 2
    return { action: "size", delta: code === "BracketLeft" ? -step : step } as const
  }
  if (code === "Tab") return { action: "cycle", step: shiftKey ? -1 : 1 } as const
  if (shiftKey) {
    if (code==="KeyN") return {action:"tool",tool:"arrow"} as const
    if (code === "KeyA") return { action:"autoLayout" } as const
    if (code === "KeyX" && tool === "move") return { action: "stroke" } as const
    if (code === "KeyJ") return { action: "merge" } as const
    if (code === "KeyB") return { action: "break" } as const
    return
  }
  if (tools[code]) return { action: "tool", tool: tools[code] } as const
  if (code === "KeyX" && tool === "move") return { action: "reverse" } as const
  if (code === "KeyC") return { action: "join" } as const
  if (code === "Backspace" || code === "Delete") return { action: "delete" } as const
  if (code === "Enter") return { action: "enter" } as const
}
