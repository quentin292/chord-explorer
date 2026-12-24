// Synthèse des instruments. Ce module ne connaît ni l'interface ni le contexte audio réel :
// on lui passe un contexte, il branche une voix sur la sortie donnée.

export type InstrumentId = 'piano' | 'electric' | 'rhodes' | 'soft' | 'analog' | 'pad' | 'pluck'
type Envelope = { attack: number; decay: number; sustain: number; release: number }
type Instrument = Envelope & {
  name: string
  gain: number
  /** Branche les sources sur `out` et les démarre à `when`. */
  build: (ctx: BaseAudioContext, out: AudioNode, midi: number, force: number, when: number) => AudioScheduledSourceNode[]
}
export type Voice = { midi: number; release: (at: number, seconds?: number) => void; ended: () => boolean }

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

function osc(ctx: BaseAudioContext, type: OscillatorType, hz: number, when: number, detune = 0) {
  const node = new OscillatorNode(ctx, { type, frequency: hz, detune })
  node.start(when)
  return node
}
const gain = (ctx: BaseAudioContext, value: number, out: AudioNode | AudioParam) => {
  const node = new GainNode(ctx, { gain: value })
  if (out instanceof AudioParam) node.connect(out)
  else node.connect(out)
  return node
}
/** Balayage exponentiel d'un réglage, de `from` vers `to`. */
function sweep(param: AudioParam, from: number, to: number, when: number, seconds: number) {
  param.setValueAtTime(from, when)
  param.setTargetAtTime(to, when, seconds / 3)
}
/** Modulation de fréquence : une onde en fait vibrer une autre, ce qui donne des timbres de lame et de cloche. */
function fm(ctx: BaseAudioContext, out: AudioNode, hz: number, ratio: number, from: number, to: number, seconds: number, when: number) {
  const carrier = osc(ctx, 'sine', hz, when)
  const modulator = osc(ctx, 'sine', hz * ratio, when)
  const depth = gain(ctx, 0, carrier.frequency)
  sweep(depth.gain, from * hz * ratio, to * hz * ratio, when, seconds)
  modulator.connect(depth)
  carrier.connect(out)
  return [carrier, modulator]
}
/** Panoramique lent, comme les haut-parleurs d'un piano électrique de scène. */
function autopan(ctx: BaseAudioContext, out: AudioNode, hz: number, depth: number, when: number) {
  const pan = new StereoPannerNode(ctx)
  const lfo = osc(ctx, 'sine', hz, when)
  lfo.connect(gain(ctx, depth, pan.pan))
  pan.connect(out)
  return [pan, lfo] as const
}
const lowpass = (ctx: BaseAudioContext, out: AudioNode, hz: number, q: number) => {
  const node = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: Math.min(hz, 18000), Q: q })
  node.connect(out)
  return node
}

// ---- Piano échantillonné : trois forces de frappe, une note enregistrée toutes les tierces mineures.
// Les niveaux ont été mesurés (tests/app/audio.mjs) pour qu'on n'entende pas le passage d'une couche à l'autre.
const LAYERS = [
  { file: 5, upTo: 0.45, level: 1.35 },
  { file: 8, upTo: 0.78, level: 1 },
  { file: 12, upTo: 1, level: 0.62 },
]
const SECONDS = 10
const samples = new Map<string, AudioBuffer>()
const layers = new Map<number, Promise<void>>()

