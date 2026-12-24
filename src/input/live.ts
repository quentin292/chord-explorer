import { allNotesOff, noteOff, noteOn, setPedal } from '../audio/engine'
import type { MidiMessage } from './midi'

export function onMidiMessage(message: MidiMessage) {
  if (message.type === 'on') noteOn(message.midi, message.velocity)
  else if (message.type === 'off') noteOff(message.midi)
  else if (message.type === 'pedal') setPedal(message.pedal, message.down)
  // Clavier débranché : ni note ni pédale ne doit rester active.
  else allNotesOff()
}
