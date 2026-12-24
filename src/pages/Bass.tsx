import { exportProgression, replacePart } from '../app/actions'
import { editProgression, go, setTool, useProgression, useStore } from '../app/store'
import { BASS_STYLES, generateBass, type BassStyle, type Passing } from '../theory/melody'
import { barBeats, lastBeat, totalBeats } from '../theory/music'
import { keyName } from '../theory/scales'
import { PlayButton } from '../ui/chord'
import { PartInstrument } from '../ui/controls'
import { Button, Scroll, Segments } from '../ui/kit'
import { playNotes } from '../ui/music'
import { Roll } from '../ui/Roll'

const PASSING: readonly (readonly [Passing, string])[] = [['none', 'Aucune'], ['diatonic', 'De la gamme'], ['chromatic', 'Demi-ton']]

export default function Bass() {
  const p = useProgression()
  const { style, octave, passing } = useStore((s) => s.settings.tools.bass)
  const instrument = useStore((s) => s.settings.parts.bass)
  const bar = barBeats(p.meter)
  // La basse découle des accords : chaque réglage la réécrit, et l'annulation la rend.
  const make = (patch: Partial<{ style: BassStyle; octave: number; passing: Passing }> = {}) => {
    const next = { style, octave, passing, ...patch }
    setTool('bass', next)
    replacePart('bass', generateBass(p.chords, p.key, next.style, next.octave, next.passing, bar), 'Basse réécrite.')
  }
  if (!p.chords.length) return <div className="empty tall"><h3>Il faut d’abord des accords</h3><p>La basse suit les accords de « {p.name} », qui est encore vide.</p><div className="row"><Button tone="primary" onClick={() => go('studio')}>Aller au Studio</Button><Button onClick={() => go('moods')}>Partir d’une ambiance</Button></div></div>
  const low = 12 * (octave + 1)
  return (
    <div className="split">
      <div className="work">
        <div className="bar"><h1 className="small-title">Basse de « {p.name} »</h1><span className="muted">{keyName(p.key)}</span></div>
        <Roll notes={p.bass} low={low} high={low + 16} beats={Math.max(totalBeats(p.chords), Math.ceil(lastBeat(p.bass) / bar - 1e-6) * bar)} bar={bar} blocks={p.chords} tonality={p.key} onChange={(bass, merge) => editProgression({ bass }, merge)} />
      </div>
      <Scroll name="bass-side" className="side">
        <h2>Rythme</h2>
        <div className="styles">{(Object.keys(BASS_STYLES) as BassStyle[]).map((id) => <button key={id} type="button" className="line" aria-pressed={p.bass.length > 0 && id === style} onClick={() => make({ style: id })}><b>{BASS_STYLES[id].name}</b><span>{BASS_STYLES[id].description}</span></button>)}</div>
        <Segments label="Notes de passage" tip="Petites notes qui mènent d’un accord au suivant." value={passing} options={PASSING} onChange={(next) => make({ passing: next })} />
        <Segments label="Octave" value={octave} options={[[1, '1'], [2, '2'], [3, '3']]} onChange={(next) => make({ octave: next })} />
        <p className="muted small">Un réglage réécrit la basse. Ctrl + Z la remet comme avant.</p>
        <PartInstrument part="bass" />
        <h2>Écouter et exporter</h2>
        <div className="row"><PlayButton id="bass-only" label="Basse seule" onToggle={() => playNotes('bass-only', p.bass, p.bpm, instrument)} /><Button tone="quiet" disabled={!p.bass.length} onClick={() => void exportProgression(p, ['bass'], 'one')}>Exporter</Button></div>
        <Button tone="quiet" disabled={!p.bass.length} onClick={() => replacePart('bass', [], 'Basse effacée.')}>Tout effacer</Button>
      </Scroll>
    </div>
  )
}
