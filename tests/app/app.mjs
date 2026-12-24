// Essais dans le vrai logiciel. « node tests/app/app.mjs » lance tout ; un nom en argument lance une seule partie.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import toneMidi from '@tonejs/midi'
import { launch, newData, resize } from './launch.mjs'

const exe = process.env.CHORD_EXE
const start = (data, options) => launch(data, { exe, ...options })
const nav = (page, name) => page.locator('.nav button', { hasText: name }).first().click()
// Deux claviers peuvent être à l'écran : on compte les notes, pas les touches.
const lit = (page) => page.evaluate(() => [...new Set([...document.querySelectorAll('.piano .lit')].map((key) => Number(key.dataset.midi)))].sort((a, b) => a - b))
const until = async (what, check, ms = 6000) => { const end = Date.now() + ms; for (;;) { try { const value = await check(); if (value) return value } catch (error) { if (Date.now() > end) throw error } if (Date.now() > end) assert.fail(`attendu : ${what}`); await new Promise((r) => setTimeout(r, 40)) } }
const add = async (page, text) => { await page.locator('.entry input').fill(text); await page.keyboard.press('Enter'); await page.locator('.entry input').blur() }
const names = (page) => page.locator('.big[data-block] b').allTextContents()
const clean = (errors) => assert.deepEqual(errors, [], 'erreurs dans la console')
/** Écoute la sortie du logiciel : renvoie le niveau sonore réel. */
const tap = async (page, more = '') => {
  await page.addInitScript(`{
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (target, ...rest) {
      if (target === this.context.destination && !(this.context instanceof OfflineAudioContext)) { const tap = new AnalyserNode(this.context, { fftSize: 8192 }); connect.call(this, tap); window.__contexts = (window.__contexts ?? 0) + 1; window.__level = () => { const data = new Float32Array(8192); tap.getFloatTimeDomainData(data); return Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length) } }
      return connect.call(this, target, ...rest)
    }
    ${more}
  }`)
  await page.reload()
  await page.waitForSelector('.app main')
}
const level = (page) => page.evaluate(() => window.__level?.() ?? 0)

