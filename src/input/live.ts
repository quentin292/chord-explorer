import { useSyncExternalStore } from 'react'
import { allNotesOff, noteOff, noteOn, setPedal, type Pedal } from '../audio/engine'
import type { MidiMessage } from './midi'

/** Ce que le clavier MIDI envoie en ce moment, pour l'afficher. */
type Live = { velocity: number | null; pedals: Record<Pedal, boolean> }
const rest: Live = { velocity: null, pedals: { sustain: false, sostenuto: false, soft: false } }
let live = rest
const listeners = new Set<() => void>()
const update = (next: Partial<Live>) => { live = { ...live, ...next }; listeners.forEach((listener) => listener()) }
export const useLive = () => useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => live)

export function onMidiMessage(message: MidiMessage) {
  if (message.type === 'on') { noteOn(message.midi, message.velocity); update({ velocity: message.velocity }) }
  else if (message.type === 'off') noteOff(message.midi)
  else if (message.type === 'pedal') { setPedal(message.pedal, message.down); update({ pedals: { ...live.pedals, [message.pedal]: message.down } }) }
  else {
    // Clavier débranché : ni note ni pédale ne doit rester active.
    for (const pedal of ['sustain', 'sostenuto', 'soft'] as const) setPedal(pedal, false)
    allNotesOff()
    update(rest)
  }
}
