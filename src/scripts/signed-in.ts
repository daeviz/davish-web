// What the top bar needs to show a signed-in visitor straight away, before
// the API has answered: the account's id (for its default picture) and the
// address of its photo. It is a hint for drawing, not proof of anything: the
// session is the API's httpOnly cookie, and every page that acts on the
// account asks the API first. Nothing else (no e-mail, no token) is kept.

export const API: string =
  import.meta.env.PUBLIC_API_URL ?? (import.meta.env.DEV ? 'http://localhost:8080' : 'https://api.davish.app')

const KEY = 'davish.account'
/** Sent on window whenever the hint changes; detail is the hint or null. */
export const CHANGED = 'davish:account'

export interface Hint {
  id: string
  avatar: string
}

export function readHint(): Hint | null {
  try {
    const h = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Hint> | null
    if (!h || typeof h.id !== 'string' || !h.id) return null
    // Only pictures the page's CSP allows anyway, and only over https.
    const avatar = typeof h.avatar === 'string' && h.avatar.startsWith('https://') ? h.avatar : ''
    return { id: h.id, avatar }
  } catch {
    return null
  }
}

function tell(h: Hint | null) {
  window.dispatchEvent(new CustomEvent<Hint | null>(CHANGED, { detail: h }))
}

/** Keeps the id, and the photo when given (an empty string removes it). */
export function saveHint(id: string, avatar?: string) {
  const before = readHint()
  const h: Hint = { id, avatar: avatar ?? (before?.id === id ? before.avatar : '') }
  try {
    localStorage.setItem(KEY, JSON.stringify(h))
  } catch {}
  tell(h)
}

export function clearHint() {
  try {
    localStorage.removeItem(KEY)
  } catch {}
  tell(null)
}
