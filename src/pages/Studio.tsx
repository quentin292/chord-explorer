import { useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { ArrowDownUp, ChevronLeft, ChevronRight, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { addChord, changeBlock, duplicateSelected, moveSelected, openChord, removeSelected, renameProgression } from '../app/actions'
import { addProgression, currentProject, editProgression, editProject, go, openProgression, set, toast, undo, useProgression, useStore } from '../app/store'
import { transposeWithToast } from '../app/transpose'
import { playingId } from '../audio/player'
import { tipsFor } from '../content/tips'
import { chordName, chordNotes, chordPitchClasses, chordType, inversionCount, parseChord, voiceChord, VOICINGS, voicingsFor, type Chord, type VoicingId } from '../theory/chords'
import { FUNCTIONS, harmonicFunction, roman, substitutes, suggest, type Fn } from '../theory/harmony'
import { barBeats, blockStarts, newBlock, totalBeats, type Block, type Note, type Progression } from '../theory/music'
import { midiName, mod12 } from '../theory/notes'
import { matchVoices, smoothBlocks } from '../theory/voices'
import { ChordRow, KeyPicker, MeterPicker, Playhead, useCurrent } from '../ui/chord'
import { SoundDeck } from '../ui/controls'
import { Button, confirm, Empty, NumberField, prompt, Scroll, Select, Slider } from '../ui/kit'
import { progressionBeats, strike, toggleProgression } from '../ui/music'
import { isBlack } from '../ui/Piano'
import { useSize } from '../ui/useSize'
import { INVERSIONS } from './Chords'

const HEAD = 78
const LANE = 30
const COLOR: Record<Fn, string> = { T: 'var(--rest)', S: 'var(--motion)', D: 'var(--tension)' }
const INK: Record<Fn, string> = { T: 'var(--on-rest)', S: 'var(--on-motion)', D: 'var(--on-tension)' }
const DURATIONS = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 16]
const beatsText = (beats: number) => `${String(beats).replace('.', ',')} temps`

function Lane({ name, notes, ppb, width, onOpen }: { name: string; notes: Note[]; ppb: number; width: number; onOpen: () => void }) {
  const low = Math.min(...notes.map((n) => n.midi))
  const span = Math.max(6, Math.max(...notes.map((n) => n.midi)) - low)
  return (
    <button type="button" className="lane" style={{ width, height: LANE }} data-tip={`Modifier la ${name.toLowerCase()}`} onClick={onOpen}>
      <span>{notes.length ? '' : `${name} : vide`}</span>
      {notes.map((n, i) => <i key={i} style={{ left: n.start * ppb, width: Math.max(2, n.beats * ppb - 1), bottom: 4 + ((n.midi - low) / span) * (LANE - 11) }} />)}
    </button>
  )
}

/** Rubans : chaque voix de l'accord est un fil. Un fil droit est une note gardée, une courbe est un mouvement. */
function Ribbons({ p, selected }: { p: Progression; selected: string | null }) {
  const [box, size] = useSize<HTMLDivElement>()
  const drag = useRef<{ id: string; mode: 'move' | 'size'; x: number; beats: number; moved: boolean } | null>(null)
  const middleC = useStore((s) => s.settings.middleC)
  const beats = Math.max(progressionBeats(p), 1)
  const total = totalBeats(p.chords)
  const ppb = Math.max(22, (size.width - 78) / beats)
  const starts = useMemo(() => blockStarts(p.chords), [p.chords])
  const current = useCurrent('progression', starts)
  const voices = useMemo(() => p.chords.map((block) => voiceChord(block, block)), [p.chords])
  const fns = useMemo(() => p.chords.map((block) => harmonicFunction(block, p.key)), [p.chords, p.key])
  const field = Math.max(80, size.height - HEAD - 2 * LANE - 14)
  const [from, to] = useMemo(() => {
    const all = voices.flat()
    const [min, max] = all.length ? [Math.min(...all), Math.max(...all)] : [55, 73]
    const spare = Math.max(4, 20 - (max - min))
    return [min - Math.ceil(spare / 2), max + Math.floor(spare / 2)]
  }, [voices])
  const rowH = field / (to - from + 1)
  const y = (midi: number) => HEAD + (to - midi + 0.5) * rowH
  const stroke = Math.max(5, Math.min(20, rowH * 0.62))

  const ribbons = useMemo(() => {
    const paths: { d: string; key: string }[] = []
    const open = new Map<number, string>()
    p.chords.forEach((block, i) => {
      const x = starts[i] * ppb
      const width = block.beats * ppb
      const bend = Math.min(width * 0.22, 34)
      const nextBend = p.chords[i + 1] ? Math.min(p.chords[i + 1].beats * ppb * 0.22, 34) : 0
      const pairs = new Map(p.chords[i + 1] ? matchVoices(voices[i], voices[i + 1]) : [])
      const carried = new Map<number, string>()
      voices[i].forEach((midi, v) => {
        const d = open.get(v) ?? `M${x + stroke / 2 + 3} ${y(midi)}`
        const next = pairs.get(v)
        if (next === undefined) paths.push({ d: `${d}H${x + width - stroke / 2 - 3}`, key: `${block.id}-${v}` })
        else { const ny = y(voices[i + 1][next]); carried.set(next, `${d}H${x + width - bend}C${x + width} ${y(midi)} ${x + width} ${ny} ${x + width + nextBend} ${ny}`) }
      })
      open.clear()
      carried.forEach((d, v) => open.set(v, d))
    })
    return paths
  }, [p.chords, starts, voices, ppb, rowH, stroke])

  const down = (event: PointerEvent, block: Block, mode: 'move' | 'size') => {
    if (event.button) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: block.id, mode, x: event.clientX, beats: block.beats, moved: false }
    event.stopPropagation()
  }
  const move = (event: PointerEvent) => {
    const now = drag.current
    if (!now) return
    const dx = event.clientX - now.x
    if (!now.moved && Math.abs(dx) < 5) return
    now.moved = true
    const i = p.chords.findIndex((b) => b.id === now.id)
    if (i < 0) return
    if (now.mode === 'size') {
      const next = Math.min(64, Math.max(0.5, Math.round((now.beats + dx / ppb) * 2) / 2))
      if (next !== p.chords[i].beats) changeBlock(now.id, { beats: next }, `size-${now.id}`)
      return
    }
    // L'accord change de place dès que le pointeur dépasse le milieu de son voisin.
    const left = event.currentTarget.closest('.ribbons')!.getBoundingClientRect().left
    const beat = (event.clientX - left) / ppb
    const [before, after] = [p.chords[i - 1], p.chords[i + 1]]
    const by = before && beat < starts[i - 1] + before.beats / 2 ? -1 : after && beat > starts[i + 1] + after.beats / 2 ? 1 : 0
    if (by) editProgression({ chords: p.chords.toSpliced(i, 1).toSpliced(i + by, 0, p.chords[i]) }, `move-${now.id}`)
  }
  const up = (block: Block) => {
    const now = drag.current
    drag.current = null
    if (now?.moved) return
    set({ selected: block.id })
    if (!playingId()) strike(voiceChord(block, block))
  }
  const width = beats * ppb
  const active = current >= 0 ? current : p.chords.findIndex((b) => b.id === selected)
  return (
    <div className="voices">
      <div className="vkeys" aria-hidden="true">
        <span style={{ height: HEAD }} />
        {size.height > 0 && Array.from({ length: to - from + 1 }, (_, i) => to - i).map((midi) => <button key={midi} type="button" tabIndex={-1} className={`${isBlack(midi) ? 'black' : ''} ${active >= 0 && voices[active]?.includes(midi) ? 'on' : ''}`} style={{ height: rowH }} onPointerDown={() => strike([midi], 0.6)}>{mod12(midi) === 0 && rowH > 9 && <span>{midiName(midi, middleC)}</span>}</button>)}
      </div>
      <div className="field-scroll" ref={box} onPointerDown={(e) => { if (e.target === e.currentTarget) set({ selected: null }) }}>
        <div className="ribbons" style={{ width: width + 74, height: size.height - 12 }} onPointerDown={(e) => { if (e.target === e.currentTarget) set({ selected: null }) }}>
          {p.chords.map((block, i) => (
            <div key={block.id} className={`col ${block.id === selected ? 'on' : ''} ${i === current ? 'now' : ''}`} style={{ left: starts[i] * ppb, width: block.beats * ppb }} onPointerDown={(e) => down(e, block, 'move')} onPointerMove={move} onPointerUp={() => up(block)} onPointerCancel={() => { drag.current = null }} onDoubleClick={() => openChord(block)}>
              <button type="button" aria-pressed={block.id === selected} onFocus={(e) => { if (e.target.matches(':focus-visible')) set({ selected: block.id }) }}
                onKeyDown={(e) => { if (e.key === 'Enter') strike(voiceChord(block, block)); if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { set({ selected: block.id }); moveSelected(e.key === 'ArrowLeft' ? -1 : 1); e.preventDefault() } }}>
                <b>{chordName(block)}</b><span>{block.beats * ppb > 118 ? `${FUNCTIONS[fns[i]]}, ` : ''}{roman(block, p.key)}</span>
              </button>
              <u data-tip="Tirer pour changer la durée" onPointerDown={(e) => down(e, block, 'size')} onPointerMove={move} onPointerUp={(e) => { e.stopPropagation(); drag.current = null }} />
            </div>
          ))}
          <svg width={width} height={HEAD + field} aria-hidden="true">
            <defs><linearGradient id="flow" gradientUnits="userSpaceOnUse" x1="0" x2={total * ppb || 1} y1="0" y2="0">{p.chords.flatMap((block, i) => [0.2, 0.78].map((at) => <stop key={`${block.id}${at}`} offset={(starts[i] + block.beats * at) / total} style={{ stopColor: COLOR[fns[i]] }} />))}</linearGradient></defs>
            {ribbons.map(({ d, key }) => <g key={key}><path d={d} className="shade" strokeWidth={stroke + 3} transform="translate(0 2.5)" /><path d={d} stroke="url(#flow)" strokeWidth={stroke} /><path d={d} className="shine" transform={`translate(0 ${-stroke * 0.36})`} /></g>)}
            {stroke > 12 && p.chords.map((block, i) => { const names = chordNotes(block); const pcs = chordPitchClasses(block); return block.beats * ppb > 44 && voices[i].map((midi) => <text key={`${block.id}${midi}`} x={starts[i] * ppb + Math.min(block.beats * ppb * 0.3, 60)} y={y(midi) + 4} style={{ fill: INK[fns[i]] }}>{names[pcs.indexOf(mod12(midi))]}</text>) })}
          </svg>
          <Button className="append" tip="Ajouter un accord à la fin" style={{ left: total * ppb + 12, top: HEAD + field / 2 - 24 }} icon onClick={() => { const [next] = suggest(p.chords.at(-1), p.key, p.chords.some((b) => chordType(b.type).formula.length > 3)); const block = addChord(next); set({ selected: block.id }); strike(voiceChord(block, block)) }}><Plus /></Button>
          <div className="lanes" style={{ top: HEAD + field + 4 }}><Lane name="Mélodie" notes={p.melody} ppb={ppb} width={width} onOpen={() => go('melody')} /><Lane name="Basse" notes={p.bass} ppb={ppb} width={width} onOpen={() => go('bass')} /></div>
          <Playhead id="progression" scale={ppb} />
        </div>
      </div>
    </div>
  )
}