async function loadLayer(file: number) {
  await Promise.all(Array.from({ length: 30 }, async (_, i) => {
    const midi = 21 + 3 * i
    const response = await fetch(`/piano/${file}/${midi}.mp3`)
    if (!response.ok) throw new Error(`Échantillon de piano introuvable : ${file}/${midi}`)
    // 32 kHz et dix secondes au plus : trois fois moins de mémoire, sans différence audible au piano.
    const full = await new OfflineAudioContext(2, 1, 32000).decodeAudioData(await response.arrayBuffer())
    const length = Math.min(full.length, SECONDS * full.sampleRate)
    const short = new AudioBuffer({ length, numberOfChannels: full.numberOfChannels, sampleRate: full.sampleRate })
    const fade = full.sampleRate
    for (let c = 0; c < full.numberOfChannels; c++) {
      const data = full.getChannelData(c).slice(0, length)
      for (let n = 1; n <= Math.min(fade, length); n++) data[length - n] *= n / fade
      short.copyToChannel(data, c)
    }
    samples.set(`${file}/${midi}`, short)
  }))
}
/** Charge une couche une seule fois. Après un échec, la prochaine demande réessaie. */
function needLayer(file: number): Promise<void> {
  const known = layers.get(file)
  if (known) return known
  const promise = loadLayer(file).catch((error) => { layers.delete(file); throw error })
  layers.set(file, promise)
  return promise
}
/** Charge la couche moyenne : le piano est jouable. Les deux autres (130 Mo) attendent la première note douce ou forte. */
export const loadPiano = () => needLayer(8)

function piano(ctx: BaseAudioContext, out: AudioNode, midi: number, force: number, when: number): AudioScheduledSourceNode[] {
  const base = Math.min(108, Math.max(21, 21 + 3 * Math.round((midi - 21) / 3)))
  const wanted = LAYERS.find((layer) => force <= layer.upTo) ?? LAYERS[2]
  // En attendant la bonne couche, la moyenne la remplace.
  needLayer(wanted.file).catch(() => {})
  const layer = samples.has(`${wanted.file}/${base}`) ? wanted : LAYERS[1]
  const buffer = samples.get(`${layer.file}/${base}`)
  if (!buffer) {
    // Le piano se charge encore : la note part dès qu'il est prêt.
    const late: AudioScheduledSourceNode[] = []
    loadPiano().then(() => { late.push(...piano(ctx, out, midi, force, when)) }, () => {})
    return late
  }
  const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: 2 ** ((midi - base) / 12) })
  source.connect(gain(ctx, layer.level, out))
  source.start(when)
  return [source]
}

