import '@fontsource-variable/archivo/wdth.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { fail, load, set } from './app/store'
import { onAudioProblem } from './audio/engine'

window.addEventListener('error', (event) => window.api.log(`erreur : ${event.error?.stack ?? event.message}`))
window.addEventListener('unhandledrejection', (event) => window.api.log(`promesse : ${event.reason?.stack ?? event.reason}`))

const root = createRoot(document.getElementById('root')!)
window.api.onUpdate((update) => set({ update }))
onAudioProblem(fail)
try {
  await load()
  root.render(<App />)
} catch (error) {
  window.api.log(`démarrage : ${error}`)
  root.render(<div className="empty tall"><h3>Tes projets n’ont pas pu être lus</h3><p>Rien n’a été supprimé. Ferme le logiciel, puis relance-le.</p></div>)
}
