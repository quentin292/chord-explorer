// Clavier d'ordinateur. On lit la position physique des touches (event.code) :
// le dessin est donc le même en AZERTY et en QWERTY, seules les lettres affichées changent.

export type Keymap = Record<string, number>
export type Layout = 'azerty' | 'qwerty'

const LOW = 'KeyZ KeyS KeyX KeyD KeyC KeyV KeyG KeyB KeyH KeyN KeyJ KeyM Comma KeyL Period Semicolon Slash'.split(' ')
const HIGH = 'KeyQ Digit2 KeyW Digit3 KeyE KeyR Digit5 KeyT Digit6 KeyY Digit7 KeyU KeyI Digit9 KeyO Digit0 KeyP BracketLeft Equal BracketRight'.split(' ')
/** Même disposition que FL Studio : demi-tons au-dessus du do de départ. */
export const DEFAULT_KEYMAP: Keymap = Object.fromEntries([...LOW.map((code, i) => [code, i]), ...HIGH.map((code, i) => [code, 12 + i])])

const QWERTY: Record<string, string> = { Comma: ',', Period: '.', Semicolon: ';', Slash: '/', BracketLeft: '[', BracketRight: ']', Equal: '=', Minus: '-', Quote: "'", Backquote: '`', Backslash: '\\', IntlBackslash: '<' }
const AZERTY: Record<string, string> = {
  KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyZ: 'W', KeyM: ',', Semicolon: 'M', Comma: ';', Period: ':', Slash: '!', BracketLeft: '^', BracketRight: '$', Equal: '=', Minus: ')', Quote: 'ù', Backquote: '²', Backslash: '*', IntlBackslash: '<',
  Digit1: '&', Digit2: 'é', Digit3: '"', Digit4: "'", Digit5: '(', Digit6: '-', Digit7: 'è', Digit8: '_', Digit9: 'ç', Digit0: 'à',
}
export const keyLabel = (code: string, layout: Layout) => (layout === 'azerty' ? AZERTY[code] : undefined) ?? QWERTY[code] ?? code.replace(/^(Key|Digit|Numpad)/, '')

/** Disposition réelle du clavier de l'utilisateur, quand Windows la donne. */
export async function detectLayout(): Promise<Layout> {
  const map = await (navigator as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard?.getLayoutMap().catch(() => undefined)
  return map && map.get('KeyQ') !== 'a' ? 'qwerty' : 'azerty'
}

const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(TEXTAREA|SELECT)$/.test(target.tagName) || (target instanceof HTMLInputElement && !['range', 'checkbox', 'radio', 'button'].includes(target.type)))

export type ComputerKeyboard = { enabled: () => boolean; keymap: () => Keymap; base: () => number; on: (midi: number) => void; off: (midi: number) => void }

export function attachComputerKeyboard(options: ComputerKeyboard): () => void {
  // On retient la note lancée par chaque touche : changer d'octave en jouant ne laisse aucune note bloquée.
  const pressed = new Map<string, number>()
  const keydown = (event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || typing(event.target) || !options.enabled()) return
    const step = options.keymap()[event.code]
    if (step === undefined || pressed.has(event.code)) return
    event.preventDefault()
    const midi = options.base() + step
    pressed.set(event.code, midi)
    options.on(midi)
  }
  const release = (code: string) => {
    const midi = pressed.get(code)
    if (midi === undefined) return
    pressed.delete(code)
    if (![...pressed.values()].includes(midi)) options.off(midi)
  }
  const keyup = (event: KeyboardEvent) => release(event.code)
  const blur = () => [...pressed.keys()].forEach(release)
  window.addEventListener('keydown', keydown)
  window.addEventListener('keyup', keyup)
  window.addEventListener('blur', blur)
  return () => { blur(); window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup); window.removeEventListener('blur', blur) }
}
export { typing as isTyping }