const parts = {
  async clavier() {
    const { app, page, errors } = await start(newData())
    // Le piano se charge lentement : une touche enfoncée avant la fin doit quand même sonner.
    await tap(page, "const load = window.fetch; window.fetch = async (url, ...rest) => { if (String(url).includes('/piano/')) await new Promise((done) => setTimeout(done, 2500)); return load(url, ...rest) }")
    await nav(page, 'Accords')
    await page.locator('.dock .piano').waitFor()
    // Touches physiques : A Z E en AZERTY sont KeyQ KeyW KeyE.
    for (const code of ['KeyQ', 'Digit3', 'KeyT', 'KeyU', 'KeyI', 'KeyO']) await page.keyboard.down(code)
    assert.deepEqual(await lit(page), [60, 63, 67, 71, 72, 74], 'six touches ensemble')
    await until('un son', async () => (await level(page)) > 0.005)
    await page.keyboard.down('KeyQ')
    assert.equal((await lit(page)).length, 6, 'la répétition de Windows ne rejoue pas la note')
    await page.keyboard.press('PageUp')
    await page.keyboard.up('KeyQ')
    assert.deepEqual(await lit(page), [63, 67, 71, 72, 74], 'changer d’octave ne bloque aucune note')
    for (const code of ['Digit3', 'KeyT', 'KeyU', 'KeyI', 'KeyO']) await page.keyboard.up(code)
    assert.deepEqual(await lit(page), [])
    await page.keyboard.press('PageDown')
    await until('le silence', async () => (await level(page)) < 0.002, 9000)
    for (const code of ['KeyQ', 'Digit3', 'KeyT']) await page.keyboard.down(code)
    // Fenêtre quittée en jouant : tout s'arrête.
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    assert.deepEqual(await lit(page), [])
    for (const code of ['KeyQ', 'Digit3', 'KeyT']) await page.keyboard.up(code)
    // Souris : appuyer, glisser, relâcher.
    const box = await page.locator('.dock [data-midi="60"]').boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 20)
    await page.mouse.down()
    assert.deepEqual(await lit(page), [60])
    await page.mouse.move(box.x + box.width * 1.5, box.y + box.height - 20, { steps: 4 })
    assert.deepEqual(await lit(page), [62])
    await page.mouse.up()
    assert.deepEqual(await lit(page), [])
    // Au Studio, les lettres ne jouent pas : on y écrit des accords.
    await nav(page, 'Studio')
    await page.keyboard.down('KeyQ')
    assert.deepEqual(await lit(page), [])
    await page.keyboard.up('KeyQ')
    await page.locator('.entry input').focus()
    await page.keyboard.type('qwe')
    assert.deepEqual(await lit(page), [], 'écrire dans un champ ne joue rien')
    await page.locator('.entry input').fill('')
    await page.locator('.entry input').blur()
    // Touche personnalisée.
    await page.keyboard.press('Control+,')
    const key = page.locator('.piano.mid [data-midi="48"]')
    await key.scrollIntoViewIfNeeded()
    const at = await key.boundingBox()
    await page.mouse.click(at.x + at.width / 2, at.y + at.height - 8)
    await page.getByText('Appuie sur la touche qui jouera C').waitFor()
    await page.keyboard.press('KeyA')
    await nav(page, 'Accords')
    await page.keyboard.down('KeyA')
    assert.deepEqual(await lit(page), [48])
    await page.keyboard.up('KeyA')
    // Tous les instruments sonnent, sans recréer le moteur audio.
    for (const id of ['electric', 'rhodes', 'soft', 'analog', 'pad', 'pluck', 'piano']) {
      await page.getByLabel('Instrument').selectOption(id)
      await page.keyboard.down('KeyQ')
      await until(`le son de ${id}`, async () => (await level(page)) > 0.003)
      await page.keyboard.up('KeyQ')
    }
    assert.equal(await page.evaluate(() => window.__contexts), 1)
    clean(errors)
    await app.close()
  },

  async midi() {
    const { app, page, errors } = await start(newData())
    assert.match(await page.evaluate(() => navigator.requestMIDIAccess().then((access) => `ok ${access.inputs.size}`, String)), /^ok/, 'accès MIDI réel')
    await tap(page, `
      const input = (name) => ({ id: name, name, state: 'connected', onmidimessage: null })
      const access = { inputs: new Map([['Akai', input('Akai')], ['Arturia', input('Arturia')]]), onstatechange: null }
      window.__midi = access
      window.__send = (name, ...data) => access.inputs.get(name).onmidimessage?.({ data: Uint8Array.from(data) })
      navigator.requestMIDIAccess = async () => access`)
    await nav(page, 'Accords')
    await page.locator('.foot p', { hasText: 'Akai' }).waitFor()
    const send = (name, ...data) => page.evaluate(([n, d]) => window.__send(n, ...d), [name, data])
    await send('Akai', 0x90, 60, 100)
    await send('Akai', 0x90, 64, 40)
    assert.deepEqual(await lit(page), [60, 64])
    await send('Akai', 0x90, 64, 0)
    assert.deepEqual(await lit(page), [60], 'vélocité zéro = relâcher')
    await until('la note MIDI', async () => (await level(page)) > 0.005)
    await send('Akai', 0xb0, 64, 127)
    await send('Akai', 0x80, 60, 0)
    await page.waitForTimeout(500)
    assert.ok((await level(page)) > 0.002, 'la pédale tient le son')
    await send('Akai', 0xb0, 64, 0)
    await until('le silence après la pédale', async () => (await level(page)) < 0.002)
    // Un accord cliqué s'arrête toujours, même pédale enfoncée.
    await send('Akai', 0xb0, 64, 127)
    await page.locator('.card.chord').first().click()
    await until('l’accord cliqué', async () => (await level(page)) > 0.005)
    await until('la fin de l’accord cliqué', async () => (await level(page)) < 0.002, 9000)
    await send('Akai', 0xb0, 64, 0)
    // Souris et MIDI en même temps, puis débranchement en pleine note.
    await page.keyboard.down('KeyT')
    await send('Akai', 0x90, 72, 90)
    assert.deepEqual(await lit(page), [67, 72])
    await page.keyboard.up('KeyT')
    assert.deepEqual(await lit(page), [72], 'relâcher le clavier de l’ordinateur ne coupe pas la note MIDI')
    await page.evaluate(() => { window.__midi.inputs.get('Akai').state = 'disconnected'; window.__midi.onstatechange() })
    assert.deepEqual(await lit(page), [], 'débrancher coupe les notes')
    await page.locator('.foot p', { hasText: 'Arturia' }).waitFor()
    await nav(page, 'Réglages')
    await page.getByLabel('Appareil').selectOption('Arturia')
    await nav(page, 'Accords')
    await page.evaluate(() => { window.__midi.inputs.get('Akai').state = 'connected'; window.__midi.onstatechange() })
    await send('Akai', 0x90, 60, 100)
    assert.deepEqual(await lit(page), [], 'seul l’appareil choisi joue')
    await send('Arturia', 0x91, 62, 100)
    assert.deepEqual(await lit(page), [62])
    await send('Arturia', 0x81, 62, 0)
    clean(errors)
    await app.close()
  },

  async studio() {
    const data = newData()
    let { app, page, errors } = await start(data)
    await tap(page)
    const card = (i) => page.locator('.big[data-block]').nth(i)
    const silent = (what, ms) => until(what, async () => (await level(page)) < 0.002, ms)
    const four = ['Cm7', 'Abmaj7', 'Ebmaj7', 'Bb7']
    await add(page, 'zz9')
    await page.getByText('« zz9 » n’est pas reconnu').waitFor()
    await add(page, four.join(' '))
    assert.deepEqual(await names(page), four)
    // Glisser le premier accord sur le deuxième.
    const middle = async (i) => { const box = await card(i).boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2] }
    const [from, to] = [await middle(0), await middle(1)]
    await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 12 }); await page.mouse.up()
    assert.deepEqual(await names(page), ['Abmaj7', 'Cm7', 'Ebmaj7', 'Bb7'])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await names(page), four, 'un déplacement s’annule en une fois')
    await page.keyboard.press('Control+y')
    assert.deepEqual(await names(page), ['Abmaj7', 'Cm7', 'Ebmaj7', 'Bb7'])
    await page.keyboard.press('Control+z')
    // Un clic choisit l'accord et le fait entendre : le son s'arrête tout seul.
    await card(0).click()
    await until('l’accord cliqué', async () => (await level(page)) > 0.005)
    await silent('la fin de l’accord cliqué', 9000)
    await page.getByLabel('Durée').selectOption('2')
    await page.keyboard.press('Control+d')
    assert.equal((await names(page)).length, 5)
    await page.keyboard.press('Delete')
    assert.equal((await names(page)).length, 4)
    // Remplacer un accord entier : proposition, puis choix libre.
    await card(3).click()
    const offered = await page.locator('.choices .chips button').first().textContent()
    await page.locator('.choices .chips button').first().click()
    assert.equal((await names(page))[3], offered)
    await page.getByText('Autre accord…').click()
    await page.locator('dialog .chips button', { hasText: /^D$/ }).click()
    await page.locator('dialog .card.chord', { hasText: 'Dm9' }).first().click()
    await page.getByText('Remplacer par Dm9').click()
    assert.equal((await names(page))[3], 'Dm9')
    await page.getByText('Plus de réglages').click()
    await page.getByLabel('Renversement').selectOption({ index: 2 })
    await page.getByLabel('Voicing').selectOption({ label: 'Drop 2' })
    // Note par note : au clavier du dessin, puis avec les boutons.
    await card(0).click()
    await page.getByText('Note par note').click()
    const keys = () => page.locator('.note-edit b').allTextContents()
    const press = async (midi) => { const box = await page.locator(`.piano.mid [data-midi="${midi}"]`).boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height - 8) }
    const cm7 = await keys()
    assert.deepEqual(cm7, ['C4', 'Eb4', 'G4', 'Bb4'])
    await press(74)
    assert.deepEqual([(await names(page))[0], (await keys()).at(-1)], ['Cm9', 'D5'])
    await press(74)
    assert.equal((await names(page))[0], 'Cm7')
    await page.getByRole('button', { name: 'Monter Eb4 d’un demi-ton' }).click()
    assert.equal((await names(page))[0], 'C7')
    await page.getByRole('button', { name: 'Retirer Bb4' }).click()
    assert.deepEqual([(await names(page))[0], await keys()], ['C', ['C4', 'E4', 'G4']])
    await press(62)
    await press(61)
    assert.equal((await names(page))[0], 'Cadd9*', 'aucun accord connu : le nom porte une étoile')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.big[aria-pressed=true]').count(), 0)
    await page.getByText('Réglages de la suite').click()
    await page.getByLabel('Notes personnelles').fill('Couplet, voix douce')
    await page.getByLabel('Notes personnelles').blur()
    const mine = await names(page)
    // Lecture : les accords s'allument, le son sort et suit d'une page à l'autre. Stop coupe tout, écho compris.
    await silent('le silence avant la lecture', 9000)
    await page.keyboard.press('Space')
    await until('du son', async () => (await level(page)) > 0.01)
    assert.equal(await page.locator('.big.now').count(), 1)
    await nav(page, 'Projets')
    await page.waitForTimeout(300)
    assert.ok((await level(page)) > 0.005, 'changer de page ne coupe pas la lecture')
    await page.locator('.stop').click()
    await silent('le silence après Stop', 2500)
    await page.waitForTimeout(1500)
    assert.ok((await level(page)) < 0.002, 'rien ne repart après Stop')
    await nav(page, 'Studio')
    // Générer : ambiance, nombre d'accords, notes par accord. La suite d'avant reste dans la liste.
    await page.locator('.moods button', { hasText: 'Jazz' }).click()
    await page.getByLabel('Nombre d’accords').fill('6')
    await page.getByRole('button', { name: '5', exact: true }).click()
    assert.equal(await page.locator('.idea').count(), 12)
    const ideas = () => page.locator('.idea').evaluateAll((all) => all.map((idea) => [...idea.querySelectorAll('.strip span')].map((chord) => chord.textContent).join(' ')))
    const one = await ideas()
    assert.ok(one.every((idea) => idea.split(' ').length === 6), 'six accords partout')
    await page.getByText('Générer d’autres suites').click()
    assert.notDeepEqual(await ideas(), one)
    await page.locator('.idea').nth(2).getByText('Écouter').click()
    await until('l’idée écoutée', async () => (await level(page)) > 0.01)
    await page.locator('.stop').click()
    await silent('le silence après Stop', 2500)
    const chosen = (await ideas())[2]
    await page.locator('.idea').nth(2).getByText('Utiliser').click()
    assert.equal((await names(page)).join(' '), chosen)
    await page.getByText('est gardée dans la liste.').waitFor()
    await card(0).click()
    await page.getByText('Note par note').click()
    for (let i = 0; i < 6; i++) { await card(i).click(); assert.equal((await keys()).length, 5, 'cinq notes par accord') }
    await page.getByText('Y revenir').click()
    assert.deepEqual(await names(page), mine)
    // Taille de fenêtre, fermeture, réouverture : tout revient.
    const place = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds())
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 60, y: 40, width: 1120, height: 660 }))
    const placed = await place()
    await page.getByRole('button', { name: '6', exact: true }).click()
    clean(errors)
    await app.close()
    // Le projet vient de la version 1.0.0 : il a aussi une mélodie et une basse.
    const db = new DatabaseSync(join(data, 'chord-explorer.db'))
    const saved = () => JSON.parse(db.prepare("SELECT json FROM docs WHERE kind = 'project'").get().json)
    const old = saved()
    const extra = [{ midi: 100, start: 0, beats: 64, velocity: 90 }]
    old.progressions = old.progressions.map((p) => ({ ...p, melody: extra, bass: extra }))
    db.prepare("UPDATE docs SET json = ? WHERE kind = 'project'").run(JSON.stringify(old));
    ({ app, page, errors } = await start(data))
    const again = await place()
    for (const side of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(again[side] - placed[side]) <= 2, `fenêtre rouverte au même endroit : ${JSON.stringify([placed, again])}`)
    await page.locator('.big[data-block]').first().waitFor()
    assert.deepEqual(await names(page), mine)
    assert.equal(await page.locator('.wishes button[aria-pressed=true]').textContent(), '6', 'réglage gardé, même changé juste avant de fermer')
    await page.getByText('Réglages de la suite').click()
    assert.equal(await page.getByLabel('Notes personnelles').inputValue(), 'Couplet, voix douce')
    // Export : le vrai fichier, relu par un autre lecteur. Ni mélodie ni basse, mais elles restent dans le projet.
    const out = join(data, 'sorties')
    mkdirSync(out)
    await app.evaluate(({ dialog }, path) => { dialog.showSaveDialogSync = () => path }, join(out, 'essai.mid'))
    await page.keyboard.press('Control+e')
    await page.getByText('Choisir l’emplacement').click()
    await page.getByText('Fichier enregistré.').waitFor()
    const midi = new toneMidi.Midi(readFileSync(join(out, 'essai.mid')))
    assert.deepEqual(midi.tracks.map((track) => track.name), ['Accords'])
    assert.deepEqual(midi.tracks[0].notes.filter((note) => note.time === 0).map((note) => note.midi).sort(), [60, 61, 62, 64, 67], 'les notes choisies une par une')
    assert.equal(midi.tracks[0].notes.length, 18)
    assert.equal(Math.round(midi.header.tempos[0].bpm), 90)
    await until('la fenêtre d’export fermée', async () => !(await page.locator('dialog[open]').count()))
    await add(page, 'G7')
    await until('l’enregistrement', () => saved().progressions.some((p) => p.chords.length === 5))
    assert.ok(saved().progressions.every((p) => p.melody.length === 1 && p.bass.length === 1), 'mélodie et basse toujours dans le projet')
    db.close()
    // Le fichier exporté se réimporte.
    await nav(page, 'Projets')
    const file = readFileSync(join(out, 'essai.mid')).toString('base64')
    await page.locator('.drop').waitFor()
    await page.evaluate((base64) => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'essai.mid')); transfer.items.add(new File(['pas du midi'], 'faux.mid')); document.querySelector('.drop').dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true })) }, file)
    await page.getByText('faux.mid : Ce fichier n’est pas un fichier MIDI valide.').waitFor()
    assert.deepEqual((await names(page)).slice(1), mine.slice(1), 'accords reconnus à l’import')
    clean(errors)
    await app.close()
  },

  async projets() {
    const data = newData()
    let { app, page, errors } = await start(data)
    await nav(page, 'Projets')
    await page.getByText('Nouveau projet').click()
    await page.locator('dialog input').fill('Album')
    await page.keyboard.press('Enter')
    await add(page, 'Dm7 G7 Cmaj7')
    await nav(page, 'Projets')
    await page.locator('.project').first().getByLabel('Dupliquer').click()
    assert.equal(await page.locator('.project').count(), 3)
    await page.locator('.project', { hasText: 'Album (copie)' }).getByLabel('Supprimer').click()
    await page.locator('dialog').getByText('Annuler').click()
    assert.equal(await page.locator('.project').count(), 3, 'annuler ne supprime rien')
    await page.locator('.project', { hasText: 'Album (copie)' }).getByLabel('Supprimer').click()
    await page.locator('dialog button', { hasText: 'Supprimer' }).dblclick()
    await until('deux projets', async () => (await page.locator('.project').count()) === 2)
    await page.getByRole('button', { name: 'Projets supprimés' }).click()
    await page.getByText('Restaurer').click()
    await until('le retour du projet', async () => (await page.locator('.project').count()) === 3)
    // Export puis réimport du projet : jamais d'écrasement.
    const file = join(data, 'album.chordproj')
    await app.evaluate(({ dialog }, path) => { dialog.showSaveDialogSync = () => path }, file)
    await page.locator('.project', { hasText: 'Album' }).last().getByLabel('Exporter le projet dans un fichier').click()
    await page.getByText('Fichier enregistré.').waitFor()
    await page.evaluate((text) => { const transfer = new DataTransfer(); transfer.items.add(new File([text], 'album.chordproj')); transfer.items.add(new File(['{"project":{"name":3}}'], 'casse.chordproj')); document.querySelector('.drop').dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true })) }, readFileSync(file, 'utf8'))
    await page.getByText('casse.chordproj : Ce fichier n’est pas un projet').waitFor()
    assert.equal(await page.locator('.project').count(), 4)
    clean(errors)
    await page.waitForTimeout(800)

    // Le logiciel reste ouvert jusqu'au lendemain : la copie du nouveau jour se fait au premier enregistrement.
    const today = join(data, 'sauvegardes', `${new Date().toISOString().slice(0, 10)}.db`)
    rmSync(today)
    await nav(page, 'Studio')
    await add(page, 'Em7')
    await until('la copie du jour', () => existsSync(today))

    // Enregistrement impossible : un autre programme verrouille la base.
    const lock = new DatabaseSync(join(data, 'chord-explorer.db'))
    lock.exec('BEGIN EXCLUSIVE')
    await nav(page, 'Studio')
    await add(page, 'Fm7')
    await page.getByText('Impossible d’enregistrer.').waitFor()
    await page.getByText('Non enregistré').waitFor()
    // Fermer à ce moment : le logiciel prévient et reste ouvert.
    await app.evaluate(({ dialog, BrowserWindow }) => { globalThis.asked = 0; dialog.showMessageBoxSync = () => { globalThis.asked++; return 0 }; BrowserWindow.getAllWindows()[0].close() })
    await until('la question à la fermeture', () => app.evaluate(() => globalThis.asked === 1))
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1)
    lock.exec('ROLLBACK'); lock.close()
    await until('la reprise automatique', async () => (await page.locator('.saving').textContent()) === 'Enregistré', 12000)

    // Panne de l'interface : elle revient avec le travail et un message.
    const count = (await names(page)).length
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer())
    await until('le message de reprise', () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(`document.body.innerText.includes('redémarré') && document.querySelectorAll('.big[data-block]').length`)), 15000)
      .then((columns) => assert.equal(columns, count))
    await app.close()

    // Base abîmée : la copie du jour revient, et on le dit.
    writeFileSync(join(data, 'chord-explorer.db'), 'abîmé'.repeat(3000));
    ({ app, page } = await start(data))
    await page.getByText('Le fichier de projets était abîmé.').waitFor()
    await app.close()

    // Dossier choisi introuvable (clé USB retirée) : le dossier d'origine le remplace pour de bon, et on le dit.
    writeFileSync(join(data, 'config.json'), JSON.stringify({ dataDir: join(data, 'cle-absente') }));
    ({ app, page } = await start(data))
    await page.getByText('Le dossier des projets est introuvable').waitFor()
    assert.equal(await page.evaluate(async () => (await window.api.start()).dataDir), data)
    await app.close()
    assert.equal(JSON.parse(readFileSync(join(data, 'config.json'), 'utf8')).dataDir, data)
  },

  async reglages() {
    const data = newData()
    let { app, page, errors } = await start(data)
    const single = spawnExtra(data)
    await page.keyboard.press('Control+,')
    await page.locator('.palettes button', { hasText: 'Papier' }).click()
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(235, 230, 220)')
    await page.locator('.swatches input').first().evaluate((input) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '#203040'); input.dispatchEvent(new Event('input', { bubbles: true })) })
    assert.equal(await page.locator('.palettes button[aria-pressed=true]').textContent(), 'La mienne')
    // Raccourci : lettre seule refusée, doublon refusé, puis accepté.
    const row = page.locator('.shortcuts div', { hasText: 'Lecture en boucle' }).locator('button')
    await row.click()
    await page.keyboard.press('b')
    await page.getByText('Ajoute Ctrl ou Alt').waitFor()
    await page.keyboard.press('Control+k')
    await page.getByText('sert déjà à « Rechercher »').waitFor()
    await page.keyboard.press('Control+b')
    assert.equal(await row.textContent(), 'Ctrl + B')
    const loop = page.locator('.top [data-shortcut=loop]')
    const was = await loop.getAttribute('aria-pressed')
    await page.keyboard.press('Control+b')
    assert.notEqual(await loop.getAttribute('aria-pressed'), was)
    // Recherche : au clavier, avec Échap et le retour.
    await page.keyboard.press('Control+k')
    await page.locator('.search input').fill('septième majeure')
    await until('des résultats', async () => (await page.locator('.result').count()) > 0)
    await page.locator('.search input').fill('Fm9')
    await until('Fm9', async () => (await page.locator('.result b').first().textContent()) === 'Fm9')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('.glass h1').textContent(), 'Fm9')
    await page.locator('.side [aria-label="Ajouter aux favoris"]').click()
    await page.keyboard.press('Alt+ArrowLeft')
    await page.getByRole('heading', { name: 'Réglages', exact: true }).waitFor()
    // Cours : réussir un exercice joué, garder le résultat.
    await nav(page, 'Cours')
    await page.getByText('Les notes', { exact: true }).click()
    await page.getByText('Répondre au clavier').first().click()
    await page.keyboard.press('KeyW')
    await page.getByText('Cette note ne fait pas partie').waitFor()
    await page.keyboard.press('KeyQ')
    await page.getByText('Juste.').waitFor()
    clean(errors)
    await app.close()
    await single;
    ({ app, page, errors } = await start(data))
    await page.getByRole('heading', { name: 'Ma suite d’accords' }).waitFor()
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(32, 48, 64)', 'palette gardée')
    const kept = async () => {
      await nav(page, 'Accords')
      await page.getByRole('switch', { name: 'Favoris' }).check()
      assert.deepEqual(await page.locator('.cards .card.chord b').allTextContents(), ['Fm9'], 'favori gardé')
      await nav(page, 'Cours')
      await page.getByLabel('Réussi').or(page.getByText(/^1 sur \d+ exercices/)).first().waitFor()
    }
    await kept()
    // Rétablir les réglages garde favoris et cours.
    await page.keyboard.press('Control+,')
    await page.getByText('Rétablir les réglages de départ').click()
    await page.locator('dialog').getByText('Rétablir', { exact: true }).click()
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(27, 27, 26)')
    await kept()
    // Sécurité : pas de Node dans la page, pas de fichier hors du logiciel, pas de site extérieur.
    assert.equal(await page.evaluate(() => typeof process + typeof require), 'undefinedundefined')
    assert.equal(await page.evaluate(() => fetch('app://bundle/..%2f..%2fpackage.json').then((r) => r.status, () => 'refus')), 403)
    assert.equal(await page.evaluate(() => fetch('https://example.com').then(() => 'ok', () => 'refus')), 'refus')
    await page.evaluate(() => { location.href = 'https://example.com' })
    await page.waitForTimeout(300)
    assert.match(page.url(), /^app:/)
    assert.equal(await page.evaluate(() => window.open('https://example.com')), null)
    assert.equal(await page.evaluate(() => window.api.save([{ kind: 'x', id: '../a', json: '{}' }]).then(() => 'ok', () => 'refus')), 'refus')
    await app.close()
  },

  /** Ce qui doit être retenu, les pannes de matériel et la mémoire après un long usage. */
  async finition() {
    const data = newData()
    let { app, page, errors } = await start(data)
    const view = () => app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows()[0]; return { max: w.isMaximized(), full: w.isFullScreen(), min: w.getMinimumSize(), ...w.getBounds(), area: screen.getPrimaryDisplay().workArea } })
    const first = await view()
    assert.ok(!first.max && !first.full && first.width < first.area.width && first.height < first.area.height, 'ni maximisée, ni plein écran, ni plus grande que l’écran')
    assert.ok(first.min[0] >= 900 && first.min[1] >= 550, 'taille minimale')
    // Filtres, comparaison, recherche, défilement.
    await nav(page, 'Accords')
    await page.getByLabel('Famille').selectOption({ index: 2 })
    const count = await page.locator('.card.chord').count()
    await nav(page, 'Bibliothèque')
    await page.locator('.scroll').first().evaluate((e) => { e.scrollTop = 300 })
    await page.waitForTimeout(100)
    await page.locator('.card').nth(9).click()
    await page.keyboard.press('Alt+ArrowLeft')
    await until('le défilement retrouvé', () => page.locator('.scroll').first().evaluate((e) => e.scrollTop === 300))
    await page.keyboard.press('Control+k')
    await page.locator('.search input').fill('dorien')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('dialog[open]').count(), 0, 'Échap ferme la recherche')
    await page.keyboard.press('Control+k')
    assert.equal(await page.locator('.search input').inputValue(), 'dorien')
    await page.keyboard.press('Escape')
    await nav(page, 'Cours')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].maximize())
    await until('la fenêtre agrandie', async () => (await view()).max)
    clean(errors)
    await app.close();
    ({ app, page, errors } = await start(data))
    assert.ok((await view()).max, 'état agrandi retenu')
    await page.locator('.nav button[aria-current]', { hasText: 'Studio' }).waitFor()
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].unmaximize())
    await until('la taille d’avant', async () => { const now = await view(); return !now.max && Math.abs(now.width - first.width) <= 4 && Math.abs(now.height - first.height) <= 4 })
    await nav(page, 'Accords')
    await page.locator('.card.chord').first().waitFor()
    assert.equal(await page.locator('.card.chord').count(), count, 'filtre retenu')
    await page.getByLabel('Effacer les filtres').click()
    assert.ok((await page.locator('.card.chord').count()) > count)

    // Casque débranché puis rebranché : message, son sur la sortie de Windows, retour au casque.
    await tap(page, `
      window.__sinks = []; window.__plugged = true
      AudioContext.prototype.setSinkId = async function (id) { if (id && !window.__plugged) throw new Error('absent'); window.__sinks.push(id) }
      navigator.mediaDevices.enumerateDevices = async () => (window.__plugged ? [{ kind: 'audiooutput', deviceId: 'casque', label: 'Mon casque' }] : [])
      const start = AudioScheduledSourceNode.prototype.start; window.__live = 0
      for (const type of [OscillatorNode, AudioBufferSourceNode]) { const own = type.prototype.start ?? start; type.prototype.start = function (...rest) { window.__live++; this.addEventListener('ended', () => window.__live--); return own.apply(this, rest) } }`)
    await page.keyboard.press('Control+,')
    await page.getByLabel('Sortie audio').selectOption('casque')
    const sinks = () => page.evaluate(() => window.__sinks.at(-1))
    await until('le casque', async () => (await sinks()) === 'casque')
    const plug = (here) => page.evaluate((on) => { window.__plugged = on; navigator.mediaDevices.dispatchEvent(new Event('devicechange')) }, here)
    await plug(false)
    await page.getByText('La sortie audio choisie n’est pas branchée.').waitFor()
    await until('la sortie de Windows', async () => (await sinks()) === '')
    await plug(true)
    await until('le retour du casque', async () => (await sinks()) === 'casque')

    // Long usage : 600 notes et 150 changements de page. Les voix et la mémoire sont rendues.
    const cdp = await page.context().newCDPSession(page)
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6 }
    const nodes = async () => (await cdp.send('Memory.getDOMCounters'))
    const use = async (rounds) => page.evaluate(async (n) => {
      const pages = [...document.querySelectorAll('.nav button')].slice(0, 5), codes = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI']
      for (let i = 0; i < n; i++) {
        pages[i % 5].click()
        await new Promise((r) => setTimeout(r, 25))
        if (i % 10 !== 1) continue
        for (let k = 0; k < 40; k++) { const code = codes[k % 8]; window.dispatchEvent(new KeyboardEvent('keydown', { code, key: 'x', bubbles: true })); await new Promise((r) => setTimeout(r, 8)); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: 'x', bubbles: true })) }
      }
    }, rounds)
    await page.getByLabel('Instrument').first().selectOption('analog')
    await use(30)
    await until('les voix rendues', () => page.evaluate(() => window.__live === 0), 9000)
    const before = [await heap(), (await nodes()).jsEventListeners]
    await use(150)
    await until('les voix rendues après un long usage', () => page.evaluate(() => window.__live === 0), 9000)
    const after = [await heap(), (await nodes()).jsEventListeners]
    console.log('mémoire et écouteurs :', JSON.stringify([before, after].map(([mb, n]) => [Math.round(mb * 10) / 10, n])))
    assert.ok(after[0] - before[0] < 3, 'mémoire stable')
    assert.ok(after[1] - before[1] < 60, 'écouteurs rendus')
    clean(errors)
    await app.close()
  },

  /** Toutes les pages, à plusieurs tailles et dans plusieurs palettes : rien ne dépasse, le texte se lit. */
  async affichage() {
    const { app, page, errors } = await start(newData())
    await nav(page, 'Studio')
    await add(page, 'Cm7 Abmaj7 Ebmaj7 Bb7 Fm9 G7 C7sus4 Dbmaj7#11')
    const problems = []
    const check = async (label) => {
      for (const id of ['Accords', 'Bibliothèque', 'Cours', 'Projets', 'Réglages', 'Studio']) {
        await page.locator(`.nav button[aria-label="${id}"]`).click()
        await page.waitForTimeout(130)
        problems.push(...(await page.evaluate(audit, `${label}, ${id}`)))
      }
      // Le Studio, avec un accord ouvert dans chaque mode et tous les réglages dépliés.
      await page.locator('.big[data-block]').nth(1).click()
      for (const mode of ['Note par note', 'Accord entier']) {
        await page.getByText(mode).click()
        await page.evaluate(() => document.querySelectorAll('.studio details').forEach((e) => { e.open = true }))
        await page.waitForTimeout(130)
        problems.push(...(await page.evaluate(audit, `${label}, ${mode}`)))
      }
      await page.keyboard.press('Escape')
    }
    for (const [w, h] of [[1040, 620], [1380, 860], [1920, 1080]]) { await resize(app, w, h); await page.waitForTimeout(150); await check(`${w}x${h}`) }
    await resize(app, 1380, 860)
    for (const name of ['Cuivre', 'Nuit bleue', 'Prune', 'Lagune', 'Graphite', 'Papier']) { await page.getByLabel('Réglages', { exact: true }).click(); await page.locator('.palettes button', { hasText: name }).click(); await check(name) }
    await page.getByLabel('Réglages', { exact: true }).click()
    await page.getByText('150 %').click()
    await check('zoom 150 %')
    assert.deepEqual([...new Set(problems)], [])
    clean(errors)
    await app.close()
  },

  async fluidite() {
    const data = newData()
    let { app, page } = await start(data)
    await page.waitForTimeout(700)
    // Un très gros projet : 60 progressions de 64 accords, 1500 notes de mélodie chacune.
    const block = (i) => ({ id: `b${i}`, root: 'CDEFGAB'[i % 7], type: 'm7', octave: 4, inversion: i % 4, voicing: 'close', beats: 4, velocity: 90 })
    const big = { id: 'gros', name: 'Gros projet', description: '', created: 1, updated: Date.now() + 1e6, progressions: Array.from({ length: 60 }, (_, p) => ({ id: `p${p}`, name: `Partie ${p}`, key: { root: 'C', scale: 'minor' }, bpm: 120, meter: [4, 4], notes: '', bass: [], chords: Array.from({ length: 64 }, (_, i) => block(i)), melody: Array.from({ length: 1500 }, (_, i) => ({ midi: 60 + (i % 24), start: i / 6, beats: 1 / 6, velocity: 90 })) })) }
    await app.close()
    const db = new DatabaseSync(join(data, 'chord-explorer.db'))
    db.prepare('INSERT INTO docs VALUES (?, ?, ?, ?)').run('project', 'gros', JSON.stringify(big), Date.now())
    db.close()
    const again = await start(data);
    ({ app, page } = again)
    await tap(page)
    await nav(page, 'Projets')
    await page.locator('.project', { hasText: 'Gros projet' }).getByText('Partie 0', { exact: true }).click()
    await page.locator('.big[data-block]').first().waitFor()
    const times = {}
    for (let round = 0; round < 3; round++) for (const name of ['Accords', 'Studio', 'Bibliothèque', 'Cours', 'Projets', 'Réglages']) {
      const ms = await page.evaluate((label) => new Promise((done) => { const t = performance.now(); [...document.querySelectorAll('.nav button')].find((b) => b.textContent.startsWith(label)).click(); requestAnimationFrame(() => setTimeout(() => done(performance.now() - t), 0)) }), name)
      if (round) times[name] = Math.max(times[name] ?? 0, Math.round(ms))
    }
    // Retouche d'une note du gros projet : temps de calcul de l'image suivante.
    await nav(page, 'Studio')
    await page.locator('.big[data-block]').first().click()
    const edit = Math.round(await page.evaluate(() => new Promise((done) => { const t = performance.now(); document.querySelector('[data-shortcut=duplicate]').click(); requestAnimationFrame(() => setTimeout(() => done(performance.now() - t), 0)) })))
    await page.keyboard.press('Space')
    await page.waitForTimeout(1500)
    const frames = await page.evaluate(() => new Promise((done) => { const list = []; let last = performance.now(); const step = (now) => { list.push(now - last); last = now; if (list.length < 120) requestAnimationFrame(step); else done(list.sort((a, b) => a - b)) }; requestAnimationFrame(step) }))
    await page.keyboard.press('Space')
    // Après l'arrêt, le logiciel ne doit presque rien consommer.
    await page.waitForTimeout(4000)
    await app.evaluate(({ app: a }) => a.getAppMetrics())
    await page.waitForTimeout(5000)
    const metrics = await app.evaluate(({ app: a }) => a.getAppMetrics().map((m) => ({ type: m.type, cpu: m.cpu.percentCPUUsage, mb: Math.round(m.memory.privateBytes / 1024) })))
    const report = { ouverture_ms: again.ms, pages_ms: times, retouche_ms: edit, image_mediane_ms: Math.round(frames[60]), image_lente_ms: Math.round(frames[117]), repos_cpu: Math.round(metrics.reduce((s, m) => s + m.cpu, 0) * 10) / 10, memoire_mo: metrics.reduce((s, m) => s + m.mb, 0) }
    console.log(JSON.stringify(report))
    assert.ok(Math.max(...Object.values(times)) < 250, 'changer de page reste immédiat')
    assert.ok(edit < 150, 'une retouche reste immédiate')
    assert.ok(report.image_mediane_ms <= 20, 'lecture fluide')
    assert.ok(report.repos_cpu < 5, 'repos sans calcul inutile')
    await app.close()
  },
}

