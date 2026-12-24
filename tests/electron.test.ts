import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { cleanName, createLog, freeName, readJson, writeSafely } from '../electron/files'
import { DB_NAME, open } from '../electron/store'
import { openingBounds } from '../electron/window'

let dir: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'chord-')) })
afterEach(() => rmSync(dir, { recursive: true, force: true }))
const project = (id: string, name: string) => ({ kind: 'project' as const, id, json: JSON.stringify({ name }) })
const minute = 60_000

describe('stockage', () => {
  test('enregistre, relit après fermeture, remplace', () => {
    const store = open(dir)
    store.save([project('a', 'Un'), { kind: 'app', id: 'settings', json: '{}' }])
    store.save([project('a', 'Deux')])
    store.close()
    const again = open(dir)
    expect(again.notice).toBeNull()
    expect(again.all()).toEqual(expect.arrayContaining([project('a', 'Deux')]))
    expect(again.all()).toHaveLength(2)
    again.close()
  })
  test('garde une version toutes les dix minutes, vingt au plus', () => {
    const store = open(dir)
    store.save([project('a', 'v0')], 1)
    store.save([project('a', 'v1')], 2 * minute)
    store.save([project('a', 'v2')], 3 * minute)
    expect(store.versions('a').map((v) => JSON.parse(v.json).name)).toEqual(['v0'])
    for (let i = 3; i < 40; i++) store.save([project('a', `v${i}`)], i * 11 * minute)
    expect(store.versions('a')).toHaveLength(20)
    expect(JSON.parse(store.versions('a')[0].json).name).toBe('v38')
    store.close()
  })
  test('un projet supprimé reste récupérable dans son dernier état', () => {
    const store = open(dir)
    store.save([project('a', 'v0')], 1)
    store.save([project('a', 'final')], 2)
    store.remove('a', 3)
    expect(store.all()).toEqual([])
    expect(store.deleted()).toEqual([{ id: 'a', saved: 3, json: '{"name":"final"}' }])
    store.save([project('a', 'final')], 4)
    expect(store.deleted()).toEqual([])
    store.close()
  })
  test('tout ou rien : une écriture impossible ne laisse pas de moitié', () => {
    const store = open(dir)
    expect(() => store.save([project('a', 'x'), { kind: 'project', id: 'b', json: null as never }])).toThrow()
    expect(store.all()).toEqual([])
    store.save([project('c', 'ok')])
    expect(store.all()).toHaveLength(1)
    store.close()
  })
  test('fichier abîmé : la copie saine la plus récente revient, l’ancien fichier est gardé', () => {
    const store = open(dir)
    store.save([project('a', 'sauvé')])
    store.backup('2026-01-01')
    store.close()
    writeFileSync(join(dir, 'sauvegardes', '2026-01-02.db'), 'copie abîmée elle aussi')
    writeFileSync(join(dir, DB_NAME), 'ceci n’est pas une base'.repeat(200))
    const repaired = open(dir)
    expect(repaired.notice).toContain('restaurée')
    expect(repaired.all()).toEqual([project('a', 'sauvé')])
    expect(readdirSync(dir).some((name) => name.includes('abime'))).toBe(true)
    repaired.close()
  })
  test('fichier abîmé : c’est la date qui compte, pas le nom de la copie', () => {
    const store = open(dir)
    store.save([project('a', 'vieux')])
    store.backup('avant-mise-a-jour-1.0.0')
    store.save([project('a', 'hier')])
    store.backup('2026-12-23')
    store.close()
    utimesSync(join(dir, 'sauvegardes', 'avant-mise-a-jour-1.0.0.db'), 1000, 1000)
    writeFileSync(join(dir, DB_NAME), 'ceci n’est pas une base'.repeat(200))
    const repaired = open(dir)
    expect(repaired.all()).toEqual([project('a', 'hier')])
    repaired.close()
  })
  test('copies : le tri marche aussi dans un dossier dont le nom contient « avant »', () => {
    const store = open(join(dir, 'davantage'))
    for (let day = 10; day < 20; day++) store.backup(`2026-01-${day}`)
    expect(readdirSync(join(dir, 'davantage', 'sauvegardes'))).toHaveLength(7)
    store.close()
  })
  test('copies : sept jours gardés, les copies « avant » jamais effacées, aucune remplacée', () => {
    const store = open(dir)
    store.backup('avant-import-2026-01-01')
    for (let day = 10; day < 20; day++) store.backup(`2026-01-${day}`)
    const names = readdirSync(join(dir, 'sauvegardes'))
    expect(names).toHaveLength(8)
    expect(names).toContain('avant-import-2026-01-01.db')
    store.save([project('z', 'après')])
    store.backup('2026-01-19')
    const copy = open(join(dir, 'autre'))
    expect(copy.all()).toEqual([])
    copy.close()
    store.copyTo(join(dir, 'ailleurs'))
    const moved = open(join(dir, 'ailleurs'))
    expect(moved.all()).toHaveLength(1)
    moved.close()
    expect(() => store.copyTo(join(dir, 'ailleurs'))).toThrow()
    store.close()
  })
})