/** Ajout au clavier : « Cm7 Fm9 G7 » ajoute trois accords. */
function ChordEntry({ after }: { after: number }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const symbols = text.trim().split(/[\s,|]+/).filter(Boolean)
    const unknown = symbols.find((symbol) => !parseChord(symbol[0].toUpperCase() + symbol.slice(1)))
    if (unknown) return setError(`« ${unknown} » n’est pas reconnu. Exemples : Cm7, F#maj9, Bb7.`)
    if (!symbols.length) return
    insert(symbols.map((symbol) => parseChord(symbol[0].toUpperCase() + symbol.slice(1))!), after)
    setText('')
  }
  return (
    <form onSubmit={submit} className="entry">
      <input aria-label="Ajouter un accord" placeholder="Cm7 Fm9 G7" value={text} aria-invalid={!!error} onChange={(e) => { setText(e.target.value); setError('') }} />
      <Button type="submit" disabled={!text.trim()}>Ajouter</Button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  )
}
function insert(chords: Chord[], after: number) {
  editProgression((now) => {
    const at = after < 0 ? now.chords.length : after + 1
    const base = now.chords[at - 1]
    // Les nouveaux accords sont placés près du précédent, puis prennent sa durée.
    const added = smoothBlocks([...(base ? [base] : []), ...chords.map((chord) => newBlock(chord, base ? { voicing: voicingsFor(chord.type).includes(base.voicing) ? base.voicing : 'close', beats: base.beats, octave: base.octave } : {}))]).slice(base ? 1 : 0)
    set({ selected: added.at(-1)!.id })
    const last = added.at(-1)!
    if (!playingId()) strike(voiceChord(last, last))
    return { chords: now.chords.toSpliced(at, 0, ...added) }
  })
}

