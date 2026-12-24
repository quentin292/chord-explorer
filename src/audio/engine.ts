import { loadPiano, startVoice, type InstrumentId, type Shape, type Voice } from './instruments'

// Moteur temps réel. L'interface ne fait qu'appeler noteOn / noteOff et lire les touches tenues.

export type Sound = Shape & {
  instrument: InstrumentId
  volume: number
  /** Force des notes jouées à la souris ou au clavier d'ordinateur. Un clavier MIDI envoie la sienne. */
  velocity: number
  reverb: number
  sustain: boolean
}
export type Latency = 'interactive' | 'balanced' | 'playback'
export type Pedal = 'sustain' | 'sostenuto' | 'soft'

declare global {
  interface AudioParam { cancelAndHoldAtTime(time: number): AudioParam }
  interface AudioContext { setSinkId(id: string): Promise<void> }
}

const MAX_VOICES = 64
let ctx: AudioContext | undefined
let bus: GainNode, wet: GainNode, master: GainNode
let sound: Sound = { instrument: 'piano', volume: 0.7, velocity: 90, attack: null, release: null, reverb: 0.2, sustain: false }
let output = { latency: 'interactive' as Latency, device: '' }
let report = (_message: string, _error: unknown) => {}
/** Pannes survenues hors d'une action de l'utilisateur : l'interface les affiche. */
export const onAudioProblem = (listener: typeof report) => { report = listener }

const voices = new Set<Voice>()
const down = new Map<number, Voice>()
/** Notes relâchées, mais encore tenues par une pédale. */
const held = new Map<number, Voice>()
const latched = new Set<number>()
const pedals = { sustain: false, sostenuto: false, soft: false }

let keys: ReadonlySet<number> = new Set()
const listeners = new Set<() => void>()
const publish = () => { keys = new Set(down.keys()); listeners.forEach((listener) => listener()) }
export const heldKeys = () => keys
export const onKeys = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

/** Salle artificielle : un bruit stéréo qui s'éteint, de plus en plus sourd. */
export function impulse(context: BaseAudioContext, seconds = 2.4): AudioBuffer {
  const length = Math.round(seconds * context.sampleRate)
  const buffer = context.createBuffer(2, length, context.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    let smooth = 0
    for (let i = 0; i < length; i++) {
      const t = i / length
      smooth += (Math.random() * 2 - 1 - smooth) * (0.75 - 0.6 * t)
      data[i] = smooth * Math.exp(-6 * t) * Math.min(1, i / (0.012 * context.sampleRate))
    }
  }
  return buffer
}

export function audio(): AudioContext {
  if (ctx) return ctx
  ctx = new AudioContext({ latencyHint: output.latency })
  // Le limiteur empêche la saturation quand beaucoup de notes sonnent ensemble.
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -6, knee: 4, ratio: 16, attack: 0.002, release: 0.12 })
  master = new GainNode(ctx, { gain: sound.volume ** 2 })
  bus = new GainNode(ctx, { gain: 0.32 })
  wet = new GainNode(ctx, { gain: sound.reverb })
  bus.connect(master)
  bus.connect(new ConvolverNode(ctx, { buffer: impulse(ctx) })).connect(wet).connect(master)
  master.connect(limiter).connect(ctx.destination)
  return ctx
}

let lost = false
/** Une sortie débranchée passe le son à celle de Windows ; rebranchée, elle le reprend. */
async function followDevice() {
  const context = audio()
  try {
    await context.setSinkId(output.device)
    lost = false
  } catch (error) {
    if (!lost) report('La sortie audio choisie n’est pas branchée. Le son passe par celle de Windows.', error)
    lost = true
    await context.setSinkId('').catch(() => {})
  }
}
navigator.mediaDevices?.addEventListener('devicechange', () => { if (ctx && output.device) void followDevice() })

export function configureSound(next: Sound) {
  if (sound.sustain && !next.sustain && !pedals.sustain) releaseHeld()
  sound = next
  if (next.instrument === 'piano') void loadPiano().catch((error) => report('Les sons du piano n’ont pas pu être chargés. Choisis un autre instrument, ou relance le logiciel.', error))
  if (!ctx) return
  master.gain.setTargetAtTime(next.volume ** 2, ctx.currentTime, 0.02)
  wet.gain.setTargetAtTime(next.reverb, ctx.currentTime, 0.02)
}

/** Change la sortie ou la latence. */
export async function configureOutput(latency: Latency, device: string): Promise<void> {
  if (latency !== output.latency && ctx) {
    allNotesOff()
    void ctx.close()
    ctx = undefined
  }
  output = { latency, device }
  lost = false
  await followDevice()
}

/** Délai entre une touche et le son, en millisecondes, mesuré par le système. */
export const latencyMs = () => { const context = audio(); return Math.round((context.baseLatency + context.outputLatency) * 1000) }

let idle: ReturnType<typeof setTimeout> | undefined
/** Après deux minutes de silence, la carte son est libérée. La note suivante la réveille. */
function sleepLater() {
  clearTimeout(idle)
  idle = setTimeout(() => { if ([...voices].every((v) => v.ended())) void ctx?.suspend(); else sleepLater() }, 120_000)
}

/** Démarre une voix à un instant donné : c'est aussi ce qu'utilise le lecteur. */
export function voice(midi: number, velocity: number, when: number, instrument: InstrumentId = sound.instrument): Voice {
  const context = audio()
  sleepLater()
  if (context.state === 'suspended') void context.resume()
  for (const old of voices) if (old.ended()) voices.delete(old)
  if (voices.size >= MAX_VOICES) {
    const [oldest] = voices
    oldest.release(context.currentTime, 0.03)
    voices.delete(oldest)
  }
  // L'attaque et la relâche réglées ne valent que pour l'instrument choisi.
  const started = startVoice(context, bus, instrument, midi, velocity, when, instrument === sound.instrument ? sound : { attack: null, release: null })
  voices.add(started)
  return started
}

export function noteOn(midi: number, velocity = sound.velocity) {
  if (midi < 0 || midi > 127) return
  const now = audio().currentTime
  down.get(midi)?.release(now, 0.05)
  held.get(midi)?.release(now, 0.15)
  held.delete(midi)
  down.set(midi, voice(midi, Math.max(1, Math.round(pedals.soft ? velocity * 0.65 : velocity)), now))
  publish()
}

export function noteOff(midi: number) {
  const playing = down.get(midi)
  if (!playing) return
  down.delete(midi)
  if (sound.sustain || pedals.sustain || latched.has(midi)) held.set(midi, playing)
  else playing.release(audio().currentTime)
  publish()
}

function releaseHeld() {
  const now = audio().currentTime
  for (const [midi, playing] of held) if (!latched.has(midi)) { playing.release(now); held.delete(midi) }
}

export function setPedal(pedal: Pedal, pressed: boolean) {
  pedals[pedal] = pressed
  if (pedal === 'sostenuto') {
    latched.clear()
    if (pressed) for (const midi of down.keys()) latched.add(midi)
  }
  if (!pressed && !pedals.sustain && !sound.sustain) releaseHeld()
}

export function allNotesOff() {
  if (!ctx) return
  latched.clear()
  for (const playing of voices) playing.release(ctx.currentTime, 0.08)
  voices.clear(); down.clear(); held.clear()
  publish()
}
