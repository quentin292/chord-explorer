// Clavier MIDI externe, par l'interface Web MIDI de Chromium.
import type { Pedal } from '../audio/engine'

export type MidiMessage = { type: 'on'; midi: number; velocity: number } | { type: 'off'; midi: number } | { type: 'pedal'; pedal: Pedal; down: boolean } | { type: 'panic' }

const PEDALS: Record<number, Pedal> = { 64: 'sustain', 66: 'sostenuto', 67: 'soft' }

export function parseMidiMessage(data: ArrayLike<number>): MidiMessage | null {
  const [status, a, b] = [data[0] >> 4, data[1], data[2]]
  // Beaucoup de claviers envoient « note jouée, force 0 » pour dire « note relâchée ».
  if (status === 9 && b > 0) return { type: 'on', midi: a, velocity: b }
  if (status === 8 || status === 9) return { type: 'off', midi: a }
  if (status === 11 && PEDALS[a]) return { type: 'pedal', pedal: PEDALS[a], down: b >= 64 }
  if (status === 11 && (a === 120 || a === 123)) return { type: 'panic' }
  return null
}

export type MidiInput = { id: string; name: string }
export type MidiState = { status: 'waiting' | 'ready' | 'unavailable'; inputs: MidiInput[]; active: string | null; error?: string }

let state: MidiState = { status: 'waiting', inputs: [], active: null }
const listeners = new Set<() => void>()
export const midiState = () => state
export const onMidiState = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const update = (next: Partial<MidiState>) => { state = { ...state, ...next }; listeners.forEach((listener) => listener()) }

let access: MIDIAccess | undefined
let wanted = ''
let handler: (message: MidiMessage) => void = () => {}

/** `preferred` : nom du clavier choisi, ou vide pour prendre le premier branché. */
export function selectMidiInput(preferred: string) {
  wanted = preferred
  if (!access) return
  const inputs = [...access.inputs.values()].filter((input) => input.state === 'connected')
  const active = inputs.find((input) => input.name === wanted) ?? (wanted ? undefined : inputs[0])
  // Un clavier débranché en pleine note ne doit pas la laisser sonner.
  if (state.active && state.active !== active?.id) handler({ type: 'panic' })
  for (const input of access.inputs.values()) input.onmidimessage = input === active ? (event) => { const message = event.data && parseMidiMessage(event.data); if (message) handler(message) } : null
  update({ status: 'ready', inputs: inputs.map(({ id, name }) => ({ id, name: name ?? 'Clavier MIDI' })), active: active?.id ?? null })
}

export async function startMidi(onMessage: (message: MidiMessage) => void, preferred: string) {
  handler = onMessage
  wanted = preferred
  try {
    access = await navigator.requestMIDIAccess()
    access.onstatechange = () => selectMidiInput(wanted)
    selectMidiInput(wanted)
  } catch (error) {
    update({ status: 'unavailable', error: String(error) })
  }
}
