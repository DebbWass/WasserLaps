// Installing the app (REQ-014, ADR-022). The browser offers installation with a
// "beforeinstallprompt" event, which may come before any screen is shown, so it is caught
// as soon as the app starts and kept until Settings › Install uses it.

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallState = 'available' | 'installed' | 'unavailable'

let offer: InstallPrompt | null = null
let installed = false
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((l) => l())

const standalone = () => typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches

export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // the app offers it in Settings, not the browser's own bar
    offer = e as InstallPrompt
    changed()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    offer = null
    changed()
  })
}

export const subscribeInstall = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const installState = (): InstallState => (installed || standalone() ? 'installed' : offer ? 'available' : 'unavailable')

/** Shows the browser's install question; the offer can be used once. */
export async function install() {
  const o = offer
  if (!o) return
  offer = null
  await o.prompt()
  const { outcome } = await o.userChoice
  if (outcome === 'accepted') installed = true
  changed()
}
