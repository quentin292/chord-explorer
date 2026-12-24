import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { INSTRUMENTS, type InstrumentId } from '../audio/instruments'
import { setSettings, setSound, useStore } from '../app/store'
import { Button, Select } from './kit'

type KnobProps = { label: string; value: number; show: string; onChange: (value: number) => void; initial: number; tip: string }
/** Potentiomètre : glisser vers le haut ou le bas, molette, flèches. Double clic pour revenir au réglage de départ. */
export function Knob({ label, value, show, onChange, initial, tip }: KnobProps) {
  const start = useRef<{ y: number; value: number } | null>(null)
  const set = (next: number) => onChange(Math.min(1, Math.max(0, next)))
  const down = (event: PointerEvent<HTMLDivElement>) => { event.currentTarget.setPointerCapture(event.pointerId); start.current = { y: event.clientY, value } }
  const move = (event: PointerEvent) => { if (start.current) set(start.current.value + (start.current.y - event.clientY) / (event.shiftKey ? 600 : 160)) }
  const key = (event: KeyboardEvent) => {
    const step = { ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02, Home: -1, End: 1 }[event.key]
    if (step) { event.preventDefault(); set(value + step) }
  }
  const angle = -135 + 270 * value
  const point = (degrees: number) => { const a = ((degrees - 90) * Math.PI) / 180; return `${33 + 30 * Math.cos(a)} ${33 + 30 * Math.sin(a)}` }
  const arc = (from: number, to: number) => `M${point(from)}A30 30 0 ${to - from > 180 ? 1 : 0} 1 ${point(to)}`
  return (
    <div className="knob" data-tip={`${tip} Double clic : réglage de départ.`}>
      <div className="dial" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-valuetext={show}
        onPointerDown={down} onPointerMove={move} onPointerUp={() => { start.current = null }} onPointerCancel={() => { start.current = null }} onDoubleClick={() => onChange(initial)} onKeyDown={key} onWheel={(e) => set(value - Math.sign(e.deltaY) * 0.03)}>
        <svg viewBox="0 0 66 66" aria-hidden="true"><path d={arc(-135, 135)} className="track" />{value > 0.005 && <path d={arc(-135, angle)} className="fill" />}</svg>
        <b style={{ transform: `rotate(${angle}deg)` }} />
      </div>
      <div><span>{label}</span> <strong>{show}</strong></div>
    </div>
  )
}

export const INSTRUMENT_OPTIONS = (Object.keys(INSTRUMENTS) as InstrumentId[]).map((id) => [id, INSTRUMENTS[id].name] as const)

// Durées réglées sur une échelle qui laisse de la finesse aux valeurs courtes.
const curve = (seconds: number, min: number, max: number) => Math.log(Math.max(min, seconds) / min) / Math.log(max / min)
const uncurve = (value: number, min: number, max: number) => min * (max / min) ** value
const duration = (seconds: number) => (seconds < 0.1 ? `${Math.round(seconds * 1000)} ms` : `${seconds.toFixed(1).replace('.', ',')} s`)
const percent = (value: number) => `${Math.round(value * 100)} %`