function BlockPanel({ p, index }: { p: Progression; index: number }) {
  const block = p.chords[index]
  const change = (patch: Partial<Block>, merge = '') => {
    const next = { ...block, ...patch }
    next.inversion = Math.min(next.inversion, inversionCount(next, next.voicing) - 1)
    changeBlock(block.id, next, merge && `${merge}-${block.id}`)
    if (!playingId() && !merge) strike(voiceChord(next, next))
  }
  const replace = (chord: Chord) => change({ root: chord.root, type: chord.type, voicing: voicingsFor(chord.type).includes(block.voicing) ? block.voicing : 'close' })
  const sevenths = chordType(block.type).formula.length > 3
  const swaps = substitutes(block, p.key)
  return (
    <>
      <div className="title"><p className="muted">{FUNCTIONS[harmonicFunction(block, p.key)]}, degré {roman(block, p.key)}</p><h2 className="huge">{chordName(block)}</h2><p>{chordNotes(block).join(' ')}. {chordType(block.type).character}</p></div>
      <div className="row tools"><Button icon tip="Reculer (Maj + ←)" disabled={!index} onClick={() => moveSelected(-1)}><ChevronLeft /></Button><Button icon tip="Avancer (Maj + →)" disabled={index === p.chords.length - 1} onClick={() => moveSelected(1)}><ChevronRight /></Button><Button icon tip="Dupliquer" shortcut="duplicate" onClick={duplicateSelected}><Copy /></Button><Button icon tip="Supprimer" shortcut="remove" onClick={removeSelected}><Trash2 /></Button><Button tone="quiet" onClick={() => openChord(block)}>Fiche</Button></div>
      <Select label="Durée" value={block.beats} options={[...new Set([...DURATIONS, block.beats])].sort((a, b) => a - b).map((beats) => [beats, beatsText(beats)] as const)} onChange={(beats) => change({ beats })} />
      <Select label="Octave" value={block.octave} options={[0, 1, 2, 3, 4, 5, 6, 7, 8].map((o) => [o, String(o)] as const)} onChange={(octave) => change({ octave })} />
      <Select label="Renversement" tip="Note placée à la basse." value={block.inversion} options={Array.from({ length: inversionCount(block, block.voicing) }, (_, i) => [i, INVERSIONS[i]] as const)} onChange={(inversion) => change({ inversion })} />
      <Select label="Voicing" tip={VOICINGS[block.voicing].description} value={block.voicing} options={voicingsFor(block.type).map((id) => [id, VOICINGS[id].name] as [VoicingId, string])} onChange={(voicing) => change({ voicing })} />
      <Slider label="Force" tip="Vélocité : à quel point l’accord est joué fort." min={1} max={127} value={block.velocity} show={String(block.velocity)} onChange={(velocity) => change({ velocity }, 'velocity')} />
      <h2>Ajouter juste après</h2>
      <ChordEntry after={index} />
      {suggest(block, p.key, sevenths, 5).map((s) => <ChordRow key={chordName(s)} chord={s} fn={s.fn} detail={s.reason} addLabel="Insérer après" onAdd={() => insert([s], index)} />)}
      {swaps.length > 0 && <h2>Remplacer par</h2>}
      {swaps.map((s) => <ChordRow key={chordName(s)} chord={s} detail={s.reason} addLabel={`Remplacer ${chordName(block)}`} onAdd={() => replace(s)} />)}
      {tipsFor(block, p.key).slice(0, 2).map((tip) => <div key={tip.text} className="advice"><p>{tip.text}</p><Button tone="quiet" onClick={() => go('library', { article: tip.article })}>En savoir plus</Button></div>)}
    </>
  )
}

