# Magenta roadmap

## v0.1 · Web editor

- Stabilize point, segment, selection and transform gestures on the infinite canvas.
- Keep the Rails app available for local use and self-hosting.
- Cover pointer capture, modifiers, keyboard shortcuts and undo with regression tests.

## v0.2 · Portable documents

- [x] Define the versioned vector document and test round trips for compound
  paths, control points, winding, fills and strokes.
- [x] Open and download local .magenta files. Keep SVG clipboard support.
- [x] Paste or drop images as objects in paint order. Store each original once in
  the document assets and reference it by ID from its placements. Keep
  decoded CanvasKit images out of undo snapshots and document files.
- [x] Separate local and server storage from format import and export.
- [ ] Add autosave and recovery. Separate clipboard and asset access from
  editing commands for the desktop shell.

## Animation

- [x] Store object tracks in native documents and sample individual frames
  with Palka, including independent anchor and Bézier handle channels.
- [ ] Add timeline, playback controls and keyframe editing in the inspector.

## Desktop preview · Electron candidate

Build a small offline prototype using the same TypeScript editor bundle and
local CanvasKit WASM. Electron is the first candidate because it gives the
editor a common Chromium runtime across macOS, Windows and Linux.

- Launch without a Rails process or network access. Keep Rails optional for
  connecting to a self-hosted instance later.
- Keep the renderer sandboxed with context isolation. Expose only the file
  operations needed for Open, Save and Save As through a narrow preload API.
- Verify native shortcuts, clipboard SVG, trackpad zoom, stylus input, focus
  loss during drags, high-DPI rendering and WebGL recovery on each platform.
  Replay the same editing sequences in the browser and desktop app and
  compare saved geometry, selection and undo.
- Measure startup, installer size, memory and frame times on a shared scene.
  Compare Tauri with the same checks if Electron's footprint is a problem.
  Choose the shell after the prototype.
- Before public distribution, test crash recovery, unsaved-change prompts,
  signed installers and updates.
