// Mesure le vrai son de chaque instrument dans Chromium : justesse, niveau, clics, extinction.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({ logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'msedge' })
const page = await browser.newPage()
await page.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '' }))
await page.goto('http://localhost:5199/blank')

const results = await page.evaluate(async () => {
  const { INSTRUMENTS, startVoice, loadPiano } = await import('/src/audio/instruments.ts')
  const { impulse } = await import('/src/audio/engine.ts')
  const start = performance.now()
  await loadPiano()
  const loaded = Math.round(performance.now() - start)
  const rate = 48000
  const render = async (id, midi, velocity, seconds = 2.2, off = 1.4) => {
    const ctx = new OfflineAudioContext(2, rate * (seconds + 3), rate)
    startVoice(ctx, ctx.destination, id, midi, velocity, 0.1, { attack: null, release: null }).release(0.1 + off)
    return ctx.startRendering()
  }
  // Les couches douce et forte se chargent à la première note qui en a besoin.
  for (const v of [20, 127]) await render('piano', 60, v)
  await new Promise((done) => setTimeout(done, 2500))
  const rms = (data, from, to) => Math.sqrt(data.slice(from * rate, to * rate).reduce((s, v) => s + v * v, 0) / ((to - from) * rate))
  const pitch = (data, expected) => {
    // Autocorrélation autour de la période attendue, un demi-ton de chaque côté, affinée par parabole.
    const from = Math.round(0.5 * rate), size = 9600, score = (lag) => { let s = 0; for (let i = 0; i < size; i++) s += data[from + i] * data[from + i + lag]; return s }
    const k = Math.max(1, Math.round((expected * 0.02)))
    const period = (rate / expected) * k
    let best = 0, lag = 0
    for (let l = Math.floor(period / 1.03); l <= period * 1.03; l++) { const s = score(l); if (s > best) [best, lag] = [s, l] }
    const [a, b, c] = [score(lag - 1), best, score(lag + 1)]
    const exact = lag + (a - c) / (2 * (a - 2 * b + c))
    return 1200 * Math.log2((rate * k) / exact / expected)
  }
  const rows = []
  for (const id of Object.keys(INSTRUMENTS)) for (const midi of [36, 48, 60, 72, 84]) {
    const buffer = await render(id, midi, 90)
    const data = buffer.getChannelData(0)
    let jump = 0
    for (let i = 1; i < 0.1 * rate + 60; i++) jump = Math.max(jump, Math.abs(data[i] - data[i - 1]))
    rows.push({ id, midi, cents: Math.round(pitch(data, 440 * 2 ** ((midi - 69) / 12)) * 10) / 10, rms: rms(data, 0.15, 1.2), peak: data.reduce((m, v) => Math.max(m, Math.abs(v)), 0), jump, tail: rms(data, 4.9, 5.1) })
  }
  const layers = []
  for (const midi of [36, 60, 84]) layers.push([midi, ...(await Promise.all([20, 40, 56, 58, 70, 98, 100, 127].map(async (v) => [v, +rms((await render('piano', midi, v)).getChannelData(0), 0.1, 0.6).toFixed(4)])))])
  const room = impulse(new OfflineAudioContext(2, 1, rate)).getChannelData(0)
  return { loaded, rows, layers, room: [rms(room, 0, 0.3), rms(room, 2, 2.3)] }
})
await browser.close()
await server.close()

const print = process.argv.includes('--details')
if (print) { console.table(results.rows.map((r) => ({ ...r, rms: r.rms.toFixed(4), peak: r.peak.toFixed(3), jump: r.jump.toFixed(4), tail: r.tail.toExponential(1) }))); console.log(JSON.stringify(results.layers), results.room) }
const problems = results.rows.flatMap((r) => [
  Math.abs(r.cents) > 12 && `${r.id} ${r.midi} : faux de ${r.cents} cents`,
  (r.rms < 0.015 || r.peak > 1) && `${r.id} ${r.midi} : niveau ${r.rms.toFixed(3)}, crête ${r.peak.toFixed(2)}`,
  r.tail > 1e-4 && `${r.id} ${r.midi} : la note ne s'éteint pas`,
].filter(Boolean))
console.log(`Piano prêt en ${results.loaded} ms.`, problems.length ? problems.join('\n') : `${results.rows.length} notes mesurées, aucune anomalie.`)
process.exit(problems.length ? 1 : 0)
