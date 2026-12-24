import { useMemo, useState } from 'react'
import { GitCompareArrows, Plus, RotateCcw, X } from 'lucide-react'
import { sameChord, sendToStudio } from '../app/actions'
import { currentProgression, go, resetTool, setTool, toast, useStore } from '../app/store'
import { tipsFor } from '../content/tips'
import { CHORD_TYPES, chordName, chordNotes, chordPitchClasses, chordType, inversionCount, similarChords, VOICINGS, voiceChord, voicingsFor, type Chord, type Family, type MoodId, type VoicingId } from '../theory/chords'
import { getMood, MOODS } from '../theory/generate'
import { dissonance, harmonicFunction, roman, suggest } from '../theory/harmony'
import { interval, intervalName, pitchClass, ROOTS } from '../theory/notes'
import { fitsScale, keyName } from '../theory/scales'
import { ChordCard, ChordRow, chordMarks, Construction, FavoriteButton } from '../ui/chord'
import { Meter } from '../ui/controls'
import { Button, Empty, FnMark, Scroll, Segments, Select, Toggle } from '../ui/kit'
import { closeKeys, strike } from '../ui/music'
import { Piano, rangeFor } from '../ui/Piano'

const FAMILIES = [...new Set(CHORD_TYPES.map((type) => type.family))]
export const INVERSIONS = ['Position fondamentale', 'Premier renversement', 'Deuxième renversement', 'Troisième renversement', 'Quatrième renversement', 'Cinquième renversement', 'Sixième renversement']
const DIFFICULTY = ['', 'Facile', 'Moyen', 'Avancé']

