import { installVirtualClock } from './kit'
// ?record: freeze time so film.mjs can step frames deterministically
if (location.search.includes('record')) installVirtualClock({ fps: 30, epoch: 0 })
const { createRoot } = await import('react-dom/client')
const { SearchDemo } = await import('./SearchDemo')
createRoot(document.getElementById('root')!).render(<SearchDemo />)
