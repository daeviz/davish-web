// The account button in the top bar. Someone who has signed in on this site
// sees their picture there, with a small menu, on every page; everyone else
// sees the plain "Account" link and this script asks the API nothing.
//
// The picture comes from the hint in signed-in.ts at once; the API is then
// asked who is signed in, and a session that ended puts the plain link back.
import { drawIdenticon } from './identicon'
import { API, CHANGED, clearHint, readHint, saveHint, type Hint } from './signed-in'

function init(box: HTMLElement) {
  const q = <T extends HTMLElement>(sel: string) => box.querySelector<T>(sel)!
  const photo = q<HTMLImageElement>('[data-nav-photo]')
  const ident = q('[data-nav-identicon]')
  const menu = q('[data-nav-menu]')
  const email = q('[data-nav-email]')
  const out = q<HTMLButtonElement>('[data-nav-signout]')
  let drawn = ''

  const paint = (h: Hint | null) => {
    box.classList.toggle('signed', h !== null)
    // The whole bar changes with it (see Nav.astro); Base.astro sets it before paint.
    document.documentElement.classList.toggle('signed-in', h !== null)
    menu.hidden = h === null
    if (!h) return
    if (h.avatar) photo.src = h.avatar
    else photo.removeAttribute('src')
    photo.hidden = !h.avatar
    ident.hidden = Boolean(h.avatar)
    if (!h.avatar && drawn !== h.id) {
      drawn = h.id
      void drawIdenticon(ident, h.id)
    }
  }
  // A photo that no longer loads: the pattern instead.
  photo.addEventListener('error', () => {
    photo.hidden = true
    ident.hidden = false
    const h = readHint()
    if (h && drawn !== h.id) {
      drawn = h.id
      void drawIdenticon(ident, h.id)
    }
  })

  let csrf = ''
  const check = async () => {
    try {
      const res = await fetch(`${API}/v1/me`, { credentials: 'include' })
      if (res.status === 401) return clearHint()
      if (!res.ok) return
      const r = (await res.json()) as { user: { id: string; email: string }; csrf: string }
      csrf = r.csrf
      email.textContent = r.user.email
      if (readHint()?.id !== r.user.id) saveHint(r.user.id)
    } catch {
      // Offline or the API is down: keep what is shown.
    }
  }

  paint(readHint())
  window.addEventListener(CHANGED, (e) => paint((e as CustomEvent<Hint | null>).detail))
  // Signing in or out in another tab.
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === 'davish.account') paint(readHint())
  })
  if (readHint()) void check()

  out.addEventListener('click', async () => {
    out.disabled = true
    if (!csrf) await check()
    try {
      await fetch(`${API}/v1/auth/logout`, { method: 'POST', credentials: 'include', headers: { 'X-CSRF': csrf } })
    } catch {}
    clearHint()
    location.href = box.dataset.signIn!
  })
}

const box = document.querySelector<HTMLElement>('[data-nav-account]')
if (box) init(box)
