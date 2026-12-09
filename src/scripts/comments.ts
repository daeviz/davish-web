// Comments under a page: read with or without a session, written with one
// (davish-api docs/WEB.md, "Comments"). Everything a comment holds comes
// from other people, so it is put on the page with textContent only, never
// as HTML, and links only ever point at this site's own profile pages.
import { drawIdenticonHex } from './identicon'
import { API } from './signed-in'

interface Author {
  username: string
  name: string
  avatar_url: string
  identicon: string
  public: boolean
}
interface Comment {
  id: string
  parent_id: string | null
  body: string
  created_at: string
  edited: boolean
  deleted: boolean
  author: Author | null
  mine: boolean
}
type Strings = Record<string, string>

const root = document.querySelector<HTMLElement>('[data-comments-root]')
if (root) start(root)

function start(root: HTMLElement) {
  const s = JSON.parse(root.dataset.strings ?? '{}') as Strings
  const lang = root.dataset.lang ?? 'en'
  const when = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' })
  const base = new URL(root.dataset.signIn ?? '/sign-in/', location.origin).pathname.replace(/sign-in\/$/, '')

  // The session, asked once for the whole page: the CSRF token, or null.
  let session: Promise<string | null> | null = null
  const csrf = () =>
    (session ??= fetch(`${API}/v1/me`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { csrf?: string } | null) => b?.csrf ?? null)
      .catch(() => null))

  const signInHref = () => `${root.dataset.signIn}?next=${encodeURIComponent(location.pathname + location.search)}`

  function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (text !== undefined) e.textContent = text
    return e
  }

  /** What went wrong, as the person can act on it; a link where one helps. */
  async function problem(res: Response | null): Promise<{ text: string; link?: [string, string] }> {
    if (!res) return { text: s.failed! }
    if (res.status === 401) return { text: s.signIn!, link: [s.signIn!, signInHref()] }
    if (res.status === 429) return { text: s.tooFast! }
    let code = ''
    try {
      code = ((await res.json()) as { error?: { code?: string } }).error?.code ?? ''
    } catch {}
    if (code === 'email_not_verified') return { text: s.needVerify!, link: [s.account!, root.dataset.account!] }
    if (code === 'username_required') return { text: s.needUsername!, link: [s.account!, root.dataset.account!] }
    return { text: s.failed! }
  }

  function say(box: HTMLElement, p: { text: string; link?: [string, string] } | null, ok = false) {
    box.replaceChildren()
    box.hidden = !p
    box.classList.toggle('ok', ok)
    if (!p) return
    box.append(p.text)
    if (p.link) {
      const a = el('a', undefined, p.link[0])
      a.href = p.link[1]
      box.append(' ', a)
    }
  }

  async function send(method: string, path: string, body?: unknown): Promise<Response | null> {
    const token = await csrf()
    if (!token) return new Response(null, { status: 401 })
    try {
      return await fetch(`${API}${path}`, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF': token },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      return null
    }
  }

  /** A text box with its buttons; done gets the text and says whether it worked. */
  function form(opts: { placeholder: string; submit: string; value?: string; cancel?: () => void; done: (text: string) => Promise<boolean> }) {
    const f = el('form', 'comments-form')
    const area = el('textarea')
    area.placeholder = opts.placeholder
    area.maxLength = 2000
    area.rows = 3
    area.required = true
    area.value = opts.value ?? ''
    area.setAttribute('aria-label', opts.placeholder)
    const row = el('div', 'comments-form-row')
    const note = el('p', 'comments-note', s.shows)
    const buttons = el('div', 'comments-form-buttons')
    if (opts.cancel) {
      const c = el('button', 'comments-btn', s.cancel)
      c.type = 'button'
      c.addEventListener('click', opts.cancel)
      buttons.append(c)
    }
    const go = el('button', 'comments-btn primary', opts.submit)
    go.type = 'submit'
    buttons.append(go)
    row.append(note, buttons)
    const msg = el('p', 'comments-msg')
    msg.hidden = true
    msg.setAttribute('role', 'alert')
    f.append(area, row, msg)
    f.addEventListener('submit', async (e) => {
      e.preventDefault()
      const text = area.value.trim()
      if (!text) return
      go.disabled = true
      const ok = await opts.done(text).catch(() => false)
      go.disabled = false
      if (ok) area.value = ''
    })
    return { f, area, msg }
  }

  /** One thread: its section on the page, loaded and drawn. */
  function thread(section: HTMLElement, name: string) {
    const state = section.querySelector<HTMLElement>('[data-state]') ?? section.appendChild(el('p', 'comments-state'))
    const list = el('ol', 'comments-list')
    const tail = el('div')
    section.append(list, tail)
    let items: Comment[] = []
    let signedIn = false

    async function load() {
      state.hidden = false
      state.textContent = s.loading!
      try {
        const res = await fetch(`${API}/v1/comments?thread=${encodeURIComponent(name)}`, { credentials: 'include' })
        if (!res.ok) throw new Error(String(res.status))
        items = ((await res.json()) as { comments: Comment[] }).comments
      } catch {
        state.replaceChildren(s.loadFailed!, ' ')
        const again = el('button', 'link', s.retry)
        again.type = 'button'
        again.addEventListener('click', load)
        state.append(again)
        return
      }
      signedIn = (await csrf()) !== null
      draw()
    }

    function draw() {
      state.hidden = items.length > 0
      state.textContent = s.empty!
      const replies = new Map<string, Comment[]>()
      for (const c of items) if (c.parent_id) replies.set(c.parent_id, [...(replies.get(c.parent_id) ?? []), c])
      list.replaceChildren(
        ...items.filter((c) => !c.parent_id).map((c) => one(c, replies.get(c.id) ?? [])),
      )
      tail.replaceChildren(compose())
    }

    function compose(): HTMLElement {
      if (!signedIn) {
        const p = el('p', 'comments-signin')
        const a = el('a', undefined, s.signIn)
        a.href = signInHref()
        p.append(a)
        return p
      }
      const { f, msg } = form({
        placeholder: s.placeholder!,
        submit: s.post!,
        done: async (text) => {
          const res = await send('POST', '/v1/comments', { thread: name, body: text })
          if (res?.status === 201) {
            items.push((await res.json()) as Comment)
            draw()
            return true
          }
          say(msg, await problem(res))
          return false
        },
      })
      return f
    }

    function avatar(a: Author | null) {
      const box = el('span', 'comment-avatar')
      box.setAttribute('aria-hidden', 'true')
      if (a?.avatar_url.startsWith('https://')) {
        const img = el('img')
        img.alt = ''
        img.loading = 'lazy'
        img.referrerPolicy = 'no-referrer'
        img.src = a.avatar_url
        box.append(img)
      } else if (a) {
        drawIdenticonHex(box, a.identicon)
      }
      return box
    }

    function one(c: Comment, kids: Comment[]): HTMLLIElement {
      const li = el('li', 'comment')
      li.id = `comment-${c.id}`
      if (c.deleted || !c.author) {
        li.classList.add('gone')
        li.append(avatar(null), el('p', 'comment-body', s.deleted))
      } else {
        const a = c.author
        const head = el('div', 'comment-head')
        const name = a.name || `@${a.username}`
        if (a.public) {
          const link = el('a', 'who', name)
          link.href = `${base}u/?${encodeURIComponent(a.username)}`
          head.append(link)
        } else {
          head.append(el('span', 'who', name))
        }
        if (a.name) head.append(el('span', 'handle', `@${a.username}`))
        const time = el('time', undefined, when.format(new Date(c.created_at)))
        time.dateTime = c.created_at
        head.append(time)
        if (c.edited) head.append(el('span', 'edited', `(${s.edited})`))
        const body = el('p', 'comment-body', c.body)
        li.append(avatar(a), head, body, actions(c, li, body, !c.parent_id))
      }
      if (kids.length) {
        const ol = el('ol', 'comments-replies')
        ol.append(...kids.map((k) => one(k, [])))
        li.append(ol)
      }
      return li
    }

    function actions(c: Comment, li: HTMLLIElement, body: HTMLElement, top: boolean) {
      const bar = el('div', 'comment-actions')
      if (!signedIn) return bar
      const button = (label: string, cls: string, run: () => void) => {
        const b = el('button', cls, label)
        b.type = 'button'
        b.addEventListener('click', run)
        bar.append(b)
        return b
      }
      if (top) {
        button(s.reply!, '', () => {
          if (li.querySelector(':scope > .comments-form')) return
          const { f, area, msg } = form({
            placeholder: s.replyPlaceholder!,
            submit: s.reply!,
            cancel: () => f.remove(),
            done: async (text) => {
              const res = await send('POST', '/v1/comments', { thread: name, parent_id: c.id, body: text })
              if (res?.status === 201) {
                items.push((await res.json()) as Comment)
                draw()
                return true
              }
              say(msg, await problem(res))
              return false
            },
          })
          li.append(f)
          area.focus()
        })
      }
      if (c.mine) {
        button(s.edit!, '', () => {
          if (li.querySelector(':scope > .comments-form')) return
          body.hidden = true
          bar.hidden = true
          const close = () => {
            f.remove()
            body.hidden = false
            bar.hidden = false
          }
          const { f, area, msg } = form({
            placeholder: s.placeholder!,
            submit: s.save!,
            value: c.body,
            cancel: close,
            done: async (text) => {
              const res = await send('PUT', `/v1/comments/${c.id}`, { body: text })
              if (res?.ok) {
                const next = (await res.json()) as Comment
                items = items.map((x) => (x.id === c.id ? next : x))
                draw()
                return true
              }
              say(msg, await problem(res))
              return false
            },
          })
          body.after(f)
          area.focus()
        })
        button(s.delete!, 'danger', async () => {
          if (!confirm(s.confirmDelete)) return
          const res = await send('DELETE', `/v1/comments/${c.id}`)
          if (res?.status === 204 || res?.status === 404) {
            await load()
          } else {
            const msg = el('p', 'comments-msg')
            say(msg, await problem(res))
            bar.after(msg)
          }
        })
      } else {
        const b = button(s.report!, 'danger', async () => {
          b.disabled = true
          const res = await send('POST', `/v1/comments/${c.id}/report`)
          const msg = el('p', 'comments-msg')
          if (res?.status === 204) say(msg, { text: s.reported! }, true)
          else say(msg, await problem(res))
          bar.after(msg)
        })
      }
      return bar
    }

    return load
  }

  /** A section for name, with its title; h2 on a page, h3 under a release. */
  function section(name: string, level: 'h2' | 'h3') {
    const sec = el('section', 'comments')
    sec.dataset.thread = name
    sec.append(el(level, 'comments-title', s.title), el('p', 'comments-state', s.loading))
    sec.querySelector<HTMLElement>('.comments-state')!.dataset.state = ''
    return sec
  }

  // A link to one comment (the mail about a reply): "#comment-<id>", and for
  // the changelog "?release=<version>". That thread loads at once, then the
  // page goes to the comment.
  const target = /^#comment-[0-9a-f-]{36}$/.test(location.hash) ? location.hash.slice(1) : ''
  const reveal = async (load: () => Promise<void>) => {
    await load()
    const c = document.getElementById(target)
    if (!c) return
    c.classList.add('linked')
    c.scrollIntoView({ block: 'center' })
  }

  // A page with one thread: load it when it comes near the screen.
  const page = root.querySelector<HTMLElement>('[data-comments]')
  if (page && root.dataset.thread && target) {
    void reveal(thread(page, root.dataset.thread))
  } else if (page && root.dataset.thread) {
    const load = thread(page, root.dataset.thread)
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          seen.disconnect()
          void load()
        }
      },
      { rootMargin: '400px' },
    )
    seen.observe(page)
  }

  // The changelog: each release (an h2 of the log, "1.15.4 - 2026-12-02")
  // gets a closed section at its end, loaded when it is opened.
  if (root.dataset.releases !== undefined) {
    const log = document.querySelector<HTMLElement>('article.log')
    for (const h of log ? [...log.querySelectorAll<HTMLElement>(':scope > h2')] : []) {
      const version = /\d+\.\d+\.\d+(?:-[0-9a-z.]+)?/.exec(h.textContent ?? '')?.[0]
      if (!version) continue
      let end: Element = h
      while (end.nextElementSibling && end.nextElementSibling.tagName !== 'H2') end = end.nextElementSibling
      const box = el('details', 'comments-release comments-root')
      box.append(el('summary', undefined, s.title))
      const sec = section(`changelog/${version.toLowerCase()}`, 'h3')
      box.append(sec)
      end.after(box)
      const load = thread(sec, sec.dataset.thread!)
      if (target && new URLSearchParams(location.search).get('release') === version.toLowerCase()) {
        sec.dataset.loaded = '1'
        box.open = true
        void reveal(load)
      }
      box.addEventListener('toggle', () => box.open && !sec.dataset.loaded && ((sec.dataset.loaded = '1'), void load()), {
        once: false,
      })
    }
  }
}
