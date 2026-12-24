import { app } from 'electron'
import updater from 'electron-updater'
import type { UpdateState } from './api.js'

// Mises à jour depuis GitHub Releases, en HTTPS. electron-updater vérifie l'empreinte SHA-512 du fichier avant de l'installer.

const { autoUpdater } = updater

export function createUpdates(send: (state: UpdateState) => void, log: (message: string) => void) {
  let state: UpdateState = { status: 'idle' }
  const set = (next: UpdateState) => { state = next; send(next) }
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.logger = { info: () => {}, warn: (m) => log(`maj : ${m}`), error: (m) => log(`maj : ${m}`), debug: () => {} }
  autoUpdater.on('update-available', ({ version, releaseNotes }) => set({ status: 'available', version, notes: typeof releaseNotes === 'string' ? releaseNotes : releaseNotes?.map((n) => n.note).join('\n') }))
  autoUpdater.on('update-not-available', () => set({ status: 'none' }))
  autoUpdater.on('download-progress', ({ percent }) => set({ ...state, status: 'downloading', percent }))
  autoUpdater.on('update-downloaded', () => set({ ...state, status: 'ready', percent: 100 }))

  const attempt = async (work: () => Promise<unknown>) => {
    try { await work() } catch (error) {
      const text = String(error)
      log(`maj : ${text}`)
      set({ status: 'error', message: /ERR_INTERNET|ERR_NAME|ENOTFOUND|ERR_NETWORK|ETIMEDOUT|ECONN|ERR_CONNECTION|ERR_PROXY/.test(text) ? 'Connexion impossible. Vérifie ta connexion Internet, puis réessaie.'
        : /404|No published|latest\.yml/.test(text) ? 'Aucune version publiée n’est disponible pour l’instant.'
        : /sha512|checksum/i.test(text) ? 'Le fichier reçu est incomplet ou modifié. Il n’a pas été installé. Réessaie plus tard.'
        : 'La mise à jour n’a pas pu aboutir. Ta version actuelle continue de fonctionner.' })
    }
  }
  return {
    async check() {
      if (!app.isPackaged) return set({ status: 'error', message: 'Les mises à jour fonctionnent seulement dans la version installée.' })
      // Une recherche ou un téléchargement en cours ne se lance pas deux fois.
      if (['checking', 'downloading', 'ready'].includes(state.status)) return send(state)
      set({ status: 'checking' })
      await attempt(() => autoUpdater.checkForUpdates())
    },
    async download() {
      if (state.status !== 'available') return
      set({ ...state, status: 'downloading', percent: 0 })
      await attempt(() => autoUpdater.downloadUpdate())
    },
    install() {
      if (state.status === 'ready') autoUpdater.quitAndInstall(false, true)
    },
  }
}
