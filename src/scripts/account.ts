// The account pages' only script: it talks to davish-api from the browser,
// as davish-api's docs/WEB.md describes.
//
// The session lives in an httpOnly cookie the API sets, so this script never
// sees it. What it does see is the CSRF token from /v1/me, which it keeps in
// memory only and sends back as X-CSRF on every request that changes
// something. Text from the API (e-mail, device names) is always put on the
// page with textContent, never as HTML, and the API's own error text is never
// shown: each error code has a translated text here. One-time tokens from
// e-mail links leave the address bar as soon as they are read.
import type { Dict } from '../i18n/en'
import { drawIdenticon } from './identicon'
import { API, clearHint, saveHint } from './signed-in'

type Strings = Dict['account']

interface User {
  id: string
  email: string
  email_verified: boolean
}

interface Account {
  id: string
  email: string
  /** The display name, or "". */
  name: string
  /** An address waiting for its link to be opened, or "". */
  pending_email: string
  /** The public profile's name, or "". */
  username?: string
  bio?: string
  /** Handles (and the website), by kind. */
  links?: Record<string, string>
  public_profile?: boolean
  /** When the username may change again, or null. */
  username_change_at?: string | null
  email_verified: boolean
  created_at: string
  devices: number
  records: number
  sync_enabled: boolean
  has_password: boolean
  providers: string[] | null
  avatar_url: string
  /** An uploaded cover picture, or "" for Davish's wallpaper. */
  cover_url?: string
  avatar_uploaded: boolean
  avatar_upload: boolean
  /** Two-step verification is on, and how many recovery codes are left. */
  two_factor?: boolean
  recovery_codes_left?: number
  /** Whether a reply to one of the account's comments is e-mailed. */
  reply_mail?: boolean
  /** Whether the account may review reported comments. */
  moderator?: boolean
}

interface Device {
  id: string
  name: string
  os: string
  app_version: string
  created_at: string
  last_seen_at: string
  revoked_at: string | null
  revoked_reason: string | null
  /** The types of system it connected to, when its person shows them. */
  systems?: string[]
}

interface Pending {
  device_name: string
  os: string
  app_version: string
  expires_in: number
}

/** The sign-in providers this site has a button for, and their names. */
const PROVIDERS: Record<string, string> = {
  github: 'GitHub',
  google: 'Google',
  x: 'X',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  facebook: 'Facebook',
}

class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly retryAfter = 0,
  ) {
    super(code)
  }
}

let csrf = ''

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET' && csrf) headers['X-CSRF'] = csrf
  let res: Response
  try {
    res = await fetch(API + path, {
      method,
      headers,
      credentials: 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'offline')
  }
  if (res.status === 204) return undefined as T
  const data: unknown = await res.json().catch(() => ({}))
  if (!res.ok) {
    const code = (data as { error?: { code?: string } }).error?.code ?? 'failed'
    throw new ApiError(res.status, code, Number(res.headers.get('Retry-After')) || 0)
  }
  return data as T
}

/** The signed-in person, or null; it also picks up the CSRF token. */
async function me(): Promise<User | null> {
  try {
    const r = await call<{ user: User; csrf: string }>('GET', '/v1/me')
    csrf = r.csrf
    saveHint(r.user.id)
    return r.user
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      clearHint()
      return null
    }
    throw e
  }
}

const root = document.querySelector<HTMLElement>('[data-account]')!
const t = JSON.parse(root.dataset.strings!) as Strings
const base = root.dataset.base! // "/" or "/vi/"
const lang = document.documentElement.lang
const params = new URLSearchParams(location.search)

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''))
const el = <T extends HTMLElement = HTMLElement>(sel: string, scope: ParentNode = root) =>
  scope.querySelector<T>(sel)!
const when = (iso: string) =>
  new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
/** How long ago, for the last week ("5 minutes ago"); null before that. */
function ago(iso: string): string | null {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  const [n, unit]: [number, Intl.RelativeTimeFormatUnit] =
    s < 60 ? [0, 'second'] : s < 3600 ? [s / 60, 'minute'] : s < 86400 ? [s / 3600, 'hour'] : [s / 86400, 'day']
  if (unit === 'day' && n >= 7) return null
  return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-Math.floor(n), unit)
}
const page = (name: string) => `${base}${name}/`

/** The message box nearest to an element: the first one up its ancestors. */
function boxNear(near: Element): HTMLElement | null {
  for (let n: Element | null = near; n && n !== root; n = n.parentElement) {
    const box = n.querySelector<HTMLElement>('[data-message]:not([data-message="page"])')
    if (box) return box
  }
  return null
}

/**
 * A message: next to the form or button it belongs to when there is one,
 * else the page's own. Error ones are announced to screen readers.
 */
function say(text: string, kind: 'error' | 'ok' = 'error', near?: Element) {
  const box = (near && boxNear(near)) ?? el('[data-message="page"]')
  box.textContent = text
  box.dataset.kind = kind
  box.hidden = !text
}

function explain(e: unknown, codes: Record<string, string> = {}): string {
  if (!(e instanceof ApiError)) return t.failed
  if (e.code === 'cancelled') return ''
  if (e.code === 'invalid_code') return t.twoFactor.wrong
  if (e.code === 'rate_limited') return fill(t.limited, { s: e.retryAfter || 60 })
  // Pictures, the cover and the public profile wait for a confirmed address.
  if (e.code === 'email_not_verified') return t.verifyFirst
  return codes[e.code] ?? (e.code === 'offline' ? t.offline : t.failed)
}

/** Where to go after signing in: a path on this site only. */
function next(fallback: string): string {
  const raw = params.get('next')
  if (!raw) return fallback
  try {
    const u = new URL(raw, location.origin)
    if (u.origin === location.origin) return u.pathname + u.search
  } catch {}
  return fallback
}

const signInFor = (back = location.pathname + location.search) =>
  `${page('sign-in')}?next=${encodeURIComponent(back)}`

/** Reads the one-time token from the address, then takes it out of the bar. */
function takeToken(): string {
  const token = params.get('token') ?? ''
  if (token) {
    const rest = new URLSearchParams(params)
    rest.delete('token')
    const q = rest.toString()
    history.replaceState(null, '', location.pathname + (q ? `?${q}` : ''))
  }
  return token
}

