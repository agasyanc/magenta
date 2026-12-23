import type { AnimationKey, AnimationTrack } from "./animation"

export type KeyRef = { id: string, path: string[], key: AnimationKey }
export const keyId = ({ id, path, key }: KeyRef) => JSON.stringify([id, path, key.time])

// Prepare the entire edit before committing any owner. A move can pass through
// another selected key, but must never silently erase an unselected one.
export function editTracks(read: (id: string) => AnimationTrack[], remove: KeyRef[], insert: KeyRef[]) {
  const batches = new Map<string, AnimationTrack[]>()
  function tracks(id: string) {
    if (!batches.has(id)) batches.set(id, structuredClone(read(id)))
    return batches.get(id)!
  }
  for (const { id, path, key } of remove) {
    const track = tracks(id).find(t => JSON.stringify(t.path) === JSON.stringify(path))
    if (!track?.keys.some(k => k.time === key.time)) throw new Error("Key no longer exists")
    track.keys = track.keys.filter(k => k.time !== key.time)
  }
  for (const { id, path, key } of insert) {
    const list = tracks(id)
    let track = list.find(t => JSON.stringify(t.path) === JSON.stringify(path))
    if (!track) list.push(track = { path, keys: [] })
    if (track.keys.some(k => Math.abs(k.time - key.time) < 1e-9)) throw new Error("A key already exists at that time")
    track.keys.push(key)
  }
  for (const [id, list] of batches) batches.set(id, list.filter(t => t.keys.length))
  return batches
}

export function offsetKeys(keys: KeyRef[], delta: number, duration: number) {
  const first = Math.min(...keys.map(k => k.key.time))
  const last = Math.max(...keys.map(k => k.key.time))
  const shift = Math.min(duration - last, Math.max(-first, delta))
  return keys.map(({ id, path, key }) => ({
    id, path, key: { ...key, time: Math.max(0, Math.min(duration, Number((key.time + shift).toFixed(12)))) }
  }))
}
