import { useMemo, useState } from 'react'
import { Shuffle } from 'lucide-react'
import { exportBlocks, keepDraft } from '../app/actions'
import { setTool, toast, useStore } from '../app/store'
import { chordName } from '../theory/chords'
import { generateMany, getMood, MOODS } from '../theory/generate'
import { harmonicFunction } from '../theory/harmony'
import { blocksToNotes, blockStarts, totalBeats } from '../theory/music'
import { ROOTS } from '../theory/notes'
import { keyName, SCALES, harmonicScale } from '../theory/scales'
import { MeterPicker, PlayButton, useCurrent } from '../ui/chord'
import { Button, Empty, NumberField, Scroll, Segments, Select, Slider } from '../ui/kit'
import { toggle } from '../ui/music'

const LEVEL = ['Accords de la gamme', 'Avec emprunts', 'Avec dominantes secondaires', 'Tout est permis']
type Made = ReturnType<typeof generateMany>[number]

function Proposition({ made, name, bpm, id }: { made: Made; name: string; bpm: number; id: string }) {
  const meter = useStore((s) => s.settings.tools.mood.meter)
  const current = useCurrent(id, useMemo(() => blockStarts(made.blocks), [made]))
  const draft = { name, key: made.key, chords: made.blocks, blocks: made.blocks, bpm, meter }
  return (
    <article className="card made">
      <div className="row"><b>{name}</b><span className="muted">{keyName(made.key)}</span></div>
      <div className="strip">{made.blocks.map((block, i) => <span key={block.id} className={`${harmonicFunction(block, made.key)} ${i === current ? 'now' : ''}`} style={{ flexGrow: block.beats }}><strong>{chordName(block)}</strong><small>{made.romans[i]}</small></span>)}</div>
      <div className="row">
        <PlayButton id={id} onToggle={() => toggle(id, () => ({ tracks: [{ notes: blocksToNotes(made.blocks) }], bpm, beats: totalBeats(made.blocks), loop: true }))} />
        <Button onClick={() => keepDraft(draft, true)}>Modifier au Studio</Button>
        <Button tone="quiet" onClick={() => keepDraft(draft, false)}>Garder</Button>
        <Button tone="quiet" onClick={() => void exportBlocks(name, made.blocks, bpm, meter)}>Exporter</Button>
      </div>
      <details><summary>Pourquoi ces accords</summary><ul>{made.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul></details>
    </article>
  )
}

export default function Moods() {
  const options = useStore((s) => s.settings.tools.mood)
  const mood = getMood(options.mood)
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9))
  const [tempo, setTempo] = useState<number | null>(null)
  const bpm = tempo ?? Math.round((mood.bpm[0] + mood.bpm[1]) / 2)
  const change = (patch: Partial<typeof options>) => setTool('mood', patch)
  const made = useMemo(() => { try { return generateMany(options, seed) } catch (error) { window.api.log(`générateur : ${error}`); return [] } }, [options, seed])
  return (
    <div className="split">
      <Scroll name="moods" className="work pad">
        <div className="moods" role="group" aria-label="Ambiance">{MOODS.map((m) => <button key={m.id} type="button" aria-pressed={m.id === options.mood} onClick={() => { change({ mood: m.id, scale: null }); setTempo(null) }}>{m.name}</button>)}</div>
        <p className="lead">{mood.principle}</p>
        <div className="mades">{made.map((one, i) => <Proposition key={`${seed}-${i}`} id={`mood-${seed}-${i}`} made={one} name={`${mood.name} ${i + 1}`} bpm={bpm} />)}</div>
        {!made.length && <Empty title="Aucune proposition avec ces réglages" action={<Button onClick={() => { change({ scale: null, complexity: 1 }); toast('Réglages assouplis.') }}>Assouplir les réglages</Button>}>Cette gamme ne donne pas assez d’accords. Choisis une autre gamme ou augmente la complexité.</Empty>}
      </Scroll>
      <Scroll name="mood-side" className="side">
        <Button tone="primary" onClick={() => setSeed(Math.floor(Math.random() * 1e9))}><Shuffle />Autres propositions</Button>
        <h2>Réglages</h2>
        <Select label="Tonalité" value={options.root} options={ROOTS.map((root) => [root, root] as const)} onChange={(root) => change({ root })} />
        <Select label="Gamme" value={options.scale ?? ''} options={[['', 'Selon l’ambiance'], ...SCALES.filter((s) => harmonicScale(s.id)).map((s) => [s.id, s.name] as const)]} onChange={(scale) => change({ scale: scale || null })} />
        <NumberField label="Tempo" unit="BPM" min={20} max={300} value={bpm} tip={`Tempo habituel pour cette ambiance : ${mood.bpm.join(' à ')} BPM.`} onChange={setTempo} />
        <MeterPicker value={options.meter} onChange={(meter) => change({ meter })} />
        <Slider label="Nombre d’accords" min={2} max={12} value={options.count} show={String(options.count)} onChange={(count) => change({ count })} />
        <Slider label="Complexité" tip="Ouvre la porte à des accords de plus en plus éloignés de la gamme." min={0} max={3} value={options.complexity} show={LEVEL[options.complexity] ?? ''} onChange={(complexity) => change({ complexity })} />
        <Slider label="Notes ajoutées" tip="Tensions : septièmes, neuvièmes et plus." min={0} max={1} step={0.05} value={options.tensions} show={`${Math.round(options.tensions * 100)} %`} onChange={(tensions) => change({ tensions })} />
        <Segments label="Changements d’accord" tip="Densité harmonique : à quelle vitesse les accords changent." value={options.density} options={[[0, 'Lents'], [1, 'Réguliers'], [2, 'Variés']]} onChange={(density) => change({ density })} />
        <Segments label="Largeur" tip="Richesse des voicings : écart entre la note grave et la note aiguë." value={options.richness} options={[[0, 'Serrée'], [1, 'Aérée'], [2, 'Large']]} onChange={(richness) => change({ richness })} />
        <p className="muted small">Les propositions suivent des règles d’harmonie connues, avec une part de hasard. « Pourquoi ces accords » les explique.</p>
      </Scroll>
    </div>
  )
}