describe('fenêtre', () => {
  const main = { x: 0, y: 0, width: 1920, height: 1040 }
  const second = { x: 1920, y: 0, width: 1280, height: 984 }
  test('première ouverture : confortable, centrée, jamais plein écran', () => {
    expect(openingBounds({}, [main])).toEqual({ width: 1380, height: 860, x: 270, y: 90 })
    const small = openingBounds({}, [{ x: 0, y: 0, width: 1093, height: 574 }])
    expect(small.width).toBeLessThanOrEqual(1093)
    expect(small.height).toBeLessThanOrEqual(574)
  })
  test('retrouve sa place, même sur un deuxième écran', () => {
    const saved = { x: 2000, y: 50, width: 1100, height: 700 }
    expect(openingBounds(saved, [main, second])).toEqual(saved)
  })
  test('écran débranché ou plus petit : la fenêtre revient en entier à l’écran', () => {
    const lost = openingBounds({ x: 2000, y: 50, width: 1100, height: 700 }, [main])
    expect(lost).toEqual({ width: 1100, height: 700, x: 410, y: 170 })
    expect(openingBounds({ x: 1500, y: 900, width: 1100, height: 700 }, [main])).toEqual({ width: 1100, height: 700, x: 820, y: 340 })
    expect(openingBounds({ x: -50, y: -30, width: 4000, height: 3000 }, [main])).toEqual(main)
  })
  test('valeurs abîmées : taille par défaut', () => expect(openingBounds({ x: NaN, y: 0, width: 900, height: 600 }, [main]).width).toBe(1380))
})

describe('fichiers', () => {
  test('noms acceptés par Windows et jamais écrasés', () => {
    expect([cleanName('Nuit: d/hiver?.mid'), cleanName('...'), cleanName('  a  b. ')]).toEqual(['Nuit d hiver.mid', 'Sans titre', 'a b'])
    const long = cleanName(`${'A'.repeat(200)} - Accords.mid`)
    expect(long).toHaveLength(120)
    expect(long).toMatch(/A - Accords\.mid$/)
    writeFileSync(join(dir, 'Basse.mid'), '')
    writeFileSync(join(dir, 'Basse (2).mid'), '')
    expect(freeName(dir, 'Basse.mid')).toBe(join(dir, 'Basse (3).mid'))
  })
  test('écriture sûre, lecture tolérante, journal', () => {
    const file = join(dir, 'x', 'config.json')
    writeSafely(file, '{"a":1}')
    expect(readJson(file, { a: 0, b: 2 })).toEqual({ a: 1, b: 2 })
    writeFileSync(file, '{abîmé')
    expect(readJson(file, { a: 0 })).toEqual({ a: 0 })
    expect(existsSync(`${file}.tmp`)).toBe(false)
    const log = createLog(join(dir, 'j', 'log.txt'))
    log('bonjour')
    expect(readFileSync(join(dir, 'j', 'log.txt'), 'utf8')).toContain('bonjour')
  })
})