/** Disables a form's or block's buttons and fields while a request runs. */
async function busy<T>(scope: Element, work: () => Promise<T>): Promise<T> {
  const controls = [...scope.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input')]
  controls.forEach((c) => (c.disabled = true))
  try {
    return await work()
  } finally {
    controls.forEach((c) => (c.disabled = false))
  }
}

function show(name: string) {
  root.querySelectorAll<HTMLElement>('[data-view]').forEach((v) => (v.hidden = v.dataset.view !== name))
}

/** Runs a form's submit handler with the page's usual care. */
function onSubmit(form: HTMLFormElement, run: (data: FormData) => Promise<void>) {
  form.addEventListener('submit', (ev) => {
    ev.preventDefault()
    say('', 'error', form)
    const data = new FormData(form) // before busy(): disabled fields are left out
    void busy(form, () => run(data))
  })
}

/**
 * A place that asks for a second-step code: the app's 6 digits, or a
 * recovery code after "Use a recovery code". Returns what to send.
 */
function codeStep(scope: Element) {
  const app = el<HTMLElement>('[data-tf-app]', scope)
  const rec = el<HTMLElement>('[data-tf-recovery]', scope)
  const lead = scope.querySelector<HTMLElement>('[data-tf-lead]')
  const toggle = scope.querySelector<HTMLButtonElement>('[data-tf-switch]')
  const set = (recovery: boolean) => {
    app.hidden = recovery
    rec.hidden = !recovery
    if (lead) lead.textContent = (recovery ? lead.dataset.recovery : lead.dataset.app) ?? ''
    if (toggle) toggle.textContent = (recovery ? toggle.dataset.app : toggle.dataset.recovery) ?? ''
    el<HTMLInputElement>('input', recovery ? rec : app).required = true
    el<HTMLInputElement>('input', recovery ? app : rec).required = false
    el<HTMLInputElement>('input', recovery ? rec : app).focus()
  }
  toggle?.addEventListener('click', () => set(app.hidden === false))
  return {
    reset: () => {
      scope.querySelectorAll<HTMLInputElement>('input').forEach((i) => (i.value = ''))
      set(false)
    },
    body: (data: FormData) =>
      app.hidden ? { recovery_code: String(data.get('recovery_code') ?? '') } : { code: String(data.get('code') ?? '') },
  }
}

/**
 * Asks for a second-step code before a sensitive action, in the page's
 * dialog. Resolves true once the API accepted one, false when cancelled.
 */
let askOpen: Promise<boolean> | null = null
function askSecondStep(): Promise<boolean> {
  const dialog = root.querySelector<HTMLDialogElement>('[data-tf-dialog]')
  if (!dialog) return Promise.resolve(false)
  return (askOpen ??= new Promise<boolean>((resolve) => {
    const form = el<HTMLFormElement>('[data-tf-verify]', dialog)
    const step = codeStep(form)
    step.reset()
    say('', 'error', form)
    const finish = (ok: boolean) => {
      dialog.close()
      form.onsubmit = null
      askOpen = null
      resolve(ok)
    }
    el('[data-tf-cancel]', dialog).onclick = () => finish(false)
    dialog.oncancel = (ev) => {
      ev.preventDefault()
      finish(false)
    }
    form.onsubmit = (ev) => {
      ev.preventDefault()
      const data = new FormData(form)
      void busy(form, async () => {
        try {
          await call('POST', '/v1/account/2fa/verify', step.body(data))
          finish(true)
        } catch (e) {
          say(explain(e), 'error', form)
        }
      })
    }
    dialog.showModal()
  }))
}

/** A call that may want the second step again first (403 two_factor_required). */
async function guarded<T>(method: string, path: string, body?: unknown): Promise<T> {
  try {
    return await call<T>(method, path, body)
  } catch (e) {
    if (!(e instanceof ApiError && e.code === 'two_factor_required')) throw e
    if (!(await askSecondStep())) throw new ApiError(0, 'cancelled')
    return call<T>(method, path, body)
  }
}

/**
 * Shows the "Continue with GitHub" buttons the API offers. They are plain
 * links: the browser goes to the provider through the API and comes back to
 * `back` on this site, signed in.
 */
async function providers(back: string, skip: string[] = []) {
  const box = root.querySelector<HTMLElement>('[data-providers]')
  if (!box) return
  let offered: string[] = []
  try {
    offered = (await call<{ providers: string[] | null }>('GET', '/v1/auth/providers')).providers ?? []
  } catch {
    return // the form still works without them
  }
  let any = false
  box.querySelectorAll<HTMLAnchorElement>('[data-provider]').forEach((a) => {
    const id = a.dataset.provider!
    const on = offered.includes(id) && !skip.includes(id)
    a.hidden = !on
    if (on) a.href = `${API}/v1/auth/oauth/${id}?next=${encodeURIComponent(back)}`
    any ||= on
  })
  box.hidden = !any
}

/** Links to another account page keep the address to return to. */
function keepNext() {
  const raw = params.get('next')
  if (!raw) return
  root.querySelectorAll<HTMLAnchorElement>('[data-keep-next]').forEach((a) => {
    a.href = `${a.pathname}?next=${encodeURIComponent(next(page('account')))}`
  })
}

async function signInPage() {
  const target = next(page('account'))
  const error = params.get('error')
  const info = params.get('info')
  const user = await me()
  if (user && !error && !info) return location.replace(target)

  // Where the API sends the browser back after GitHub or Google.
  const errors: Record<string, string> = {
    oauth_denied: t.signIn.denied,
    oauth_state: t.signIn.expired,
    oauth_failed: t.signIn.providerFailed,
    email_unverified: t.signIn.unverified,
    provider_taken: t.signIn.providerTaken,
  }
  if (error) say(errors[error] ?? t.failed)
  if (info === 'link_sent') say(t.signIn.linkSent, 'ok')
  if (error || info) history.replaceState(null, '', location.pathname)
  if (user) return show('signed')

  keepNext()

  // The second step: after the password here, or after GitHub or Google
  // (the API sends the browser back with ?two_factor=1).
  const stepBox = el('[data-view="two-factor"]')
  const stepForm = el<HTMLFormElement>('[data-tf-signin]', stepBox)
  const step = codeStep(stepForm.parentElement!)
  const secondStep = () => {
    show('two-factor')
    step.reset()
  }
  onSubmit(stepForm, async (data) => {
    try {
      await call('POST', '/v1/auth/2fa', step.body(data))
      location.assign(target)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'expired') {
        show('form')
        return say(t.twoFactor.expired)
      }
      say(explain(e))
    }
  })
  if (params.get('two_factor') === '1') {
    const rest = new URLSearchParams(params)
    rest.delete('two_factor')
    history.replaceState(null, '', location.pathname + (rest.size ? `?${rest}` : ''))
    return secondStep()
  }

  await providers(target)
  show('form')
  const form = el<HTMLFormElement>('[data-view="form"] form')
  onSubmit(form, async (data) => {
    try {
      const r = await call<{ two_factor?: boolean }>('POST', '/v1/auth/login', {
        email: data.get('email'),
        password: data.get('password'),
      })
      if (r?.two_factor) return secondStep()
      location.assign(target)
    } catch (e) {
      say(explain(e, { invalid_credentials: t.signIn.wrong, invalid_request: t.signIn.wrong }))
    }
  })
}

async function registerPage() {
  if (await me()) return location.replace(page('account'))
  keepNext()
  await providers(next(page('account')))
  show('form')
  const form = el<HTMLFormElement>('form')
  onSubmit(form, async (data) => {
    try {
      await call('POST', '/v1/auth/register', { email: data.get('email'), password: data.get('password') })
      form.reset()
      say(t.register.done, 'ok')
    } catch (e) {
      say(explain(e, { invalid_request: t.register.invalid }))
    }
  })
}