export default function Chords() {
  const { chord, filters, compare } = useStore((s) => s.settings.tools)
  const favorites = useStore((s) => s.profile.chords)
  const key = useStore(() => currentProgression().key)
  const [view, setView] = useState<'list' | 'compare'>('list')
  const type = chordType(chord.type)
  const keys = voiceChord(chord, chord)
  const names = chordNotes(chord)

  const roots = filters.root ? [filters.root] : [chord.root]
  const list = useMemo(() => {
    const base: Chord[] = filters.favorites ? favorites.filter((c) => !filters.root || pitchClass(c.root) === pitchClass(filters.root))
      : (filters.inKey && !filters.root ? ROOTS : roots).flatMap((root) => CHORD_TYPES.map((t) => ({ root, type: t.id })))
    const seen = new Set<string>()
    return base.filter((c) => {
      const t = chordType(c.type)
      const id = `${pitchClass(c.root)}-${c.type}`
      if ((filters.family && t.family !== filters.family) || (filters.mood && !t.moods.includes(filters.mood)) || (filters.size && t.formula.length !== filters.size) || (filters.difficulty && t.difficulty !== filters.difficulty) || (filters.inKey && !fitsScale(c, key)) || seen.has(id)) return false
      seen.add(id)
      return true
    })
  }, [filters, favorites, roots[0], key])

  const pick = (next: Chord) => setTool('chord', { root: next.root, type: next.type, inversion: 0, voicing: voicingsFor(next.type).includes(chord.voicing) ? chord.voicing : 'close' })
  const place = (patch: Partial<typeof chord>) => { const next = { ...chord, ...patch }; next.inversion = Math.min(next.inversion, inversionCount(next, next.voicing) - 1); setTool('chord', next); strike(voiceChord(next, next)) }
  const inCompare = compare.some((c) => sameChord(c, chord))
  const toggleCompare = () => {
    if (!inCompare && compare.length >= 4) return toast('Tu peux comparer quatre accords au plus. Retires-en un d’abord.')
    setTool('compare', (inCompare ? compare.filter((c) => !sameChord(c, chord)) : [...compare, { root: chord.root, type: chord.type }]))
  }
  const filtered = filters.family || filters.mood || filters.size || filters.difficulty || filters.inKey || filters.favorites || filters.root
  const fits = fitsScale(chord, key)
  return (
    <div className="split">
      <div className="work">
        <section className="glass">
          <div className="glass-text">
            <button type="button" className="plain name" data-tip="Écouter cet accord" onClick={() => strike(keys)}><h1>{chordName(chord)}</h1></button>
            <p className="n">{names.join(' ')}</p>
            <p>{type.name}. {type.character}</p>
          </div>
          <Meter value={dissonance(chord)} />
        </section>
        <div className="bar">
          <Segments label="" value={view} options={[['list', 'Accords'], ['compare', `Comparer (${compare.length})`]]} onChange={setView} />
          {view === 'list' && <>
            <Select label="Note" value={filters.root || chord.root} options={ROOTS.map((root) => [root, root] as const)} onChange={(root) => { setTool('filters', { root }); pick({ root, type: chord.type }) }} />
            <Select label="Famille" value={filters.family} options={[['', 'Toutes'], ...FAMILIES.map((f) => [f, f] as [Family, string])]} onChange={(family) => setTool('filters', { family })} />
            <Select label="Ambiance" value={filters.mood} options={[['', 'Toutes'], ...MOODS.map((m) => [m.id, m.name] as [MoodId, string])]} onChange={(mood) => setTool('filters', { mood })} />
            <Select label="Notes" value={filters.size} options={[[0, 'Toutes'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7']]} onChange={(size) => setTool('filters', { size })} />
            <Select label="Niveau" value={filters.difficulty} options={[[0, 'Tous'], [1, 'Facile'], [2, 'Moyen'], [3, 'Avancé']]} onChange={(difficulty) => setTool('filters', { difficulty })} />
            <Toggle label={`Dans ${keyName(key)}`} value={filters.inKey} tip="Montre seulement les accords formés des notes de la tonalité ouverte." onChange={(inKey) => setTool('filters', { inKey, root: '' })} />
            <Toggle label="Favoris" value={filters.favorites} onChange={(on) => setTool('filters', { favorites: on, root: '' })} />
            {filtered && <Button icon tone="quiet" tip="Effacer les filtres" onClick={() => resetTool('filters')}><RotateCcw /></Button>}
          </>}
        </div>
        {view === 'list' ? (
          <Scroll name="chords">
            {list.length ? <div className="cards small">{list.map((c) => <ChordCard key={`${c.root}-${c.type}`} chord={c} detail={filters.inKey ? roman(c, key) : DIFFICULTY[chordType(c.type).difficulty]} selected={sameChord(c, chord)} onPick={() => pick(c)} />)}</div>
              : <Empty title={filters.favorites && !favorites.length ? 'Pas encore de favori' : 'Aucun accord ne correspond'} action={<Button onClick={() => resetTool('filters')}>Effacer les filtres</Button>}>{filters.favorites && !favorites.length ? 'Utilise le cœur à droite pour garder un accord.' : 'Enlève un filtre pour élargir la recherche.'}</Empty>}
          </Scroll>
        ) : (
          <Scroll name="compare">
            {compare.length ? <div className="compare">{compare.map((c) => {
              const voiced = closeKeys(c)
              const shared = chordPitchClasses(c).filter((pc) => compare.every((other) => chordPitchClasses(other).includes(pc)))
              return (
                <article key={chordName(c)} className="card">
                  <div className="row"><b>{chordName(c)}</b><Button icon tone="quiet" tip="Retirer" onClick={() => setTool('compare', compare.filter((o) => !sameChord(o, c)))}><X /></Button></div>
                  <span>{chordType(c.type).name}</span>
                  <Piano low={rangeFor(voiced)[0]} high={rangeFor(voiced)[1]} marks={chordMarks(c, voiced)} className="mini" />
                  <p>{chordType(c.type).character}</p>
                  <p className="muted small">Formule {chordType(c.type).formula.join(' ')}. Tension {Math.round(dissonance(c) * 100)} sur 100.{compare.length > 1 && ` ${shared.length ? `Notes communes à tous : ${chordNotes(c).filter((_, i) => shared.includes(chordPitchClasses(c)[i])).join(', ')}.` : 'Aucune note commune à tous.'}`}</p>
                  <div className="row"><Button onClick={() => strike(voiced)}>Écouter</Button><Button tone="quiet" onClick={() => pick(c)}>Choisir</Button></div>
                </article>
              )
            })}</div> : <Empty title="Rien à comparer" action={<Button onClick={toggleCompare}>Ajouter {chordName(chord)}</Button>}>Choisis un accord, puis ajoute-le ici. Tu peux en comparer quatre.</Empty>}
          </Scroll>
        )}
      </div>
      <Scroll name="chord-side" className="side">
        <div className="row"><Button tone="primary" onClick={() => sendToStudio(chord, { octave: chord.octave, inversion: chord.inversion, voicing: chord.voicing })} tip={`Ajoute l’accord à la fin de « ${currentProgression().name} ».`}><Plus />Studio</Button><FavoriteButton chord={chord} /><Button icon tone="quiet" on={inCompare} tip={inCompare ? 'Retirer de la comparaison' : 'Ajouter à la comparaison'} onClick={toggleCompare}><GitCompareArrows /></Button></div>
        <h2>Position</h2>
        <Select label="Octave" value={chord.octave} options={[1, 2, 3, 4, 5, 6].map((o) => [o, String(o)] as const)} onChange={(octave) => place({ octave })} />
        <Select label="Renversement" tip="Note placée à la basse. Les notes de l’accord restent les mêmes." value={chord.inversion} options={Array.from({ length: inversionCount(chord, chord.voicing) }, (_, i) => [i, INVERSIONS[i]] as const)} onChange={(inversion) => place({ inversion })} />
        <Select label="Voicing" tip={`Répartition des notes. ${VOICINGS[chord.voicing].description}`} value={chord.voicing} options={voicingsFor(chord.type).map((id) => [id, VOICINGS[id].name] as [VoicingId, string])} onChange={(voicing) => place({ voicing })} />
        <p className="muted small">{VOICINGS[chord.voicing].description}</p>
        <Construction chord={chord} keys={keys} />
        <h2>Construction</h2>
        <table className="build"><tbody>{type.formula.map((token, i) => <tr key={token}><th>{names[i]}</th><td>{intervalName(token)}</td><td>{interval(token).semitones} demi-tons</td></tr>)}</tbody></table>
        <h2>Usage</h2>
        <p>{type.usage}</p>
        <p className="muted small">{type.moods.map((id) => getMood(id).name).join(', ')}</p>
        <h2>Dans {keyName(key)}</h2>
        <p><FnMark fn={harmonicFunction(chord, key)} /> {fits ? `Degré ${roman(chord, key)}. Toutes ses notes sont dans la gamme.` : `Noté ${roman(chord, key)}. Il apporte une couleur extérieure à la gamme.`}</p>
        <h2>Et ensuite</h2>
        {suggest(chord, { ...key }, type.formula.length > 3, 4).map((s) => <ChordRow key={chordName(s)} chord={s} fn={s.fn} detail={s.reason} />)}
        <h2>Accords proches</h2>
        {similarChords(chord, 5).map((s) => <ChordRow key={chordName(s)} chord={s} detail={`${s.common} notes communes`} />)}
        {tipsFor(chord, key).length > 0 && <h2>Conseils</h2>}
        {tipsFor(chord, key).map((tip) => <div key={tip.text} className="advice"><p>{tip.text}</p><Button tone="quiet" onClick={() => go('library', { article: tip.article })}>En savoir plus</Button></div>)}
      </Scroll>
    </div>
  )
}
