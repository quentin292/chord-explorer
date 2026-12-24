import { useMemo } from 'react'
import { keepDraft } from '../app/actions'
import { currentProgression, editProgression, setTool, toast, useStore } from '../app/store'
import { PROGRESSIONS, progressionChords } from '../content/progressions'
import { getMood, MOODS } from '../theory/generate'
import { harmonicFunction, roman } from '../theory/harmony'
import type { MoodId } from '../theory/chords'
import { interval, intervalName, ROOTS } from '../theory/notes'
import { degreeChord, fitsScale, getScale, harmonicScale, keyName, SCALES, scaleNotes } from '../theory/scales'
import { ChordCard, PlayButton, scaleMarks } from '../ui/chord'
import { Button, Scroll, Segments, Select } from '../ui/kit'
import { chordsToNotes, playNotes, scaleKeys } from '../ui/music'
import { Piano } from '../ui/Piano'

export default function Scales() {
  const { root, scale, mood, size } = useStore((s) => s.settings.tools.scale)
  const key = useMemo(() => ({ root, scale }), [root, scale])
  const info = getScale(scale)
  const names = scaleNotes(key)
  const up = scaleKeys(key)
  const list = SCALES.filter((s) => !mood || s.moods.includes(mood))
  const chords = harmonicScale(scale) ? Array.from({ length: 7 }, (_, degree) => degreeChord(key, degree, size)).filter((c) => c !== null) : []
  // Une progression convient si tous ses accords tiennent dans la gamme.
  const fitting = PROGRESSIONS.map((p) => ({ p, chords: progressionChords(p, root) })).filter(({ p, chords: list }) => harmonicScale(p.key.scale) === harmonicScale(scale) && list.every((c) => fitsScale(c, key))).slice(0, 4)
  const steps = info.formula.map((token) => interval(token).semitones)
  const gaps = steps.map((step, i) => (steps[i + 1] ?? 12) - step)
  return (
    <div className="split left">
      <div className="picker">
        <Select label="Note" value={root} options={ROOTS.map((r) => [r, r] as const)} onChange={(next) => setTool('scale', { root: next })} />
        <Select label="Ambiance" value={mood} options={[['', 'Toutes'], ...MOODS.map((m) => [m.id, m.name] as [MoodId, string])]} onChange={(next) => setTool('scale', { mood: next })} />
        <Scroll name="scale-list">{list.map((s) => <button key={s.id} type="button" className="line" aria-pressed={s.id === scale} onClick={() => setTool('scale', { scale: s.id })}><b>{s.name}</b><span>{s.formula.join(' ')}</span></button>)}</Scroll>
      </div>
      <Scroll name="scales" className="work pad">
        <header className="head"><div><h1>{keyName(key)}</h1><p>{info.character} {info.usage}</p></div>
          <div className="row"><PlayButton id="scale" onToggle={() => playNotes('scale', [...up, ...up.slice(0, -1).reverse()].map((midi, i) => ({ midi, start: i * 0.5, beats: 0.5, velocity: 92 })))} /><Button tip="La tonalité du morceau ouvert devient celle-ci. Les accords ne bougent pas." onClick={() => { editProgression({ key }); toast(`« ${currentProgression().name} » est maintenant en ${keyName(key)}.`) }}>Utiliser au Studio</Button></div></header>
        <Piano low={60} high={95} marks={scaleMarks(key, [...up, ...up.slice(1).map((midi) => midi + 12).filter((midi) => midi <= 95)])} className="mid" />
        <div className="degrees">{names.map((name, i) => <div key={name}><b>{name}</b><span>{intervalName(info.formula[i])}</span><small>{gaps[i] === 1 ? 'puis ½ ton' : gaps[i] === 2 ? 'puis 1 ton' : gaps[i] === 3 ? 'puis 1 ton ½' : `puis ${gaps[i] / 2} tons`}</small></div>)}</div>
        <div className="row between"><h2>Accords de la gamme</h2>{chords.length > 0 && <Segments label="" value={size} options={[[3, 'Trois notes'], [4, 'Quatre notes']]} onChange={(next) => setTool('scale', { size: next })} />}</div>
        {chords.length ? <div className="cards small">{chords.map((c) => <ChordCard key={c.root} chord={c} detail={roman(c, key)} fn={harmonicFunction(c, key)} />)}</div> : <p className="muted">Cette gamme est symétrique : elle n’a pas d’accords par degré. On la joue surtout en mélodie, sur l’accord indiqué plus haut.</p>}
        {harmonicScale(scale) && harmonicScale(scale) !== scale && <p className="muted small">Cette gamme a moins de sept notes. Ses accords viennent de la gamme {getScale(harmonicScale(scale)!).name.toLowerCase()}, qui la contient.</p>}
        <h2>Progressions dans cette gamme</h2>
        {fitting.length ? <div className="cards">{fitting.map(({ p, chords: list }) => <article key={p.id} className="card"><b>{p.name}</b><p>{p.note}</p><div className="row"><PlayButton id={`scale-${p.id}`} onToggle={() => playNotes(`scale-${p.id}`, chordsToNotes(list))} /><Button tone="quiet" onClick={() => keepDraft({ name: `${p.name.split(' :')[0]} en ${root}`, key, chords: list }, true)}>Ouvrir au Studio</Button></div></article>)}</div> : <p className="muted">Aucune progression connue n’utilise seulement ces notes. La page Ambiances peut en créer avec cette gamme.</p>}
        <h2>Ambiances</h2>
        <p>{info.moods.map((id) => getMood(id).name).join(', ')}</p>
      </Scroll>
    </div>
  )
}
