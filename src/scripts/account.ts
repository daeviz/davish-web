// The account pages' only script: it talks to davish-api from the browser.
//
// The session lives in an httpOnly cookie the API sets, so this script never
// sees it. What it does see is the CSRF token from /v1/me, which it keeps in
// memory only and sends back as X-CSRF on every request that changes
// something. Text from the API (e-mail, device names) is always put on the
// page with textContent, never as HTML.

type Strings = Record<string, string> & {
  login: Record<string, string>
  register: Record<string, string>
  home: Record<string, string>
  device: Record<string, string>
}

interface User {
  id: string
  email: string
  email_verified: boolean
}

interface Device {
  id: string
  name: string
  os: string
  app_version: string
  created_at: string
  last_seen_at: string
  revoked_at: string | null
  current: boolean
}

interface Pending {
  device_name: string
  os: string
  app_version: string
  expires_in: number
}

const API: string =
  import.meta.env.PUBLIC_API_URL ?? (import.meta.env.DEV ? 'http://localhost:8080' : 'https://api.davish.app')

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
    return r.user
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null
    throw e
  }
}

// Never inside another site's frame: a page there could lay its own buttons
// over Approve. (GitHub Pages cannot send frame-ancestors.)
if (window.top !== window.self) {
  document.documentElement.replaceChildren()
  throw new Error('framed')
}

// The theme button in the top bar (the landing page wires it inline).
document.querySelector('[data-theme-toggle]')?.addEventListener('click', () => {
  const w = window as unknown as { __setTheme?: (t: string) => void }
  w.__setTheme?.(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
})

const root = document.querySelector<HTMLElement>('[data-account]')!
const t = JSON.parse(root.dataset.strings!) as Strings
const base = root.dataset.base! // "/" or "/vi/"
const lang = document.documentElement.lang

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''))
const el = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!
const when = (iso: string) =>
  new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

/** A message under a form; error ones are announced to screen readers. */
function say(text: string, kind: 'error' | 'ok' = 'error') {
  const box = el('[data-message]')
  box.textContent = text
  box.dataset.kind = kind
  box.hidden = !text
}

function explain(e: unknown, codes: Record<string, string> = {}): string {
  if (!(e instanceof ApiError)) return t.failed
  if (e.code === 'rate_limited') return fill(t.limited, { s: e.retryAfter || 60 })
  return codes[e.code] ?? (e.code === 'offline' ? t.offline : t.failed)
}

/** Where to go after signing in: a path on this site only. */
function next(fallback: string): string {
  const raw = new URLSearchParams(location.search).get('next')
  if (!raw) return fallback
  try {
    const u = new URL(raw, location.origin)
    if (u.origin === location.origin) return u.pathname + u.search
  } catch {}
  return fallback
}

const page = (name: string) => `${base}${name}/`
const loginFor = () => `${page('login')}?next=${encodeURIComponent(location.pathname + location.search)}`

/** Disables a form's controls while a request runs. */
async function busy<T>(form: HTMLFormElement, work: () => Promise<T>): Promise<T> {
  const controls = [...form.elements] as HTMLButtonElement[]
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

async function loginPage() {
  if (await me()) return location.replace(next(page('account')))
  show('form')
  const form = el<HTMLFormElement>('form')
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault()
    say('')
    const data = new FormData(form)
    try {
      await busy(form, () =>
        call('POST', '/v1/auth/login', { email: data.get('email'), password: data.get('password') }),
      )
      location.assign(next(page('account')))
    } catch (e) {
      say(explain(e, { invalid_credentials: t.login.wrong, invalid_request: t.login.wrong }))
    }
  })
}

async function registerPage() {
  if (await me()) return location.replace(page('account'))
  show('form')
  const form = el<HTMLFormElement>('form')
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault()
    say('')
    const data = new FormData(form)
    try {
      await busy(form, () =>
        call('POST', '/v1/auth/register', { email: data.get('email'), password: data.get('password') }),
      )
      form.reset()
      say(t.register.done, 'ok')
    } catch (e) {
      say(explain(e, { invalid_request: t.register.invalid }))
    }
  })
}

