// A public profile (src/components/PublicProfile.astro). It asks the API for
// the profile named in the address and draws it. Everything from the API goes
// on the page as text or as an attribute it checks, never as HTML.
import type { Dict } from '../i18n/en'
import { drawIdenticon, drawIdenticonHex } from './identicon'
import { API, readHint } from './signed-in'

interface Link {
  kind: string
  handle: string
  url: string
}

interface Profile {
  username: string
  name: string
  bio: string
  avatar_url: string
  cover_url: string
  member_since: string // YYYY-MM
  links: Link[]
  identicon: string // SHA-256 of the account's id, hex
  github_id?: number // the GitHub account the profile links to, when it is the account's own
}

/** A blog post that names its author's GitHub account, put on the page at build. */
interface Written {
  github: number
  title: string
  description: string
  href: string
  lang: string // hreflang when the post is not in the page's language, else ""
  date: string
  thumb: string // a path on the site, or "" for none
}

const root = document.querySelector<HTMLElement>('[data-public]')!
const t = JSON.parse(root.dataset.strings!) as Dict['pub']
const base = root.dataset.base!
const el = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!
const fill = (text: string, v: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '')
const show = (state: string) =>
  root.querySelectorAll<HTMLElement>('[data-state]').forEach((e) => (e.hidden = e.dataset.state !== state))

/** Only https pictures, as the page's CSP allows anyway. */
const https = (u: string) => (/^https:\/\//.test(u) ? u : '')

/** A link from the API is drawn only if it is https and on the site its kind says. */
const HOSTS: Record<string, RegExp> = {
  github: /^https:\/\/github\.com\//,
  x: /^https:\/\/x\.com\//,
  linkedin: /^https:\/\/www\.linkedin\.com\/in\//,
  youtube: /^https:\/\/www\.youtube\.com\/@/,
  facebook: /^https:\/\/www\.facebook\.com\//,
  website: /^https:\/\//,
}

function linkItem(l: Link): HTMLLIElement | null {
  if (!HOSTS[l.kind]?.test(l.url)) return null
  const li = document.createElement('li')
  const a = document.createElement('a')
  a.href = l.url
  a.target = '_blank'
  a.rel = 'nofollow ugc noopener noreferrer'
  const icon = root.querySelector<HTMLElement>(`template[data-icons]`)
  const glyph = (icon as HTMLTemplateElement | null)?.content.querySelector(`[data-icon="${l.kind}"]`)
  if (glyph) a.append(glyph.cloneNode(true))
  const text = document.createElement('span')
  text.textContent = l.kind === 'website' ? l.handle : `@${l.handle}`
  a.append(text)
  li.append(a)
  return li
}

/** The blog posts written from the profile's own GitHub account. */
function drawPosts(githubID: number | undefined) {
  if (!githubID) return
  const all = JSON.parse(el('[data-written]').textContent || '[]') as Written[]
  // A post's date is a day, kept as UTC midnight: read in UTC, as the blog does.
  const day = new Intl.DateTimeFormat(root.dataset.lang, { dateStyle: 'long', timeZone: 'UTC' })
  const items = all
    .filter((w) => w.github === githubID && w.href.startsWith('/'))
    .map((w) => {
      const li = document.createElement('li')
      const a = document.createElement('a')
      a.href = w.href
      if (w.lang) a.hreflang = w.lang
      // The site's own picture of the cover, or Davish's wallpaper.
      let thumb: HTMLElement
      if (w.thumb.startsWith('/')) {
        const img = document.createElement('img')
        img.src = w.thumb
        img.alt = ''
        img.width = 160
        img.height = 84
        img.loading = 'lazy'
        thumb = img
      } else {
        thumb = document.createElement('span')
        thumb.classList.add('plain')
      }
      thumb.classList.add('thumb')
      thumb.setAttribute('aria-hidden', 'true')
      const text = document.createElement('span')
      const title = document.createElement('span')
      title.className = 'title'
      title.textContent = w.title
      const desc = document.createElement('p')
      desc.className = 'desc'
      desc.textContent = w.description
      const time = document.createElement('time')
      time.dateTime = w.date
      time.textContent = day.format(new Date(w.date))
      text.append(title, desc, time)
      // A post in another language than the page's: its own language and
      // direction, so a Vietnamese title in an Arabic page reads and cuts
      // ("…") left to right.
      if (w.lang) {
        text.lang = w.lang
        text.dir = 'auto'
      }
      a.append(thumb, text)
      li.append(a)
      return li
    })
  el('[data-post-list]').replaceChildren(...items)
  el('[data-post-count]').textContent = String(items.length)
  el('[data-posts]').hidden = items.length === 0
}

async function start() {
  const name = decodeURIComponent(location.search.slice(1)).toLowerCase()
  if (name.length > 20 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
    el('[data-missing]').textContent = fill(t.missing, { u: name.slice(0, 30) })
    return show('missing')
  }
  // The address people share: davish.app/u/name.
  history.replaceState(null, '', `${base}u/${name}`)

  let p: Profile
  try {
    // Always asked again: a profile just made private must not show from the cache.
    const res = await fetch(`${API}/v1/users/${encodeURIComponent(name)}`, { cache: 'no-cache' })
    if (!res.ok) throw new Error(String(res.status))
    p = (await res.json()) as Profile
  } catch {
    el('[data-missing]').textContent = fill(t.missing, { u: name })
    return show('missing')
  }

  document.title = `${p.name || '@' + p.username} · Davish`
  el('[data-name]').textContent = p.name || `@${p.username}`
  el('[data-handle]').textContent = `@${p.username}`
  // No name: the title is the username already, so it is not said twice.
  el('[data-handle]').hidden = !p.name
  root.querySelector<HTMLElement>('.sub .dot')!.hidden = !p.name
  const [y, m] = p.member_since.split('-').map(Number)
  el('[data-since]').textContent = fill(t.since, {
    d: y && m ? new Intl.DateTimeFormat(root.dataset.lang, { month: 'long', year: 'numeric' }).format(new Date(y, m - 1)) : '',
  })

  const avatar = el<HTMLImageElement>('[data-avatar]')
  if (https(p.avatar_url)) {
    avatar.src = p.avatar_url
    avatar.hidden = false
    el('[data-identicon]').hidden = true
  } else {
    // The same picture as on the account page and in the menu; an older API
    // without the hash: one drawn from the username.
    if (!drawIdenticonHex(el('[data-identicon]'), p.identicon ?? '')) await drawIdenticon(el('[data-identicon]'), p.username)
  }
  const cover = el<HTMLImageElement>('[data-cover]')
  if (https(p.cover_url)) {
    cover.src = p.cover_url
    cover.hidden = false
  }

  el('[data-bio]').textContent = p.bio
  el('[data-bio]').hidden = !p.bio
  const items = (p.links ?? []).map(linkItem).filter((x): x is HTMLLIElement => x !== null)
  el('[data-links]').replaceChildren(...items)
  el('[data-links]').hidden = items.length === 0
  drawPosts(p.github_id)
  el<HTMLAnchorElement>('[data-report]').href =
    `mailto:daevizsh@gmail.com?subject=${encodeURIComponent(`Report @${p.username}`)}`
  show('found')

  // One's own profile: a way back to edit it (asked only of someone signed in).
  if (!readHint()) return
  try {
    const me = await fetch(`${API}/v1/account`, { credentials: 'include' })
    if (me.ok && ((await me.json()) as { username?: string }).username === p.username) el('[data-own]').hidden = false
  } catch {}
}

void start()