async function forgotPage() {
  show('form')
  const form = el<HTMLFormElement>('form')
  onSubmit(form, async (data) => {
    try {
      await call('POST', '/v1/auth/forgot-password', { email: data.get('email') })
      say(t.forgot.sent, 'ok')
    } catch (e) {
      say(explain(e, { invalid_request: t.forgot.invalid }))
    }
  })
}

async function resetPage() {
  const token = takeToken()
  if (!token) return show('bad')
  show('form')
  const form = el<HTMLFormElement>('form')
  onSubmit(form, async (data) => {
    try {
      await call('POST', '/v1/auth/reset-password', { token, password: data.get('password') })
      show('done')
    } catch (e) {
      if (e instanceof ApiError && e.code === 'invalid_token') return show('bad')
      say(explain(e, { invalid_request: t.badPassword }))
    }
  })
}

async function verifyPage() {
  const token = takeToken()
  if (!token) return show('bad')
  try {
    const r = await call<{ changed_email?: boolean; email?: string } | undefined>('POST', '/v1/auth/verify-email', {
      token,
    })
    if (r?.changed_email && r.email) el('[data-done-text]').textContent = fill(t.verify.changed, { email: r.email })
    show('done')
  } catch (e) {
    if (e instanceof ApiError && e.code === 'invalid_token') return show('bad')
    if (e instanceof ApiError && e.code === 'email_taken') {
      el('[data-bad-text]').textContent = t.verify.taken
      return show('bad')
    }
    throw e
  }
}

/** Connecting GitHub or Google to an account waits for a press, never the page load. */
async function linkPage() {
  const token = takeToken()
  if (!token) return show('bad')
  show('form')
  const button = el<HTMLButtonElement>('[data-connect]')
  button.addEventListener('click', () =>
    busy(button.parentElement!, async () => {
      say('')
      try {
        const r = await call<{ csrf?: string; two_factor?: boolean }>('POST', '/v1/auth/link-provider', { token })
        // Connected; signing in still wants the second step.
        if (r.two_factor) return location.assign(`${page('sign-in')}?two_factor=1&next=${encodeURIComponent(page('account'))}`)
        csrf = r.csrf ?? ''
        show('done')
      } catch (e) {
        if (e instanceof ApiError && e.code === 'invalid_token') return show('bad')
        say(explain(e))
      }
    }),
  )
}

/** Deleting an account that has no password: the link from the e-mail. */
async function deleteLinkPage() {
  // Signed in first, with the token still in the address to come back to.
  if (!(await me())) return location.replace(signInFor())
  const token = takeToken()
  if (!token) return show('bad')
  show('form')
  const form = el<HTMLFormElement>('[data-delete]')
  onSubmit(form, async (data) => {
    try {
      await guarded('DELETE', '/v1/account', { confirm: data.get('confirm'), token })
      show('gone')
    } catch (e) {
      if (e instanceof ApiError && e.code === 'invalid_token') return show('bad')
      say(explain(e, { invalid_request: t.remove.mismatch }))
    }
  })
}

/** The column on the left of the account's pages: picture, address, sign out. */
async function fillSide(account: Account) {
  saveHint(account.id, account.avatar_url)
  const ident = el('[data-identicon]')
  const img = el<HTMLImageElement>('[data-avatar]')
  if (account.avatar_url) img.src = account.avatar_url
  else img.removeAttribute('src')
  img.hidden = !account.avatar_url
  ident.hidden = Boolean(account.avatar_url)
  if (!account.avatar_url) await drawIdenticon(ident, account.id)
  // The name, else the username; never the e-mail address as a title.
  const title = el('[data-title]')
  title.textContent = account.name || (account.username ? `@${account.username}` : t.profile.addName)
  title.classList.toggle('placeholder', !account.name && !account.username)
  el('[data-email]').textContent = account.email
  el('[data-since-short]').textContent = new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric' }).format(
    new Date(account.created_at),
  )
  el('[data-unverified]').hidden = account.email_verified
  const handle = account.username ? `@${account.username}` : ''
  el('[data-handle]').textContent = handle
  el('[data-handle]').hidden = !handle
  el('[data-handle-dot]').hidden = !handle
  const pub = el<HTMLAnchorElement>('[data-public-link]')
  pub.hidden = !(account.public_profile && account.username)
  if (account.username) pub.href = `${page('u')}?${account.username}`
  // A cover of one's own, or Davish's own wallpaper.
  const cover = el<HTMLImageElement>('[data-cover-img]')
  if (account.cover_url) cover.src = account.cover_url
  else cover.removeAttribute('src')
  cover.hidden = !account.cover_url
  el('[data-cover-pick]').hidden = !account.avatar_upload
  el('[data-cover-remove]').hidden = !account.cover_url
}

function wireLogout() {
  el('[data-logout]').addEventListener('click', async () => {
    try {
      await call('POST', '/v1/auth/logout')
    } catch {}
    clearHint()
    location.replace(page('sign-in'))
  })
}

/**
 * The account page shows one section at a time, named in the address
 * (#security). Moving between them changes only the right side: the page is
 * not loaded again. A section may load what it shows the first time it opens.
 */