function deviceRow(d: Device, onRevoke: (d: Device) => void): HTMLLIElement {
  const li = document.createElement('li')
  li.className = 'device' + (d.revoked_at ? ' gone' : '')
  const info = document.createElement('div')
  const name = document.createElement('strong')
  name.textContent = d.name
  const tag = document.createElement('span')
  tag.className = 'tag'
  tag.textContent = d.current ? t.home.current : ''
  tag.hidden = !d.current
  const meta = document.createElement('p')
  meta.className = 'muted'
  meta.textContent = [
    `${d.os} · Davish ${d.app_version}`,
    fill(t.home.added, { d: when(d.created_at) }),
    d.revoked_at ? fill(t.home.revoked, { d: when(d.revoked_at) }) : fill(t.home.seen, { d: when(d.last_seen_at) }),
  ].join(' · ')
  info.append(name, ' ', tag, meta)
  li.append(info)
  if (!d.revoked_at) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'btn outline small'
    b.textContent = t.home.revoke
    b.addEventListener('click', () => onRevoke(d))
    li.append(b)
  }
  return li
}

async function accountPage() {
  const user = await me()
  if (!user) return location.replace(loginFor())
  el('[data-email]').textContent = user.email
  el('[data-unverified]').hidden = user.email_verified
  show('home')

  const list = el<HTMLUListElement>('[data-devices]')
  const load = async () => {
    try {
      const { devices } = await call<{ devices: Device[] }>('GET', '/v1/devices')
      list.replaceChildren(...devices.map((d) => deviceRow(d, revoke)))
      el('[data-none]').hidden = devices.length > 0
    } catch (e) {
      say(explain(e))
    }
  }
  const revoke = async (d: Device) => {
    if (!confirm(fill(t.home.confirm, { name: d.name, os: d.os }))) return
    say('')
    try {
      await call('DELETE', `/v1/devices/${encodeURIComponent(d.id)}`)
      await load()
    } catch (e) {
      say(explain(e))
    }
  }
  await load()

  el('[data-logout]').addEventListener('click', async () => {
    try {
      await call('POST', '/v1/auth/logout')
    } catch {}
    location.replace(page('login'))
  })
}

async function devicePage() {
  if (!(await me())) return location.replace(loginFor())
  const form = el<HTMLFormElement>('form')
  const input = el<HTMLInputElement>('input[name=code]')
  const given = new URLSearchParams(location.search).get('code')
  if (given) input.value = given.toUpperCase().slice(0, 12)
  show('form')

  let code = ''
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault()
    say('')
    code = input.value.trim().toUpperCase()
    try {
      const p = await busy(form, () =>
        call<Pending>('GET', `/v1/auth/device/lookup?user_code=${encodeURIComponent(code)}`),
      )
      el('[data-name]').textContent = p.device_name
      el('[data-os]').textContent = p.os
      el('[data-version]').textContent = p.app_version
      el('[data-code]').textContent = code
      el('[data-expires]').textContent = fill(t.device.expires, { m: Math.max(1, Math.round(p.expires_in / 60)) })
      show('confirm')
    } catch (e) {
      say(explain(e, { not_found: t.device.missing }))
    }
  })

  const decide = async (approve: boolean) => {
    say('')
    const buttons = root.querySelectorAll<HTMLButtonElement>('[data-view=confirm] button')
    buttons.forEach((b) => (b.disabled = true))
    try {
      await call('POST', approve ? '/v1/auth/device/approve' : '/v1/auth/device/deny', { user_code: code })
      el('[data-done]').textContent = approve ? t.device.approved : t.device.denied
      show('done')
    } catch (e) {
      say(explain(e, { not_found: t.device.missing, too_many_devices: t.device.tooMany }))
    } finally {
      buttons.forEach((b) => (b.disabled = false))
    }
  }
  el('[data-approve]').addEventListener('click', () => decide(true))
  el('[data-deny]').addEventListener('click', () => decide(false))
  el('[data-again]').addEventListener('click', () => {
    input.value = ''
    show('form')
    input.focus()
  })
}

const pages: Record<string, () => Promise<unknown>> = {
  login: loginPage,
  register: registerPage,
  account: accountPage,
  device: devicePage,
}

pages[root.dataset.account!]!().catch((e: unknown) => {
  show('')
  say(explain(e))
})
