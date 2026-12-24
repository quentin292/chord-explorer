import type { Api, UpdateState } from './api.js' with { 'resolution-mode': 'import' }
import { contextBridge, ipcRenderer, webFrame } from 'electron'

const api: Api = {
  start: () => ipcRenderer.invoke('start'),
  save: (docs) => ipcRenderer.invoke('save', docs),
  saveNow: (docs) => ipcRenderer.sendSync('save-now', docs),
  remove: (id) => ipcRenderer.invoke('remove', id),
  versions: (id) => ipcRenderer.invoke('versions', id),
  deleted: () => ipcRenderer.invoke('deleted'),
  backup: (reason) => ipcRenderer.invoke('backup', reason),
  exportFiles: (files) => ipcRenderer.invoke('export', files),
  chooseExportDir: () => ipcRenderer.invoke('choose-export-dir'),
  chooseDataDir: () => ipcRenderer.invoke('choose-data-dir'),
  openFolder: (which) => ipcRenderer.invoke('open-folder', which),
  openLink: (url) => ipcRenderer.invoke('open-link', url),
  log: (message) => ipcRenderer.send('log', message),
  setWindowColors: (colors) => ipcRenderer.send('window-colors', colors),
  setZoom: (factor) => webFrame.setZoomFactor(factor),
  checkUpdate: () => ipcRenderer.invoke('update-check'),
  downloadUpdate: () => ipcRenderer.invoke('update-download'),
  installUpdate: () => ipcRenderer.invoke('update-install'),
  onUpdate: (listener) => { ipcRenderer.on('update', (_event, state: UpdateState) => listener(state)) },
}
contextBridge.exposeInMainWorld('api', api)