function ProgressionPanel({ p }: { p: Progression }) {
  const sevenths = p.chords.length ? p.chords.some((b) => chordType(b.type).formula.length > 3) : true
  return (
    <>
      <h2>Morceau</h2>
      <KeyPicker value={p.key} onChange={transposeWithToast} />
      <MeterPicker value={p.meter} onChange={(meter) => editProgression({ meter })} />
      <NumberField label="Tempo" unit="BPM" min={20} max={300} value={p.bpm} onChange={(bpm) => editProgression({ bpm }, 'bpm')} />
      <h2>{p.chords.length ? 'Ajouter à la fin' : 'Commencer par'}</h2>
      <ChordEntry after={-1} />
      {suggest(p.chords.at(-1), p.key, sevenths, 7).map((s) => <ChordRow key={chordName(s)} chord={s} fn={s.fn} detail={s.reason} addLabel="Ajouter à la fin" onAdd={() => insert([s], -1)} />)}
      <h2>Notes personnelles</h2>
      <textarea aria-label="Notes personnelles" rows={5} placeholder="Idées, paroles, réglages de synthé" value={p.notes} onChange={(e) => editProgression({ notes: e.target.value }, 'notes')} />
    </>
  )
}

export default function Studio() {
  const p = useProgression()
  const project = useStore(currentProject)
  const selected = useStore((s) => s.selected)
  const index = p.chords.findIndex((block) => block.id === selected)
  const bars = Math.round((totalBeats(p.chords) / barBeats(p.meter)) * 100) / 100
  const rename = async () => { const name = await prompt('Renommer la progression', 'Nom', p.name); if (name) renameProgression(name) }
  const remove = async () => {
    if (!(await confirm({ title: `Supprimer « ${p.name} » ?`, text: 'Les accords, la mélodie et la basse de cette progression seront retirés du projet. Tu pourras annuler juste après.', action: 'Supprimer', danger: true }))) return
    editProject(project.id, (now) => ({ ...now, progressions: now.progressions.filter((other) => other.id !== p.id) }))
    openProgression(project.id)
    toast(`« ${p.name} » supprimée.`, { action: { label: 'Annuler', run: undo } })
  }
  return (
    <div className="split studio">
      <div className="work">
        <div className="bar">
          <Select label="Progression" hideLabel value={p.id} options={project.progressions.map((other) => [other.id, other.name] as const)} onChange={(id) => openProgression(project.id, id)} />
          <Button icon tone="quiet" tip="Renommer" onClick={() => void rename()}><Pencil /></Button>
          <Button icon tone="quiet" tip="Nouvelle progression" onClick={() => addProgression({ key: p.key, meter: p.meter })}><Plus /></Button>
          <Button icon tone="quiet" tip="Dupliquer la progression" onClick={() => addProgression({ ...p, name: `${p.name} (copie)` })}><Copy /></Button>
          <Button icon tone="quiet" tip="Supprimer la progression" disabled={project.progressions.length < 2} onClick={() => void remove()}><Trash2 /></Button>
          <span className="muted small grow cut">{p.chords.length ? `${p.chords.length} accord${p.chords.length > 1 ? 's' : ''}, ${String(bars).replace('.', ',')} mesure${bars >= 2 ? 's' : ''}` : ''}</span>
          <Button tip="Replace chaque accord au plus près du précédent. Le premier ne bouge pas." disabled={p.chords.length < 2} onClick={() => { editProgression({ chords: smoothBlocks(p.chords) }); toast('Accords rapprochés.', { action: { label: 'Annuler', run: undo } }) }}><ArrowDownUp />Lisser</Button>
          <Button disabled={!p.chords.length || index < 0} tip="Lire à partir de l’accord choisi" onClick={() => toggleProgression(blockStarts(p.chords)[Math.max(0, index)])}>Lire d’ici</Button>
        </div>
        {p.chords.length ? <Ribbons p={p} selected={selected} /> : <div className="voices blank"><Empty title="Ta progression commence ici" action={<div className="row"><Button tone="primary" onClick={() => insert([parseChord(p.key.scale === 'major' ? `${p.key.root}maj7` : `${p.key.root}m7`)!], -1)}>Ajouter un premier accord</Button><Button onClick={() => go('moods')}>Partir d’une ambiance</Button></div>}>Choisis un accord à droite, ou écris-en plusieurs, par exemple Cm7 Fm9 G7. Tu pourras les déplacer et changer leur durée ici.</Empty></div>}
        <SoundDeck />
      </div>
      <Scroll name={index < 0 ? 'studio' : 'block'} className="side">{index < 0 ? <ProgressionPanel p={p} /> : <BlockPanel p={p} index={index} />}</Scroll>
    </div>
  )
}
