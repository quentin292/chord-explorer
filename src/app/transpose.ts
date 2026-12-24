import type { Key } from '../theory/scales'
import { transposeProgression } from '../theory/voices'
import { currentProgression, editProgression, toast } from './store'

/** Changer la tonalité ne touche pas aux accords. Si la tonique change, on propose de les transposer. */
export function transposeWithToast(key: Key) {
  const from = currentProgression().key
  editProgression({ key })
  const p = currentProgression()
  if (key.root === from.root || !p.chords.length) return
  toast('Tonalité changée. Les accords n’ont pas bougé.', { action: { label: 'Les transposer', run: () => editProgression((now) => transposeProgression(now, key.root, from.root)) } })
}
