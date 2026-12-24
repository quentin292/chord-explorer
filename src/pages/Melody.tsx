import { useState } from 'react'
import { Shuffle, WandSparkles } from 'lucide-react'
import { exportProgression, replacePart } from '../app/actions'
import { editProgression, go, setTool, toast, undo, useProgression, useStore } from '../app/store'
import { generateMelody } from '../theory/melody'
import { barBeats, lastBeat, totalBeats, type Note } from '../theory/music'
import { midiName } from '../theory/notes'
import { keyName } from '../theory/scales'
import { PartInstrument } from '../ui/controls'
import { Button, Scroll, Slider } from '../ui/kit'
import { playNotes } from '../ui/music'
import { Roll } from '../ui/Roll'
import { PlayButton } from '../ui/chord'

const seed = () => Math.floor(Math.random() * 1e9)
const percent = (value: number) => `${Math.round(value * 100)} %`

export default function Melody() {
  const p = useProgression()
  const options = useStore((s) => s.settings.tools.melody)
  const instrument = useStore((s) => s.settings.parts.melody)
  const middleC = useStore((s) => s.settings.middleC)
  const [ideas, setIdeas] = useState<{ for: string; list: Note[][]; chosen: number }>({ for: '', list: [], chosen: 0 })
  const [range, setRange] = useState<[number, number] | null>(null)
  const bar = barBeats(p.meter)
  const change = (patch: Partial<typeof options>) => setTool('melody', patch)
  const settings = { key: p.key, blocks: p.chords, bar, ...options }
  const make = () => {
    const list = Array.from({ length: 3 }, () => generateMelody(settings, seed()))
    setIdeas({ for: p.id, list, chosen: 0 })
    setRange(null)
    replacePart('melody', list[0], 'Mélodie remplacée.')
  }
  const partial = range && range[0] * bar < Math.max(options.bars * bar, lastBeat(p.melody)) ? range : null
  const remake = () => {
    if (!partial) return
    editProgression({ melody: generateMelody({ ...settings, bars: Math.max(options.bars, partial[1]) }, seed(), [...p.melody].sort((a, b) => a.start - b.start), partial) })
    toast('Passage refait.', { action: { label: 'Annuler', run: undo } })
  }
  const beats = Math.max(options.bars * bar, totalBeats(p.chords), Math.ceil(lastBeat(p.melody) / bar - 1e-6) * bar)
  if (!p.chords.length) return <div className="empty tall"><h3>Il faut d’abord des accords</h3><p>La mélodie s’appuie sur les accords de « {p.name} », qui est encore vide.</p><div className="row"><Button tone="primary" onClick={() => go('studio')}>Aller au Studio</Button><Button onClick={() => go('moods')}>Partir d’une ambiance</Button></div></div>
  const shown = ideas.for === p.id ? ideas : null
  return (
    <div className="split">
      <div className="work">
        <div className="bar"><h1 className="small-title">Mélodie de « {p.name} »</h1><span className="muted grow">{keyName(p.key)}</span>
          {shown && <div className="segments" role="group" aria-label="Propositions">{shown.list.map((notes, i) => <button key={i} type="button" aria-pressed={i === shown.chosen} data-tip="Choisir cette proposition" onClick={() => { setIdeas({ ...shown, chosen: i }); editProgression({ melody: notes }) }}>Idée {i + 1}</button>)}</div>}
        </div>
        <Roll notes={p.melody} low={options.low} high={options.high} beats={beats} bar={bar} blocks={p.chords} tonality={p.key} range={range} onRange={setRange} onChange={(melody, merge) => editProgression({ melody }, merge)} />
      </div>
      <Scroll name="melody-side" className="side">
        <Button tone="primary" onClick={make}><WandSparkles />Proposer trois mélodies</Button>
        <Button disabled={!partial || !p.melody.length} tip="Clique sur les numéros de mesure, en haut de l’éditeur, pour choisir un passage." onClick={remake}><Shuffle />{partial ? `Refaire ${partial[1] - partial[0] > 1 ? `les mesures ${partial[0] + 1} à ${partial[1]}` : `la mesure ${partial[0] + 1}`}` : 'Refaire un passage'}</Button>
        <h2>Réglages</h2>
        <Slider label="Longueur" min={1} max={32} value={options.bars} show={`${options.bars} mesure${options.bars > 1 ? 's' : ''}`} onChange={(bars) => change({ bars })} />
        <Slider label="Densité" tip="Nombre de notes." min={0} max={1} step={0.05} value={options.density} show={percent(options.density)} onChange={(density) => change({ density })} />
        <Slider label="Complexité" tip="Sauts, décalages et notes extérieures à l’accord." min={0} max={1} step={0.05} value={options.complexity} show={percent(options.complexity)} onChange={(complexity) => change({ complexity })} />
        <Slider label="Note la plus basse" min={36} max={84} value={options.low} show={midiName(options.low, middleC)} onChange={(low) => change({ low, high: Math.max(options.high, low + 7) })} />
        <Slider label="Note la plus haute" min={43} max={96} value={options.high} show={midiName(options.high, middleC)} onChange={(high) => change({ high, low: Math.min(options.low, high - 7) })} />
        <p className="muted small">Ces réglages servent à la prochaine proposition.</p>
        <PartInstrument part="melody" />
        <h2>Écouter et exporter</h2>
        <div className="row"><PlayButton id="melody-only" label="Mélodie seule" onToggle={() => playNotes('melody-only', p.melody, p.bpm, instrument)} /><Button tone="quiet" disabled={!p.melody.length} onClick={() => void exportProgression(p, ['melody'], 'one')}>Exporter</Button></div>
        <Button tone="quiet" disabled={!p.melody.length} onClick={() => replacePart('melody', [], 'Mélodie effacée.')}>Tout effacer</Button>
      </Scroll>
    </div>
  )
}