/** Deuxième lancement avec les mêmes données : il doit s'effacer devant le premier. */
async function spawnExtra(data) {
  const electron = exe ?? (await import('electron')).default
  const child = spawn(electron, [...(exe ? [] : [process.cwd()]), `--user-data-dir=${data}`], { stdio: 'ignore' })
  const code = await Promise.race([new Promise((done) => child.on('exit', done)), new Promise((done) => setTimeout(() => done('encore ouvert'), 15000))])
  if (code === 'encore ouvert') child.kill()
  assert.equal(code, 0, 'une seule instance à la fois')
}

/** Exécuté dans la page : textes coupés, éléments hors de l'écran, contraste trop faible. */
function audit(label) {
  const found = []
  const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })
  const rgba = (color) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data] }
  const light = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const describe = (e) => `${label} : ${e.tagName.toLowerCase()}.${typeof e.className === 'string' ? e.className : ''} « ${(e.textContent ?? '').trim().slice(0, 30)} »`
  for (const e of document.querySelectorAll('.app *')) {
    if (e.closest('svg, .hidden, .piano, option')) continue
    const rect = e.getBoundingClientRect()
    const style = getComputedStyle(e)
    if (!rect.width || !rect.height || style.visibility === 'hidden') continue
    if (rect.right > innerWidth + 1 || rect.left < -1) found.push(`${describe(e)} dépasse de l'écran`)
    const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (!text) continue
    if (e.scrollWidth > e.clientWidth + 2 && style.display !== 'inline' && style.textOverflow !== 'ellipsis') found.push(`${describe(e)} texte coupé`)
    if (e.closest(':disabled, .glass, .meter, .dock, .palettes')) continue
    let node = e
    let back = null
    while (node && !back) { const s = getComputedStyle(node); const images = s.backgroundImage.match(/(?:rgba?|oklab|oklch|color)\([^()]*\)/g); const color = images && !images[0].includes('transparent') && !['SELECT'].includes(node.tagName) ? images[0] : s.backgroundColor; if (rgba(color)[3] > 200) back = rgba(color); node = node.parentElement }
    const [a, b] = [light(rgba(style.color)), light(back ?? [0, 0, 0])]
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    if (ratio < 4.4) found.push(`${describe(e)} contraste ${ratio.toFixed(1)}`)
  }
  return found
}

const [only] = process.argv.slice(2)
if (only) {
  const t = Date.now()
  await parts[only]()
  console.log(`${only} : réussi en ${Math.round((Date.now() - t) / 1000)} s`)
} else {
  // Trois parties à la fois : assez pour aller vite, sans fausser les mesures de son.
  const queue = Object.keys(parts).filter((name) => name !== 'fluidite')
  let failed = false
  const run = (name) => new Promise((done) => { const child = spawn(process.execPath, [import.meta.filename, name], { stdio: 'inherit' }); child.on('exit', (code) => { if (code) { failed = true; console.log(`${name} : ÉCHEC`) } done() }) })
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) await run(queue.shift()) }))
  await run('fluidite')
  process.exit(failed ? 1 : 0)
}