export function SoundDeck() {
  const sound = useStore((s) => s.settings.sound)
  const base = INSTRUMENTS[sound.instrument]
  const attack = sound.attack ?? base.attack
  const release = sound.release ?? base.release
  return (
    <section className="deck" aria-label="Réglages du son">
      <div className="deck-side">
        <Select label="Instrument" value={sound.instrument} options={INSTRUMENT_OPTIONS} onChange={(instrument) => setSound({ instrument, attack: null, release: null })} />
        <Button on={sound.sustain} tip="Les notes continuent de sonner après avoir relâché la touche, comme avec la pédale d’un piano." onClick={() => setSound({ sustain: !sound.sustain })}>Maintien</Button>
      </div>
      <Knob label="Volume" value={sound.volume} show={percent(sound.volume)} initial={0.7} tip="Volume général." onChange={(volume) => setSound({ volume })} />
      <Knob label="Vélocité" value={sound.velocity / 127} show={String(sound.velocity)} initial={90 / 127} tip="Force des notes jouées à la souris ou au clavier de l’ordinateur." onChange={(v) => setSound({ velocity: Math.max(1, Math.round(v * 127)) })} />
      <Knob label="Attaque" value={curve(attack, 0.001, 3)} show={duration(attack)} initial={curve(base.attack, 0.001, 3)} tip="Temps que met le son à apparaître." onChange={(v) => setSound({ attack: uncurve(v, 0.001, 3) })} />
      <Knob label="Relâche" value={curve(release, 0.05, 5)} show={duration(release)} initial={curve(base.release, 0.05, 5)} tip="Temps que met le son à s’éteindre quand tu relâches la touche." onChange={(v) => setSound({ release: uncurve(v, 0.05, 5) })} />
      <Knob label="Réverbération" value={sound.reverb} show={percent(sound.reverb)} initial={0.2} tip="Taille de la salle dans laquelle on croit entendre le son." onChange={(reverb) => setSound({ reverb })} />
    </section>
  )
}

export function PartInstrument({ part }: { part: 'melody' | 'bass' }) {
  const parts = useStore((s) => s.settings.parts)
  return <Select label="Instrument" value={parts[part]} options={INSTRUMENT_OPTIONS} onChange={(instrument) => setSettings({ parts: { ...parts, [part]: instrument } })} />
}

const NEEDLE = { cx: 146, cy: 214, r: 130 }
const at = (degrees: number, r: number) => { const a = ((degrees - 90) * Math.PI) / 180; return [NEEDLE.cx + r * Math.cos(a), NEEDLE.cy + r * Math.sin(a)] }
/** Cadran à aiguille : dissonance d'un accord, de calme à tendu. */
export function Meter({ value }: { value: number }) {
  const [a, b, c] = [at(-48, NEEDLE.r), at(19, NEEDLE.r), at(48, NEEDLE.r)]
  return (
    <div className="meter" role="img" aria-label={`Tension de l’accord : ${Math.round(value * 100)} sur 100`} data-tip="Tension de l’accord seul, mesurée sur ses intervalles. Les demi-tons, le triton et la quinte augmentée la font monter.">
      <svg viewBox="0 0 292 220" aria-hidden="true">
        {Array.from({ length: 21 }, (_, i) => { const d = -48 + 4.8 * i; const [p, q] = [at(d, NEEDLE.r), at(d, NEEDLE.r + (i % 5 ? 8 : 15))]; return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} className={i > 14 ? 'hot' : ''} strokeWidth={i % 5 ? 1.2 : 2} /> })}
        <path d={`M${a}A${NEEDLE.r} ${NEEDLE.r} 0 0 1 ${b}`} strokeWidth="1.6" />
        <path d={`M${b}A${NEEDLE.r} ${NEEDLE.r} 0 0 1 ${c}`} strokeWidth="4" className="hot" />
        {[['Calme', -41], ['Coloré', 0], ['Tendu', 41]].map(([label, d]) => { const p = at(Number(d), NEEDLE.r + 27); return <text key={label} x={p[0]} y={p[1]} transform={`rotate(${Number(d) * 0.55} ${p})`} className={Number(d) > 20 ? 'hot' : ''}>{label}</text> })}
        <g className="needle" style={{ transform: `rotate(${-48 + 96 * value}deg)`, transformOrigin: `${NEEDLE.cx}px ${NEEDLE.cy}px` }}><line x1={NEEDLE.cx} y1={NEEDLE.cy} x2={NEEDLE.cx} y2={NEEDLE.cy - NEEDLE.r - 4} strokeWidth="2" /></g>
        <path d="M108 220a38 38 0 0 1 76 0z" className="hub" />
      </svg>
    </div>
  )
}