function panels(onOpen: Record<string, () => void> = {}) {
  const names = ['overview', 'profile', 'devices', 'security', 'data', 'moderation']
  const opened = new Set<string>()
  const pick = () => {
    let want = location.hash.slice(1)
    // Deleting the account sits at the end of the security section.
    const toDelete = want === 'delete'
    if (toDelete) want = 'security'
    const name = names.includes(want) ? want : 'overview'
    if (!opened.has(name)) {
      opened.add(name)
      onOpen[name]?.()
    }
    root.querySelectorAll<HTMLElement>('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== name))
    if (toDelete) requestAnimationFrame(() => el('#delete').scrollIntoView({ block: 'start' }))
    root.querySelectorAll<HTMLAnchorElement>('[data-tab]').forEach((a) => {
      if (a.dataset.tab === name) a.setAttribute('aria-current', 'page')
      else a.removeAttribute('aria-current')
    })
  }
  window.addEventListener('hashchange', pick)
  pick()
}

async function accountPage() {
  // The devices' own address from before is now a section of this page.
  if (root.dataset.account === 'account/devices') history.replaceState(null, '', `${page('account')}#devices`)
  const user = await me()
  if (!user) return location.replace(signInFor())
  wireLogout()

  let offered: string[] = []
  try {
    offered = (await call<{ providers: string[] | null }>('GET', '/v1/auth/providers')).providers ?? []
  } catch {
    // Connect buttons are left out; the rest of the page still works.
  }

  let account: Account
  const render = async () => {
    account = await call<Account>('GET', '/v1/account')
    const connected = account.providers ?? []
    await fillSide(account)
    // The camera on the picture picks one; below the name, only "remove".
    el('[data-photo-actions]').hidden = !account.avatar_uploaded
    el('[data-photo-pick]').hidden = !account.avatar_upload
    el('[data-photo-remove]').hidden = !account.avatar_uploaded
    el('[data-verify-box]').hidden = account.email_verified

    const chip = el('[data-sync-chip]')
    chip.textContent = account.sync_enabled ? t.home.on : t.home.off
    chip.classList.toggle('ok', account.sync_enabled)
    el('[data-sync]').textContent = account.sync_enabled ? t.home.syncOn : t.home.syncOff
    el('[data-devices-count]').textContent = String(account.devices)
    el('[data-records-count]').textContent = String(account.records)

    drawTwoFactor(account)
    el('[data-tab="moderation"]').hidden = !account.moderator
    el('[data-password-state]').textContent = account.has_password ? t.home.passwordSet : t.home.passwordNone
    el('[data-password-open]').textContent = account.has_password ? t.home.change : t.home.set
    el('[data-current]').hidden = !account.has_password
    el<HTMLInputElement>('[data-current] input').required = account.has_password

    // A provider shows when it is connected, or when the API offers it.
    root.querySelectorAll<HTMLElement>('[data-provider-row]').forEach((row) => {
      const id = row.dataset.providerRow!
      const on = connected.includes(id)
      row.hidden = !on && !offered.includes(id)
      el('[data-provider-on]', row).hidden = !on
      const link = el<HTMLAnchorElement>('[data-provider]', row)
      link.hidden = on
      link.href = `${API}/v1/auth/oauth/${id}?next=${encodeURIComponent(page('account'))}`
    })

    // The overview's short list: how this account can sign in.
    const summary: [string, string, boolean][] = [
      [t.home.emailPassword, account.has_password ? t.home.passwordSet : t.home.passwordNone, account.has_password],
      ...connected.filter((id) => PROVIDERS[id]).map((id): [string, string, boolean] => [PROVIDERS[id]!, t.home.connected, true]),
    ]
    el('[data-methods-summary]').replaceChildren(
      ...summary.map(([name, state, on]) => {
        const li = document.createElement('li')
        const b = document.createElement('strong')
        b.textContent = name
        const c = document.createElement('span')
        c.className = on ? 'chip ok' : 'chip'
        c.textContent = state
        li.append(b, c)
        return li
      }),
    )

    el('[data-name-state]').textContent = account.name || t.profile.nameNone
    el('[data-email-state]').textContent = account.email
    const pending = el('[data-email-pending]')
    pending.textContent = account.pending_email ? fill(t.profile.pending, { email: account.pending_email }) : ''
    pending.hidden = !account.pending_email
    el('[data-email-password]').hidden = !account.has_password
    el<HTMLInputElement>('[data-email-password] input').required = account.has_password

    // The public profile's parts.
    const user = account.username ?? ''
    el('[data-username-state]').textContent = user ? `@${user}` : t.profile.usernameNone
    el('[data-username-hint]').textContent = fill(t.profile.usernameHint, { u: user || 'username' })
    el('[data-bio-state]').textContent = account.bio || t.profile.bioNone
    const links = Object.entries(account.links ?? {}).filter(([, v]) => v)
    el('[data-links-state]').textContent = links.length
      ? links.map(([k, v]) => (k === 'website' ? v.replace(/^https:\/\//, '') : `${PROVIDERS[k] ?? k}: ${v}`)).join(' · ')
      : t.profile.linksNone
    el('[data-public-state]').textContent = account.public_profile ? t.profile.publicOn : t.profile.publicOff
    el('[data-public-toggle]').textContent = account.public_profile ? t.profile.turnOff : t.profile.turnOn
    el('[data-reply-mail-state]').textContent = account.reply_mail ? t.profile.replyMailOn : t.profile.replyMailOff
    el('[data-reply-mail-toggle]').textContent = account.reply_mail ? t.twoFactor.turnOff : t.twoFactor.turnOn

    el('[data-delete-lead]').textContent = fill(t.remove.lead, { d: account.devices, r: account.records })
    el('[data-delete]').hidden = !account.has_password
    el('[data-delete-mail]').hidden = account.has_password
  }
  await render()
  show('home')
  // The overview does without its device list when this fails.
  void call<{ devices: Device[] }>('GET', '/v1/devices')
    .then((r) => drawRecent(r.devices))
    .catch(() => {})
  panels({
    devices: () => void devicesSection().catch((e: unknown) => say(explain(e))),
    moderation: () => void moderationSection().catch((e: unknown) => say(explain(e))),
  })

  // A picture of one's own: the file goes from this page straight to
  // Cloudinary, with fields the API signed for this account's one place;
  // the API then checks Cloudinary's signature on the answer before showing
  // it (davish-api docs/WEB.md, "Profile picture").
  // Pictures of one's own (the photo, and the cover): the file goes from
  // this page straight to Cloudinary, with fields the API signed for this
  // account's one place; the API then checks Cloudinary's signature on the
  // answer before showing it (davish-api docs/WEB.md).
  const pictures = (kind: 'avatar' | 'cover', input: HTMLInputElement, near: HTMLElement, pickers: string) => {
    root.querySelectorAll(pickers).forEach((b) => b.addEventListener('click', () => input.click()))
    input.addEventListener('change', () => {
      const picked = input.files?.[0]
      input.value = ''
      if (!picked) return
      say('', 'error', near)
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(picked.type)) return say(t.photo.badType, 'error', near)
      if (picked.size > 5 * 1024 * 1024) return say(t.photo.tooBig, 'error', near)
      void busy(el('.profile-head'), async () => {
        try {
          const sign = await call<{ url: string; fields: Record<string, string> }>('POST', `/v1/account/${kind}/upload`)
          const form = new FormData()
          for (const [k, v] of Object.entries(sign.fields)) form.append(k, v)
          form.append('file', picked)
          let answer: { version?: number; signature?: string }
          try {
            const res = await fetch(sign.url, { method: 'POST', body: form })
            answer = (await res.json()) as typeof answer
            if (!res.ok) throw new Error('upload')
          } catch {
            return say(t.photo.failed, 'error', near)
          }
          await call('PUT', `/v1/account/${kind}`, { version: answer.version, signature: answer.signature })
          await render()
        } catch (e) {
          say(explain(e, { invalid_request: t.photo.failed, not_found: t.photo.failed }), 'error', near)
        }
      })
    })
  }
  const remove = (kind: 'avatar' | 'cover', button: string, question: string, near: HTMLElement) =>
    el(button).addEventListener('click', () => {
      if (!confirm(question)) return
      void busy(el('.profile-head'), async () => {
        say('', 'error', near)
        try {
          await call('DELETE', `/v1/account/${kind}`)
          await render()
        } catch (e) {
          say(explain(e), 'error', near)
        }
      })
    })
  const photoBox = el('[data-photo-actions]')
  pictures('avatar', el<HTMLInputElement>('[data-photo-file]'), photoBox, '[data-photo-pick]')
  remove('avatar', '[data-photo-remove]', t.photo.confirmRemove, photoBox)
  pictures('cover', el<HTMLInputElement>('[data-cover-file]'), photoBox, '[data-cover-pick]')
  remove('cover', '[data-cover-remove]', t.cover.confirmRemove, photoBox)

  const resend = el<HTMLButtonElement>('[data-resend]')
  resend.addEventListener('click', () =>
    busy(resend.parentElement!, async () => {
      say('', 'error', resend)
      try {
        // 204: it was confirmed meanwhile.
        if ((await call('POST', '/v1/auth/verify-email/resend')) === undefined) await render()
        else say(t.home.resent, 'ok', resend)
      } catch (e) {
        say(explain(e), 'error', resend)
      }
    }),
  )

  // The name: a small form under its row.
  const nameForm = el<HTMLFormElement>('[data-name-form]')
  const nameOpen = el<HTMLButtonElement>('[data-name-open]')
  const closeName = () => {
    nameForm.hidden = true
    nameOpen.hidden = false
  }
  nameOpen.addEventListener('click', () => {
    say('', 'error', nameForm)
    el<HTMLInputElement>('[name=name]', nameForm).value = account.name ?? ''
    nameForm.hidden = false
    nameOpen.hidden = true
    el<HTMLInputElement>('[name=name]', nameForm).focus()
  })
  el('[data-name-close]').addEventListener('click', closeName)
  onSubmit(nameForm, async (data) => {
    try {
      await call('PUT', '/v1/account/profile', { name: String(data.get('name') ?? '').trim() })
      closeName()
      await render()
      say(t.profile.saved, 'ok', nameForm)
    } catch (e) {
      say(explain(e, { invalid_request: t.profile.badName }), 'error', nameForm)
    }
  })

  /**
   * A row's small form: Edit opens it under the row, filled; Save sends the
   * profile fields it makes; Cancel closes it.
   */
  const subForm = (
    name: string,
    fillIn: (f: HTMLFormElement) => void,
    body: (d: FormData) => Record<string, unknown>,
    codes: Record<string, string>,
  ) => {
    const f = el<HTMLFormElement>(`[data-${name}-form]`)
    const open = el<HTMLButtonElement>(`[data-${name}-open]`)
    const close = () => {
      f.hidden = true
      open.hidden = false
    }
    open.addEventListener('click', () => {
      say('', 'error', f)
      fillIn(f)
      f.hidden = false
      open.hidden = true
      f.querySelector<HTMLElement>('input, textarea')?.focus()
    })
    el(`[data-${name}-close]`).addEventListener('click', close)
    onSubmit(f, async (d) => {
      try {
        await call('PUT', '/v1/account/profile', body(d))
        close()
        await render()
        say(t.profile.saved, 'ok', f)
      } catch (e) {
        if (e instanceof ApiError && e.code === 'too_soon' && account.username_change_at)
          return say(fill(t.profile.usernameSoon, { d: when(account.username_change_at) }), 'error', f)
        say(explain(e, codes), 'error', f)
      }
    })
  }
  subForm(
    'username',
    (f) => (el<HTMLInputElement>('[name=username]', f).value = account.username ?? ''),
    (d) => ({ username: String(d.get('username') ?? '').trim().toLowerCase() }),
    { invalid_request: t.profile.usernameBad, username_taken: t.profile.usernameTaken },
  )
  subForm(
    'bio',
    (f) => (el<HTMLTextAreaElement>('[name=bio]', f).value = account.bio ?? ''),
    (d) => ({ bio: String(d.get('bio') ?? '').trim() }),
    { invalid_request: t.profile.bioBad },
  )
  subForm(
    'links',
    (f) =>
      f.querySelectorAll<HTMLInputElement>('input').forEach((i) => (i.value = account.links?.[i.name] ?? '')),
    (d) => {
      const links: Record<string, string> = {}
      for (const [k, v] of d.entries()) if (String(v).trim()) links[k] = String(v).trim().replace(/^@/, '')
      return { links }
    },
    { invalid_request: t.profile.linksBad },
  )
  const toggle = el<HTMLButtonElement>('[data-public-toggle]')
  toggle.addEventListener('click', () =>
    busy(toggle.closest('li')!, async () => {
      say('', 'error', toggle)
      if (!account.public_profile && !account.username) return say(t.profile.needUsername, 'error', toggle)
      try {
        await call('PUT', '/v1/account/profile', { public: !account.public_profile })
        await render()
      } catch (e) {
        say(explain(e, { username_required: t.profile.needUsername }), 'error', toggle)
      }
    }),
  )

  const replyToggle = el<HTMLButtonElement>('[data-reply-mail-toggle]')
  replyToggle.addEventListener('click', () =>
    busy(replyToggle.closest('li')!, async () => {
      say('', 'error', replyToggle)
      try {
        await call('PUT', '/v1/account/notifications', { reply_mail: !account.reply_mail })
        await render()
      } catch (e) {
        say(explain(e), 'error', replyToggle)
      }
    }),
  )

  // A new address: the change waits for the link sent there.
  const mailForm = el<HTMLFormElement>('[data-email-form]')
  const mailOpen = el<HTMLButtonElement>('[data-email-open]')
  const closeMail = () => {
    mailForm.reset()
    mailForm.hidden = true
    mailOpen.hidden = false
  }
  mailOpen.addEventListener('click', () => {
    say('', 'error', mailForm)
    mailForm.hidden = false
    mailOpen.hidden = true
    el<HTMLInputElement>('[name=email]', mailForm).focus()
  })
  el('[data-email-close]').addEventListener('click', closeMail)
  onSubmit(mailForm, async (data) => {
    const email = String(data.get('email') ?? '').trim()
    const body: Record<string, unknown> = { new_email: email }
    if (account.has_password) body.password = data.get('password')
    try {
      await guarded('POST', '/v1/account/email', body)
      closeMail()
      await render()
      say(fill(t.profile.sent, { email }), 'ok', mailForm)
    } catch (e) {
      say(
        explain(e, {
          invalid_request: t.profile.badEmail,
          invalid_credentials: t.profile.wrong,
          reauth_required: t.profile.reauth,
        }),
        'error',
        mailForm,
      )
    }
  })

  // The account's information as a file; servers and settings are not in it.
  const exportBtn = el<HTMLButtonElement>('[data-export]')
  exportBtn.addEventListener('click', () =>
    busy(exportBtn.closest('li')!, async () => {
      say('', 'error', exportBtn)
      try {
        const res = await fetch(`${API}/v1/account/export`, { credentials: 'include' })
        if (!res.ok) throw new Error(String(res.status))
        // The API's header names the file, when the browser lets the page read it.
        const name =
          /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ??
          `davish-account-${new Date().toISOString().slice(0, 10)}.json`
        const url = URL.createObjectURL(await res.blob())
        const link = document.createElement('a')
        link.href = url
        link.download = name
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      } catch {
        say(t.data.failed, 'error', exportBtn)
      }
    }),
  )

  // The password form opens under its row.
  const pw = el<HTMLFormElement>('[data-password]')
  const pwOpen = el<HTMLButtonElement>('[data-password-open]')
  const closePw = () => {
    pw.reset()
    pw.hidden = true
    pwOpen.hidden = false
  }
  pwOpen.addEventListener('click', () => {
    say('', 'error', pw)
    pw.hidden = false
    pwOpen.hidden = true
    el<HTMLInputElement>(account.has_password ? '[name=current]' : '[name=password]', pw).focus()
  })
  el('[data-password-close]').addEventListener('click', closePw)
  onSubmit(pw, async (data) => {
    const body: Record<string, unknown> = { new_password: data.get('password') }
    if (account.has_password) body.current_password = data.get('current')
    try {
      await call('POST', '/v1/account/password', body)
      closePw()
      await render()
      say(t.home.saved, 'ok', pw)
    } catch (e) {
      say(explain(e, { invalid_credentials: t.home.wrongCurrent, invalid_request: t.badPassword }), 'error', pw)
    }
  })


  wireTwoFactor(() => render())

  // Deleting opens behind its own button, then asks again.
  const delBody = el('[data-delete-body]')
  const delOpen = el<HTMLButtonElement>('[data-delete-open]')
  delOpen.addEventListener('click', () => {
    delBody.hidden = false
    delOpen.hidden = true
  })
  const del = el<HTMLFormElement>('[data-delete]')
  root.querySelectorAll('[data-delete-close]').forEach((b) =>
    b.addEventListener('click', () => {
      del.reset()
      delBody.querySelectorAll<HTMLElement>('[data-message]').forEach((m) => (m.hidden = true))
      delBody.hidden = true
      delOpen.hidden = false
    }),
  )
  onSubmit(del, async (data) => {
    try {
      await guarded('DELETE', '/v1/account', { password: data.get('password'), confirm: data.get('confirm') })
      clearHint()
      show('gone')
    } catch (e) {
      say(explain(e, { invalid_credentials: t.remove.wrong, invalid_request: t.remove.mismatch }), 'error', del)
    }
  })

  const request = el<HTMLButtonElement>('[data-delete-request]')
  request.addEventListener('click', () =>
    busy(request.parentElement!, async () => {
      say('', 'error', request)
      try {
        await guarded('POST', '/v1/account/delete-request')
        say(t.remove.linkSent, 'ok', request)
      } catch (e) {
        say(explain(e), 'error', request)
      }
    }),
  )
}

/** A reported comment on the website, as the moderation list gives it. */
interface ModComment {
  id: string
  thread: string
  body: string
  created_at: string
  hidden_at: string | null
  reports: number
  author: { username: string; name: string }
}

/** The page a comment thread sits on, at that comment. */
function threadLink(thread: string, id: string): string {
  const [section, ...rest] = thread.split('/')
  const tail = rest.join('/')
  const at = `#comment-${id}`
  if (section === 'blog') return `/blog/${tail}${at}`
  if (section === 'changelog') return `/changelog?release=${encodeURIComponent(tail)}${at}`
  return tail === 'index' ? `/docs/${at}` : `/${thread}/${at}`
}

/**
 * Moderation: the comments reported since their last review, hidden ones
 * first. Keeping or removing one asks for an authenticator code again when
 * the last one is more than a few minutes old.
 */
async function moderationSection() {
  const list = el('[data-mod-list]')
  const load = async () => {
    let comments: ModComment[]
    try {
      comments = (await call<{ comments: ModComment[] }>('GET', '/v1/mod/comments')).comments
    } catch (e) {
      if (e instanceof ApiError && e.code === 'two_factor_setup_required') {
        el('[data-mod-setup]').hidden = false
        return
      }
      throw e
    }
    el('[data-mod-card]').hidden = false
    list.replaceChildren(...comments.map(modRow))
    el('[data-mod-empty]').hidden = comments.length > 0
  }
  const act = async (c: ModComment, action: 'keep' | 'remove', li: HTMLElement) => {
    if (action === 'remove' && !confirm(t.mod.confirmRemove)) return
    await busy(li, async () => {
      say('', 'error', li)
      try {
        await guarded('POST', `/v1/mod/comments/${encodeURIComponent(c.id)}/${action}`)
        await load()
      } catch (e) {
        say(explain(e), 'error', li)
      }
    })
  }
  const modRow = (c: ModComment): HTMLLIElement => {
    const li = document.createElement('li')
    li.className = 'item-wrap mod-item' + (c.hidden_at ? ' mod-hidden' : '')
    const head = document.createElement('div')
    head.className = 'mod-head'
    const who = document.createElement('strong')
    who.textContent = c.author.username ? c.author.name || `@${c.author.username}` : t.mod.gone
    const meta = document.createElement('span')
    meta.className = 'muted'
    meta.textContent = [c.author.name && c.author.username ? `@${c.author.username}` : '', c.thread, when(c.created_at)]
      .filter(Boolean)
      .join(' · ')
    const count = document.createElement('span')
    count.className = 'chip'
    count.textContent = fill(t.mod.reports, { n: c.reports })
    head.append(who, meta, count)
    if (c.hidden_at) {
      const hidden = document.createElement('span')
      hidden.className = 'chip warn'
      hidden.textContent = t.mod.hidden
      head.append(hidden)
    }
    const text = document.createElement('p')
    text.className = 'mod-body'
    text.textContent = c.body
    const actions = document.createElement('div')
    actions.className = 'mod-actions'
    const open = document.createElement('a')
    open.href = threadLink(c.thread, c.id)
    open.target = '_blank'
    open.rel = 'noopener'
    open.textContent = t.mod.open
    const keep = document.createElement('button')
    keep.type = 'button'
    keep.className = 'btn outline small'
    keep.textContent = t.mod.keep
    keep.addEventListener('click', () => void act(c, 'keep', li))
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'btn danger small'
    remove.textContent = t.mod.remove
    remove.addEventListener('click', () => void act(c, 'remove', li))
    actions.append(open, keep, remove)
    const msg = document.createElement('p')
    msg.className = 'message'
    msg.dataset.message = ''
    msg.setAttribute('role', 'alert')
    msg.hidden = true
    li.append(head, text, actions, msg)
    return li
  }
  await load()
}

/** The systems by the names people know: Go's (runtime.GOOS), and Linux distributions. */
const OS_NAMES: Record<string, string> = {
  darwin: 'macOS',
  windows: 'Windows',
  linux: 'Linux',
  ios: 'iOS',
  android: 'Android',
  ubuntu: 'Ubuntu',
  debian: 'Debian',
  fedora: 'Fedora',
  arch: 'Arch Linux',
  opensuse: 'openSUSE',
  linuxmint: 'Linux Mint',
  kali: 'Kali Linux',
  centos: 'CentOS',
  rocky: 'Rocky Linux',
  almalinux: 'AlmaLinux',
  rhel: 'Red Hat',
  alpine: 'Alpine',
  raspberrypi: 'Raspberry Pi OS',
  macos: 'macOS',
}
const osName = (os: string) => OS_NAMES[os] ?? os
/** The system's logo (src/data/os-logos.ts), or a plain device's. */
function osLogo(os: string): Node {
  const key = os === 'darwin' || os === 'macos' || os === 'ios' ? 'apple' : os
  const found = [...document.querySelectorAll<HTMLTemplateElement>('[data-os-logo]')].find(
    (x) => x.dataset.osLogo === key,
  )
  return (found ?? el<HTMLTemplateElement>('[data-os-logo=other]')).content.cloneNode(true)
}

/** When the device last talked to the account server, in words. */
function seenText(d: Device): string {
  const rel = ago(d.last_seen_at)
  return rel ? fill(t.devices.seenAgo, { d: rel }) : fill(t.devices.seen, { d: when(d.last_seen_at) })
}

/** The overview's devices: the three seen last. */
function drawRecent(devices: Device[]) {
  const recent = devices
    .filter((d) => !d.revoked_at)
    .sort((a, b) => Date.parse(b.last_seen_at) - Date.parse(a.last_seen_at))
    .slice(0, 3)
  el('[data-recent]').replaceChildren(...recent.map((d) => deviceRow(d)))
  el('[data-recent-block]').hidden = recent.length === 0
}

/** The types of system a device connected to: a logo and a name each. */
function systemsList(d: Device): HTMLUListElement {
  const ul = document.createElement('ul')
  ul.className = 'systems'
  ul.setAttribute('aria-label', fill(t.devices.systemsOf, { name: d.name }))
  for (const s of d.systems ?? []) {
    const li = document.createElement('li')
    li.append(osLogo(s), osName(s))
    ul.append(li)
  }
  return ul
}

/** A device's row; without onRevoke, the short one of the overview. */
function deviceRow(d: Device, onRevoke?: (d: Device, b: HTMLButtonElement) => void): HTMLLIElement {
  const li = document.createElement('li')
  li.className = 'item-wrap'
  const row = document.createElement('div')
  row.className = 'item' + (d.revoked_at ? ' gone' : '')
  const icon = document.createElement('span')
  icon.className = 'item-icon os'
  icon.append(osLogo(d.os))
  const info = document.createElement('div')
  info.className = 'item-text'
  const name = document.createElement('strong')
  name.textContent = d.name
  const meta = document.createElement('span')
  meta.className = 'muted'
  meta.textContent = `${osName(d.os)} · Davish ${d.app_version}`
  const when2 = document.createElement('span')
  when2.className = 'muted'
  const reasons: Record<string, string> = {
    user: t.devices.byUser,
    self: t.devices.bySelf,
    token_reuse: t.devices.byReuse,
  }
  when2.textContent = d.revoked_at
    ? [fill(t.devices.revokedAt, { d: when(d.revoked_at) }), reasons[d.revoked_reason ?? '']].filter(Boolean).join(', ')
    : onRevoke
      ? [seenText(d), fill(t.devices.added, { d: when(d.created_at) })].join(' · ')
      : seenText(d)
  // The exact time, for a relative one.
  if (!d.revoked_at) when2.title = when(d.last_seen_at)
  info.append(name, meta, when2)
  if (onRevoke && !d.revoked_at && d.systems?.length) info.append(systemsList(d))
  row.append(icon, info)
  if (onRevoke && !d.revoked_at) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'btn outline small'
    b.textContent = t.devices.revoke
    // Which device, for a screen reader going down the list of buttons.
    b.setAttribute('aria-label', `${t.devices.revoke}: ${d.name}`)
    b.addEventListener('click', () => onRevoke(d, b))
    row.append(b)
  }
  li.append(row)
  return li
}

/** The devices section: loaded when it is first opened. */
async function devicesSection() {
  const load = async () => {
    const { devices } = await call<{ devices: Device[] }>('GET', '/v1/devices')
    const active = devices.filter((d) => !d.revoked_at)
    const gone = devices.filter((d) => d.revoked_at)
    el('[data-active]').replaceChildren(...active.map((d) => deviceRow(d, revoke)))
    el('[data-revoked]').replaceChildren(...gone.map((d) => deviceRow(d, revoke)))
    el('[data-none]').hidden = active.length > 0
    el('[data-revoked-block]').hidden = gone.length === 0
    el('[data-reuse]').hidden = !gone.some((d) => d.revoked_reason === 'token_reuse')
    drawRecent(devices)
  }
  const revoke = async (d: Device, b: HTMLButtonElement) => {
    if (!confirm(fill(t.devices.confirm, { name: d.name, os: osName(d.os) }))) return
    say('')
    b.disabled = true
    try {
      await call('DELETE', `/v1/devices/${encodeURIComponent(d.id)}`)
      await load()
    } catch (e) {
      b.disabled = false
      say(explain(e))
    }
  }
  await load()
}

async function devicePage() {
  if (!(await me())) return location.replace(signInFor())
  const form = el<HTMLFormElement>('form')
  const input = el<HTMLInputElement>('input[name=code]')
  const given = params.get('code')
  if (given) input.value = given.toUpperCase().slice(0, 12)
  show('form')

  let code = ''
  onSubmit(form, async () => {
    el('[data-too-many]').hidden = true
    say('')
    code = input.value.trim().toUpperCase()
    try {
      const p = await call<Pending>('GET', `/v1/auth/device/lookup?user_code=${encodeURIComponent(code)}`)
      el('[data-name]').textContent = p.device_name
      el('[data-os]').textContent = osName(p.os)
      el('[data-version]').textContent = p.app_version
      el('[data-code]').textContent = code
      el('[data-expires]').textContent = fill(t.device.expires, { m: Math.max(1, Math.round(p.expires_in / 60)) })
      show('confirm')
    } catch (e) {
      say(explain(e, { not_found: t.device.missing }))
    }
  })

  // Deny is as easy to press as Approve, and neither happens by itself.
  const decide = (approve: boolean) =>
    busy(el('[data-view=confirm]'), async () => {
      say('')
      try {
        await call('POST', approve ? '/v1/auth/device/approve' : '/v1/auth/device/deny', { user_code: code })
        el('[data-done]').textContent = approve ? t.device.approved : t.device.denied
        show('done')
      } catch (e) {
        if (e instanceof ApiError && e.code === 'too_many_devices') el('[data-too-many]').hidden = false
        say(explain(e, { not_found: t.device.missing, too_many_devices: t.device.tooMany }))
      }
    })
  el('[data-approve]').addEventListener('click', () => decide(true))
  el('[data-deny]').addEventListener('click', () => decide(false))
  el('[data-again]').addEventListener('click', () => {
    input.value = ''
    show('form')
    input.focus()
  })
}

const pages: Record<string, () => Promise<unknown>> = {
  'sign-in': signInPage,
  register: registerPage,
  'forgot-password': forgotPage,
  'reset-password': resetPage,
  'verify-email': verifyPage,
  'link-account': linkPage,
  'delete-account': deleteLinkPage,
  account: accountPage,
  'account/devices': accountPage,
  device: devicePage,
}

/**
 * Links from e-mails, the app and the API open the English pages. Someone
 * arriving from outside the site whose browser prefers one of its other
 * languages goes on to that language's page, with the same query (and so the
 * token, which is read there). A visitor who picked a language on this site
 * arrives from this site, and stays.
 */
function toPreferredLanguage(): boolean {
  if (base !== '/' || document.referrer.startsWith(location.origin)) return false
  const others = [...document.querySelectorAll<HTMLAnchorElement>('a[hreflang]')]
    .map((a) => a.getAttribute('hreflang')!.split('-')[0]!.toLowerCase())
    .filter((l) => l !== 'en')
  for (const pref of navigator.languages) {
    const l = pref.split('-')[0]!.toLowerCase()
    if (l === 'en') return false
    if (others.includes(l)) {
      location.replace(`/${l}${location.pathname}${location.search}`)
      return true
    }
  }
  return false
}

function start() {
  // Never inside another site's frame: a page there could lay its own buttons
  // over Approve. (GitHub Pages cannot send frame-ancestors.)
  if (window.top !== window.self) {
    document.documentElement.replaceChildren()
    return
  }
  if (toPreferredLanguage()) return

  // The theme button in the top bar (the landing page wires it inline).
  document.querySelector('[data-theme-toggle]')?.addEventListener('click', () => {
    const w = window as unknown as { __setTheme?: (t: string) => void }
    w.__setTheme?.(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
  })

  revealPasswords()
  pages[root.dataset.account!]!().catch((e: unknown) => {
    show('')
    say(explain(e))
  })
}

/**
 * A show/hide button inside every password field, so nobody has to type a
 * password blind. It only switches the field's type; nothing is stored.
 */
function revealPasswords() {
  const icons = root.querySelector<HTMLTemplateElement>('template[data-reveal-icons]')
  if (!icons) return
  root.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((input) => {
    const field = document.createElement('span')
    field.className = 'pw-field'
    input.before(field)
    field.append(input)
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'pw-reveal'
    button.setAttribute('aria-label', t.showPassword)
    button.setAttribute('aria-pressed', 'false')
    button.append(icons.content.cloneNode(true))
    button.addEventListener('click', () => {
      const shown = input.type === 'password'
      input.type = shown ? 'text' : 'password'
      button.setAttribute('aria-pressed', String(shown))
      input.focus()
    })
    // A form that is sent or closed hides the password again.
    input.form?.addEventListener('submit', () => {
      input.type = 'password'
      button.setAttribute('aria-pressed', 'false')
    })
    field.append(button)
  })
}

start()

/** The security section's two-step verification card, from the account. */
function drawTwoFactor(a: Account) {
  const card = root.querySelector<HTMLElement>('[data-tf-card]')
  if (!card) return
  const on = a.two_factor === true
  const state = el('[data-tf-state]', card)
  state.textContent = on
    ? `${state.dataset.on} ${fill(state.dataset.left ?? '', { n: a.recovery_codes_left ?? 0 })}`
    : (state.dataset.off ?? '')
  el('[data-tf-on]', card).hidden = !on
  el('[data-tf-start]', card).hidden = on
  el('[data-tf-new]', card).hidden = !on
  el('[data-tf-off]', card).hidden = !on
}

function wireTwoFactor(refresh: () => Promise<void>) {
  const card = root.querySelector<HTMLElement>('[data-tf-card]')
  if (!card) return
  const actions = el('[data-tf-actions]', card)
  const setup = el<HTMLFormElement>('[data-tf-setup]', card)
  const codesBox = el('[data-tf-codes]', card)
  const kept = el<HTMLInputElement>('[data-tf-kept]', card)
  const done = el<HTMLButtonElement>('[data-tf-done]', card)
  let codes: string[] = []

  const showCodes = (list: string[]) => {
    codes = list
    el('[data-tf-code-list]', card).replaceChildren(
      ...list.map((c) => {
        const li = document.createElement('li')
        li.textContent = c
        return li
      }),
    )
    kept.checked = false
    done.disabled = true
    setup.hidden = true
    actions.hidden = true
    codesBox.hidden = false
  }
  kept.addEventListener('change', () => (done.disabled = !kept.checked))
  done.addEventListener('click', async () => {
    codes = []
    el('[data-tf-code-list]', card).replaceChildren()
    codesBox.hidden = true
    actions.hidden = false
    await refresh()
  })
  const copy = el<HTMLButtonElement>('[data-tf-copy]', card)
  const copyLabel = copy.textContent ?? ''
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'))
      copy.textContent = copy.dataset.done ?? copyLabel
      setTimeout(() => (copy.textContent = copyLabel), 2000)
    } catch {}
  })
  el('[data-tf-download]', card).addEventListener('click', () => {
    const text = `Davish recovery codes (${location.host}, ${new Date().toISOString().slice(0, 10)})\n\n${codes.join('\n')}\n`
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'davish-recovery-codes.txt'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  })

  const start = el<HTMLButtonElement>('[data-tf-start]', card)
  start.addEventListener('click', () =>
    busy(actions, async () => {
      say('', 'error', card)
      try {
        const r = await call<{ secret: string; uri: string; qr: string }>('POST', '/v1/account/2fa/setup')
        el<HTMLImageElement>('[data-tf-qr]', card).src = r.qr
        el('[data-tf-key]', card).textContent = r.secret
        el<HTMLAnchorElement>('[data-tf-uri]', card).href = r.uri
        setup.reset()
        setup.hidden = false
        actions.hidden = true
        el<HTMLInputElement>('[name=code]', setup).focus()
      } catch (e) {
        say(explain(e), 'error', card)
      }
    }),
  )
  el('[data-tf-setup-cancel]', card).addEventListener('click', () => {
    setup.hidden = true
    actions.hidden = false
  })
  onSubmit(setup, async (data) => {
    try {
      const r = await call<{ recovery_codes: string[] }>('POST', '/v1/account/2fa/enable', { code: data.get('code') })
      showCodes(r.recovery_codes)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'expired') {
        setup.hidden = true
        actions.hidden = false
        return say(t.twoFactor.setupExpired, 'error', card)
      }
      say(explain(e), 'error', card)
    }
  })

  const fresh = el<HTMLButtonElement>('[data-tf-new]', card)
  fresh.addEventListener('click', () =>
    busy(actions, async () => {
      say('', 'error', card)
      try {
        showCodes((await guarded<{ recovery_codes: string[] }>('POST', '/v1/account/2fa/recovery-codes')).recovery_codes)
      } catch (e) {
        say(explain(e), 'error', card)
      }
    }),
  )
  const off = el<HTMLButtonElement>('[data-tf-off]', card)
  off.addEventListener('click', () => {
    if (!confirm(off.dataset.confirm)) return
    void busy(actions, async () => {
      say('', 'error', card)
      try {
        await guarded('POST', '/v1/account/2fa/disable')
        await refresh()
      } catch (e) {
        say(explain(e), 'error', card)
      }
    })
  })
}
