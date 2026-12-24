import { heldKeys, onKeys } from './engine'
import { onPlayer, playingId, position } from './player'

// Une seule boucle d'affichage, active uniquement pendant la lecture.

type Frame = (beat: number, id: string) => void
const frames = new Set<Frame>()
let running = false
function loop() {
  const id = playingId()
  if (!id || !frames.size) { running = false; return }
  const beat = position()
  for (const frame of frames) frame(beat, id)
  requestAnimationFrame(loop)
}
const wake = () => { if (!running && playingId() && frames.size) { running = true; requestAnimationFrame(loop) } }
onPlayer(wake)
/** Appelé à chaque image pendant la lecture. */
export function onFrame(frame: Frame) { frames.add(frame); wake(); return () => { frames.delete(frame) } }

// ---- Touches à allumer sur les claviers affichés : celles que l'on joue, plus celles du lecteur.
let played: ReadonlySet<number> = new Set()
let lit: ReadonlySet<number> = new Set()
const listeners = new Set<() => void>()
const publish = () => { lit = new Set([...heldKeys(), ...played]); listeners.forEach((listener) => listener()) }
onKeys(publish)
export const litKeys = () => lit
export const onLit = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export function showPlayed(keys: number[]) {
  if (keys.length === played.size && keys.every((key) => played.has(key))) return
  played = new Set(keys)
  publish()
}
onPlayer(() => { if (!playingId()) showPlayed([]) })