export const INSTRUMENTS: Record<InstrumentId, Instrument> = {
  piano: { name: 'Piano acoustique', attack: 0.001, decay: 0, sustain: 1, release: 0.35, gain: 3.2, build: piano },
  electric: {
    name: 'Piano électrique', attack: 0.002, decay: 2.4, sustain: 0.12, release: 0.3, gain: 0.7,
    build(ctx, out, midi, force, when) {
      const hz = frequency(midi)
      const [pan, lfo] = autopan(ctx, out, 5.4, 0.25, when)
      // Un rapport de 2 ne crée que des harmoniques impairs : le son un peu nasal d'une lame.
      return [lfo, ...fm(ctx, pan, hz, 2, 0.35 + 1.5 * force, 0.12, 0.9, when)]
    },
  },
  rhodes: {
    name: 'Rhodes', attack: 0.003, decay: 3.2, sustain: 0.18, release: 0.4, gain: 0.7,
    build(ctx, out, midi, force, when) {
      const hz = frequency(midi)
      const [pan, lfo] = autopan(ctx, out, 1.1, 0.45, when)
      const tine = gain(ctx, 0, pan)
      sweep(tine.gain, 0.1 * force * Math.min(1, 700 / hz), 0, when, 0.35)
      return [lfo, ...fm(ctx, pan, hz, 1, 0.25 + 0.95 * force, 0.18, 1.6, when), ...fm(ctx, tine, hz * 7, 1, 0.3, 0, 0.2, when)]
    },
  },
  soft: {
    name: 'Synthé doux', attack: 0.03, decay: 0.8, sustain: 0.65, release: 0.45, gain: 0.65,
    build(ctx, out, midi, force, when) {
      const hz = frequency(midi)
      const filter = lowpass(ctx, out, hz * 2 + 500 + 2200 * force, 0.5)
      const waves = [osc(ctx, 'triangle', hz, when, -5), osc(ctx, 'triangle', hz, when, 5), osc(ctx, 'sine', hz / 2, when)]
      waves.forEach((wave, i) => wave.connect(gain(ctx, i === 2 ? 0.25 : 0.5, filter)))
      return waves
    },
  },
  analog: {
    name: 'Synthé analogique', attack: 0.008, decay: 0.6, sustain: 0.6, release: 0.25, gain: 0.9,
    build(ctx, out, midi, force, when) {
      const hz = frequency(midi)
      const filter = lowpass(ctx, out, 1000, 4)
      sweep(filter.frequency, Math.min(14000, hz * 3 + 1200 + 5200 * force), hz * 2 + 350 + 500 * force, when, 0.5)
      const waves = [osc(ctx, 'sawtooth', hz, when, -8), osc(ctx, 'sawtooth', hz, when, 7), osc(ctx, 'square', hz / 2, when)]
      waves.forEach((wave, i) => wave.connect(gain(ctx, i === 2 ? 0.22 : 0.4, filter)))
      return waves
    },
  },
  pad: {
    name: 'Pad atmosphérique', attack: 0.7, decay: 2, sustain: 0.85, release: 1.9, gain: 1.3,
    build(ctx, out, midi, force, when) {
      const hz = frequency(midi)
      const filter = lowpass(ctx, out, 600, 0.8)
      sweep(filter.frequency, hz + 250, hz * 2 + 700 + 1300 * force, when, 2.5)
      const drift = osc(ctx, 'sine', 0.17, when)
      drift.connect(gain(ctx, 220, filter.frequency))
      const waves = [-13, -5, 6, 12].map((detune, i) => {
        const pan = new StereoPannerNode(ctx, { pan: i % 2 ? 0.7 : -0.7 })
        pan.connect(filter)
        const wave = osc(ctx, 'sawtooth', hz, when, detune)
        wave.connect(gain(ctx, 0.3, pan))
        return wave
      })
      return [drift, ...waves]
    },
  },
  pluck: {
    name: 'Pluck', attack: 0.001, decay: 0.9, sustain: 0, release: 0.25, gain: 1.1,
    build(ctx, out, midi, force, when) {
      const hz = frequency(midi)
      const filter = lowpass(ctx, out, 1000, 2)
      sweep(filter.frequency, Math.min(16000, hz * 4 + 1500 + 6500 * force), hz + 150, when, 0.4)
      const waves = [osc(ctx, 'sawtooth', hz, when, -4), osc(ctx, 'square', hz, when, 4)]
      waves.forEach((wave) => wave.connect(gain(ctx, 0.45, filter)))
      return waves
    },
  },
}

/** Démarre une note. `velocity` va de 1 à 127. */
export function startVoice(ctx: BaseAudioContext, out: AudioNode, id: InstrumentId, midi: number, velocity: number, when: number): Voice {
  const instrument = INSTRUMENTS[id]
  const force = velocity / 127
  const { attack, release } = instrument
  const peak = instrument.gain * force ** 1.4
  const amp = gain(ctx, 0, out)
  amp.gain.setValueAtTime(0, when)
  amp.gain.linearRampToValueAtTime(peak, when + attack)
  if (instrument.decay) amp.gain.setTargetAtTime(peak * instrument.sustain, when + attack, instrument.decay / 3)
  const sources = instrument.build(ctx, amp, midi, force, when)
  let end = Infinity
  return {
    midi,
    release(at, seconds = release) {
      if (at < when) {
        // Lecture arrêtée avant que cette note programmée ne démarre.
        end = at
        amp.disconnect()
        for (const source of sources) source.stop(at)
        return
      }
      const from = Math.max(at, when + 0.005)
      if (from >= end) return
      amp.gain.cancelAndHoldAtTime(from)
      amp.gain.setTargetAtTime(0, from, seconds / 5)
      end = from + seconds * 1.6 + 0.02
      for (const source of sources) source.stop(end)
    },
    ended: () => ctx.currentTime >= end,
  }
}
