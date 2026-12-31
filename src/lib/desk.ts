// The hero's desktop: windows to drag, a Dock that magnifies, and small
// versions of the apps over the sample server in desk-shell.ts.
import { APPS, H, PINNED, W } from './desk-apps'
import { approach, genie, magnify, MAX_LIFT, MAX_SCALE, type Box } from './desk-motion'
import { base, complete, entries, HOME, isDir, node, parent, resolve, run, state, tilde, type Session } from './desk-shell'

const BAR = 28
/** Where windows opened from the Dock end, so they do not cover it. */
const FLOOR = H - 74

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

interface Win {
  id: string
  el: HTMLElement
  box: Box
  /** Its place before it was maximized. */
  back?: Box
  min: boolean
  view: View
}

interface View {
  /** Draws again after the sample server changed. */
  draw?: () => void
  /** Once a second while the desktop is on screen. */
  tick?: () => void
  focus?: () => void
}

export function startDesk() {
  const wrap = document.querySelector<HTMLElement>('[data-desk-wrap]')
  const desk = wrap?.querySelector<HTMLElement>('[data-desk]')
  const demo = wrap?.closest<HTMLElement>('[data-demo]')
  if (!wrap || !desk || !demo) return
  const $ = <T extends HTMLElement>(sel: string) => desk.querySelector<T>(sel)!
  const layer = $('[data-windows]')
  const dock = $('[data-dock]')
  const pad = $('[data-pad]')
  const still = matchMedia('(prefers-reduced-motion: reduce)')

  /** What Settings changes; apply() puts it on the page. */
  const prefs: Record<string, string | number | boolean> = {
    theme: 'auto', wall: 'aurora',
    blur: true, shadow: true, blobs: true, motion: true,
    cpu: true, mem: true, disk: false, net: false,
    tile: 44, clear: false, hide: false,
    termFont: 12, scheme: 'davish', cursor: 'bar',
    editFont: 12, wrap: true,
    dotfiles: true,
  }
  const calm = () => still.matches || !prefs.motion

  const icons: Record<string, string> = {}
  const appIcons: Record<string, string> = {}
  wrap.querySelector<HTMLTemplateElement>('[data-desk-icons]')!.content.querySelectorAll<HTMLElement>('i').forEach((i) => {
    if (i.dataset.app) appIcons[i.dataset.app] = i.innerHTML
    else icons[i.dataset.n!] = i.innerHTML
  })
  const ico = (n: string) => icons[n] ?? ''
  const appIds = Object.keys(APPS).filter((id) => id !== 'launchpad')

  // The desk keeps its own size, and is scaled to the room it has.
  let k = 1
  const fit = () => {
    if (!wrap.clientWidth) return
    k = wrap.clientWidth / W
    desk.style.setProperty('--k', String(k))
  }
  fit()
  new ResizeObserver(fit).observe(wrap)

  // ---- Windows ----
  const wins = new Map<string, Win>()
  let z = 1
  let front: Win | undefined
  /** The visitor did something, so the demo stops typing by itself. */
  let touched = false

  const place = (w: Win) => {
    Object.assign(w.el.style, { left: `${w.box.x}px`, top: `${w.box.y}px`, width: `${w.box.w}px`, height: `${w.box.h}px` })
  }

  /** Marks what is in front: the title in the menu bar, the tab, the dots. */
  function sync() {
    for (const w of wins.values()) w.el.classList.toggle('front', w === front)
    $('[data-front]').textContent = front ? APPS[front.id]!.title : 'Desktop'
    dock.querySelectorAll<HTMLElement>('[data-slot]').forEach((s) => s.classList.toggle('on', wins.has(s.dataset.slot!)))
    const tab = front && demo!.querySelector(`[data-tab="${front.id}"]`) ? front.id : 'desktop'
    demo!.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)))
    demo!.querySelectorAll<HTMLElement>('.pane').forEach((p) => (p.hidden = p.id !== `pane-${tab}`))
  }

  function raise(w: Win) {
    if (front !== w) {
      front = w
      w.el.style.zIndex = String(++z)
      sync()
    }
  }

  function next() {
    front = [...wins.values()].filter((w) => !w.min).sort((a, b) => Number(b.el.style.zIndex) - Number(a.el.style.zIndex))[0]
    sync()
  }

  function tileBox(id: string): Box {
    const r = (dock.querySelector(`[data-slot="${id}"] .dk-tile`) ?? dock).getBoundingClientRect()
    const d = desk!.getBoundingClientRect()
    return { x: (r.left - d.left) / k, y: (r.top - d.top) / k, w: r.width / k, h: r.height / k }
  }

  function minimize(w: Win) {
    w.min = true
    w.el.classList.add('min')
    if (!calm()) {
      w.el.classList.add('pour')
      const a = w.el.animate(genie(w.box, tileBox(w.id)), { duration: 300 })
      a.finished.then(() => w.el.classList.remove('pour'), () => {})
    }
    next()
  }

  function restore(w: Win) {
    w.min = false
    w.el.getAnimations().forEach((a) => a instanceof CSSTransition || a.cancel())
    w.el.classList.remove('min', 'pour')
    if (!calm()) w.el.animate(genie(w.box, tileBox(w.id)), { duration: 300, direction: 'reverse' })
    raise(w)
  }

  function close(w: Win) {
    wins.delete(w.id)
    w.el.inert = true
    const gone = () => w.el.remove()
    if (calm()) gone()
    else
      w.el
        .animate([{}, { opacity: 0, transform: 'scale(0.94)' }], { duration: 150, easing: 'ease-out' })
        .finished.then(gone, gone)
    if (!PINNED.includes(w.id)) dock.querySelector(`[data-slot="${w.id}"]`)?.remove()
    separator()
    next()
  }

  function maximize(w: Win) {
    w.el.classList.add('glide')
    setTimeout(() => w.el.classList.remove('glide'), 280)
    if (w.back) {
      w.box = w.back
      w.back = undefined
    } else {
      w.back = w.box
      w.box = { x: 0, y: BAR, w: W, h: H - BAR }
    }
    w.el.classList.toggle('full', !!w.back)
    place(w)
  }

  /** Opens the app, or brings its window back to the front. */
  function open(id: string, at?: Partial<Box>, quiet = false): Win {
    const old = wins.get(id)
    if (old) {
      if (old.min) restore(old)
      else raise(old)
      if (!quiet) old.view.focus?.()
      return old
    }
    const app = APPS[id]!
    const n = wins.size % 4
    const box: Box = {
      x: at?.x ?? Math.round((W - app.w) / 2 + (n - 1) * 22),
      y: at?.y ?? Math.round(Math.max(BAR + 10, (BAR + FLOOR - app.h) / 2 + (n - 1) * 14)),
      w: at?.w ?? app.w,
      h: at?.h ?? app.h,
    }
    const el = document.createElement('section')
    el.className = `dk-win dk-${id}`
    el.setAttribute('aria-label', app.title)
    el.dataset.win = id
    const w: Win = { id, el, box, min: false, view: {} }
    wins.set(id, w)
    if (!dock.querySelector(`[data-slot="${id}"]`)) addSlot(id)
    w.view = views[id]!(w)
    el.insertAdjacentHTML('beforeend', '<i class="dk-size e"></i><i class="dk-size s"></i><i class="dk-size se"></i>')
    place(w)
    layer.append(el)
    w.view.draw?.()
    if (!calm() && !quiet)
      el.animate([{ opacity: 0, transform: 'scale(0.92)' }, {}], { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
    raise(w)
    if (!quiet) w.view.focus?.()
    return w
  }

  function changed() {
    for (const w of wins.values()) w.view.draw?.()
    $('[data-host]').textContent = state.host
  }

  const CTL = `<div class="dk-ctl"><button type="button" data-ctl="close" aria-label="Close"></button><button type="button" data-ctl="min" aria-label="Minimize"></button><button type="button" data-ctl="max" aria-label="Maximize"></button></div>`

  layer.addEventListener('click', (e) => {
    const t = e.target as HTMLElement
    const w = wins.get(t.closest<HTMLElement>('[data-win]')?.dataset.win ?? '')
    const ctl = t.closest<HTMLElement>('[data-ctl]')?.dataset.ctl
    if (!w || !ctl) return
    if (ctl === 'close') close(w)
    else if (ctl === 'min') minimize(w)
    else maximize(w)
  })

  layer.addEventListener('dblclick', (e) => {
    const t = e.target as HTMLElement
    const w = wins.get(t.closest<HTMLElement>('[data-win]')?.dataset.win ?? '')
    if (w && t.closest('[data-drag]') && !t.closest('button, input')) maximize(w)
  })

  // Drag by the title bar or the sidebar's top, resize by the edges.
  layer.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement
    const w = wins.get(t.closest<HTMLElement>('[data-win]')?.dataset.win ?? '')
    if (!w || w.min) return
    raise(w)
    if (e.button !== 0) return
    const size = t.closest('.dk-size')
    if (!size && (!t.closest('[data-drag]') || t.closest('button, input, select'))) return
    e.preventDefault()
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    const from = { x: e.clientX, y: e.clientY, box: { ...w.box } }
    const abort = new AbortController()
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return
      const dx = (m.clientX - from.x) / k
      const dy = (m.clientY - from.y) / k
      if (size) {
        if (!size.classList.contains('s')) w.box.w = Math.min(W, Math.max(300, from.box.w + dx))
        if (!size.classList.contains('e')) w.box.h = Math.min(H - BAR, Math.max(180, from.box.h + dy))
      } else {
        if (w.back) {
          if (Math.hypot(dx, dy) < 4) return
          // Pulled out of full screen, it hangs from the pointer.
          const px = (m.clientX - desk!.getBoundingClientRect().left) / k
          from.box = { ...w.back, x: px - (w.back.w * px) / W - dx, y: BAR }
          w.back = undefined
          w.el.classList.remove('full')
          w.box = { ...from.box }
        }
        w.box.x = Math.min(W - 80, Math.max(80 - w.box.w, from.box.x + dx))
        w.box.y = Math.min(H - 40, Math.max(BAR, from.box.y + dy))
      }
      place(w)
    }
    const end = (u: PointerEvent) => {
      if (u.pointerId !== e.pointerId) return
      abort.abort()
      desk!.classList.remove('dragging')
    }
    desk!.classList.add('dragging')
    const o = { signal: abort.signal }
    addEventListener('pointermove', move, o)
    addEventListener('pointerup', end, o)
    addEventListener('pointercancel', end, o)
  })

  // ---- Dock ----
  const scales = new WeakMap<HTMLElement, number>()
  let pointer: number | null = null
  let frame = 0
  let last = 0

  const slots = () => [...dock.querySelectorAll<HTMLElement>('[data-slot]')]

  function tickDock(now: number) {
    const dt = Math.min(50, now - last)
    last = now
    const list = slots()
    const css = getComputedStyle(dock)
    const step = parseFloat(css.getPropertyValue('--tile')) + parseFloat(css.getPropertyValue('--gap'))
    const sep = list.findIndex((s) => s.classList.contains('sep'))
    const r = desk!.getBoundingClientRect()
    let moving = false
    list.forEach((s, i) => {
      const off = sep < 0 ? 0 : (i < sep ? -14 : 14) / 2
      const center = (i - (list.length - 1) / 2) * step + off
      const target = pointer === null ? 1 : magnify((pointer - r.left) / k - W / 2 - center, step)
      const v = approach(scales.get(s) ?? 1, target, dt)
      scales.set(s, v)
      s.style.setProperty('--scale', v.toFixed(4))
      s.style.setProperty('--lift', `${((MAX_LIFT * (v - 1)) / (MAX_SCALE - 1)).toFixed(2)}px`)
      if (v !== target) moving = true
    })
    frame = moving ? requestAnimationFrame(tickDock) : 0
  }

  function wake() {
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(tickDock)
  }

  dock.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || calm()) return
    pointer = e.clientX
    wake()
  })
  dock.addEventListener('pointerleave', () => {
    pointer = null
    wake()
  })

  function separator() {
    slots().forEach((s, i) => s.classList.toggle('sep', i === PINNED.length + 1))
  }

  function addSlot(id: string) {
    const title = APPS[id]!.title
    dock.insertAdjacentHTML(
      'beforeend',
      `<div class="dk-slot" data-slot="${id}"><button type="button" class="dk-tile" data-launch="${id}" aria-label="${title}">${appIcons[id]}</button><span class="dk-tip">${title}</span><span class="dk-dot"></span></div>`,
    )
    separator()
  }

  dock.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-launch]')
    if (!b) return
    const id = b.dataset.launch!
    if (id === 'launchpad') return launchpad(pad.hidden)
    launchpad(false)
    const w = wins.get(id)
    // As in the app: the icon of the window in front hides it.
    if (w && w === front) return minimize(w)
    if (!w && !calm()) {
      b.classList.add('bounce')
      b.addEventListener('animationend', () => b.classList.remove('bounce'), { once: true })
    }
    open(id)
  })

  // ---- Launchpad ----
  pad.innerHTML = appIds
    .map((id) => `<button type="button" data-open="${id}">${appIcons[id]}<span>${APPS[id]!.title}</span></button>`)
    .join('')
  function launchpad(show: boolean) {
    pad.hidden = !show
    if (show) pad.querySelector('button')?.focus({ preventScroll: true })
  }
  pad.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-open]')?.dataset.open
    launchpad(false)
    if (id) open(id)
  })
  desk.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || pad.hidden) return
    launchpad(false)
    dock.querySelector<HTMLElement>('[data-launch="launchpad"]')?.focus({ preventScroll: true })
  })

  // ---- Apps ----
  type Group = { head?: string; items: { key: string; label: string; icon: string; note?: string; art?: string; inert?: boolean }[] }

  /** A window with a sidebar. The body is drawn again when something changes. */
  function sided(
    w: Win,
    o: {
      nav: () => Group[]
      sel: () => string
      pick: (key: string) => void
      title: () => string
      tools?: () => string
      body: () => string
      act?: (act: string, arg: string) => void
    },
  ): View {
    w.el.innerHTML = `<aside data-drag>${CTL}<nav></nav></aside><main><header data-drag><b></b><span class="dk-tools"></span></header><div class="dk-body"></div></main>`
    const nav = w.el.querySelector('nav')!
    const title = w.el.querySelector('header b')!
    const tools = w.el.querySelector('.dk-tools')!
    const body = w.el.querySelector<HTMLElement>('.dk-body')!
    const key = (el: Element | null) =>
      el instanceof HTMLElement && w.el.contains(el) ? [el.dataset.nav, el.dataset.act, el.dataset.arg].join('|') : ''
    const draw = () => {
      const had = key(document.activeElement)
      const top = body.scrollTop
      const navTop = nav.scrollTop
      nav.innerHTML = o
        .nav()
        .map(
          (g) =>
            (g.head ? `<h4>${esc(g.head)}</h4>` : '') +
            g.items
              .map((i) => `<button type="button" data-nav="${esc(i.key)}"${i.key === o.sel() ? ' aria-current="true"' : ''}${i.inert ? ' aria-disabled="true"' : ''}>${i.art ?? ico(i.icon)}<span>${esc(i.label)}</span><small>${esc(i.note ?? '')}</small></button>`)
              .join(''),
        )
        .join('')
      nav.scrollTop = navTop
      title.textContent = o.title()
      tools.innerHTML = o.tools?.() ?? ''
      body.innerHTML = o.body()
      body.scrollTop = top
      // Drawing replaced the focused button: focus the new one.
      if (had.length > 2) [...w.el.querySelectorAll<HTMLElement>('button')].find((b) => key(b) === had)?.focus({ preventScroll: true })
    }
    w.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-nav], [data-act]')
      if (!b || b.ariaDisabled === 'true') return
      if (b.dataset.nav !== undefined) o.pick(b.dataset.nav)
      else o.act?.(b.dataset.act!, b.dataset.arg ?? '')
      if (wins.has(w.id)) draw()
    })
    return { draw }
  }

  const act = (name: string, arg: string, label: string, icon = '', cls = '') =>
    `<button type="button" class="dk-btn ${cls}" data-act="${name}" data-arg="${esc(arg)}">${icon && ico(icon)}${esc(label)}</button>`
  const dot = (on: boolean, yes = 'Running', no = 'Stopped') => `<span class="dk-state${on ? ' on' : ''}">${on ? yes : no}</span>`
  const table = (heads: string[], rows: string[][]) =>
    `<table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`

  /** One walk per chart: the last 60 seconds. */
  const walk = (at: number, by: number) => {
    const a = [at]
    while (a.length < 60) a.push(step(a[a.length - 1]!, at, by))
    return a
  }
  const step = (v: number, home: number, by: number) => Math.min(96, Math.max(2, v + (home - v) * 0.08 + (Math.random() - 0.5) * by))
  const charts = { cpu: walk(35, 12), mem: walk(34, 2), disk: walk(24, 14), net: walk(40, 18) }
  const last1 = (a: number[]) => a[a.length - 1]!
  const spark = (a: number[]) => {
    const line = a.map((v, i) => `${((i / 59) * 200).toFixed(1)},${(50 - v / 2).toFixed(1)}`).join(' L')
    return `<svg class="dk-spark" viewBox="0 0 200 50" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="M${line} L200,50 L0,50 Z"/><path class="line" d="M${line}"/></svg>`
  }

  let editing = `${HOME}/notes.txt`
  const drafts = new Map<string, string>()
  let termPrint: ((s: string) => void) | undefined

  function edit(path: string) {
    editing = path
    open('editor')
    wins.get('editor')?.view.draw?.()
  }

  const views: Record<string, (w: Win) => View> = {
    terminal(w) {
      const s: Session = { cwd: HOME, history: [] }
      w.el.innerHTML = `<header data-drag>${CTL}<span class="dk-ttab"></span></header><div class="dk-term"><pre></pre><label class="dk-line"><span></span><input aria-label="Command" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="200"></label></div>`
      const out = w.el.querySelector('pre')!
      const box = w.el.querySelector<HTMLElement>('.dk-term')!
      const input = w.el.querySelector('input')!
      const prompt = () => `<em>dangth@${esc(state.host)}</em>:<i>${esc(tilde(s.cwd))}</i>$ `
      const draw = () => {
        w.el.querySelector('.dk-line span')!.innerHTML = prompt()
        w.el.querySelector('.dk-ttab')!.textContent = `dangth@${state.host}: ${tilde(s.cwd)}`
      }
      const print = (html: string) => {
        out.insertAdjacentHTML('beforeend', `${html}\n`)
        while (out.childNodes.length > 600) out.firstChild!.remove()
        box.scrollTop = box.scrollHeight
      }
      termPrint = (t) => print(esc(t))
      let at = 0
      const enter = (line: string) => {
        print(prompt() + esc(line))
        if (line.trim()) s.history.push(line)
        at = s.history.length
        const r = run(line, s, appIds)
        if (r.clear) out.textContent = ''
        if (r.out) print(esc(r.out))
        draw()
        if (r.changed) changed()
        if (r.open) open(r.open)
        if (r.exit) close(w)
        box.scrollTop = box.scrollHeight
      }
      input.addEventListener('keydown', (e) => {
        if (e.isComposing) return
        if (e.key === 'Enter') {
          const v = input.value
          input.value = ''
          enter(v)
        } else if (e.key === 'Tab' && !e.shiftKey && input.value) {
          // Completes a word; with nothing typed, Tab moves on as usual.
          e.preventDefault()
          input.value = complete(input.value, s) ?? input.value
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          at = Math.min(s.history.length, Math.max(0, at + (e.key === 'ArrowUp' ? -1 : 1)))
          input.value = s.history[at] ?? ''
        } else if (e.ctrlKey && e.key === 'c' && input.selectionStart === input.selectionEnd) {
          print(`${prompt()}${esc(input.value)}^C`)
          input.value = ''
        } else if (e.ctrlKey && e.key === 'l') {
          e.preventDefault()
          out.textContent = ''
        }
      })
      box.addEventListener('click', () => {
        if (!getSelection()?.toString()) input.focus({ preventScroll: true })
      })
      print('Welcome to Ubuntu 24.04 LTS\nA sample server: type help, or anything.\n')
      // Until someone touches the desktop, it shows one command by itself.
      typeDemo = async (text) => {
        for (const c of text) {
          if (touched || !wins.has('terminal')) return
          input.value += c
          await new Promise((r) => setTimeout(r, 85))
        }
        await new Promise((r) => setTimeout(r, 350))
        if (touched || !wins.has('terminal')) return
        input.value = ''
        enter(text)
      }
      return { draw, focus: () => input.focus({ preventScroll: true }) }
    },

    files(w) {
      let cwd = HOME
      const go = (p: string) => (cwd = p)
      const view = sided(w, {
        nav: () => [
          {
            head: state.host,
            items: [
              { key: HOME, label: 'Home', icon: 'home' },
              { key: `${HOME}/projects`, label: 'projects', icon: 'folder' },
              { key: '/etc', label: 'etc', icon: 'folder' },
              { key: '/var/log', label: 'log', icon: 'folder' },
              { key: '/', label: '/', icon: 'server-2' },
            ],
          },
        ],
        sel: () => cwd,
        pick: go,
        title: () => tilde(cwd),
        tools: () => `<button type="button" class="dk-ib" data-act="up" aria-label="Enclosing folder">${ico('arrow-up')}</button>`,
        body: () => {
          // The folder may have been removed in the Terminal.
          while (!isDir(node(cwd))) cwd = parent(cwd)
          const list = entries(node(cwd) as Record<string, string>).filter(([n]) => prefs.dotfiles || !n.startsWith('.'))
          return `<div class="dk-list"><div class="dk-lh"><span>Name</span><span>Size</span></div>${
            list
              .map(([n, v]) => `<button type="button" data-file="${esc(n)}">${ico(isDir(v) ? 'folder' : 'file-text')}<span>${esc(n)}</span><small>${isDir(v) ? '--' : `${v.length} B`}</small></button>`)
              .join('') || '<p class="dk-empty">Empty folder</p>'
          }</div>`
        },
        act: () => go(parent(cwd)),
      })
      const openFile = (name: string) => {
        const p = resolve(cwd, name)
        if (isDir(node(p))) {
          go(p)
          view.draw!()
        } else edit(p)
      }
      // A click selects and a double click opens; a tap or Enter opens.
      w.el.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-file]')
        if (!b) return
        if (e.detail === 0 || (e as PointerEvent).pointerType === 'touch') return openFile(b.dataset.file!)
        w.el.querySelectorAll('[data-file]').forEach((x) => x.classList.toggle('sel', x === b))
      })
      w.el.addEventListener('dblclick', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-file]')
        if (b) openFile(b.dataset.file!)
      })
      return view
    },

    monitor(w) {
      let sel = 'overview'
      const cards = () => {
        const { cpu, mem, disk, net } = charts
        const all: Record<string, [string, string, string, number[]]> = {
          cpu: ['CPU', `${Math.round(last1(cpu))}<small>%</small>`, 'Load 0.42 · 0.38 · 0.31', cpu],
          mem: ['Memory', `${((last1(mem) / 100) * 16).toFixed(1)}<small>GB</small>`, 'of 16 GB', mem],
          disk: ['Disk', `${(last1(disk) / 14).toFixed(1)}<small>MB/s</small>`, '62% of 80 GB used', disk],
          net: ['Network', `${(last1(net) / 11).toFixed(1)}<small>MB/s</small>`, 'Received', net],
        }
        const pick = sel === 'overview' ? Object.values(all) : [all[sel]!]
        return `<div class="dk-cards${pick.length === 1 ? ' one' : ''}">${pick.map(([n, v, t, a]) => `<div class="dk-card"><b>${n}</b><strong>${v}</strong><span>${t}</span>${spark(a)}</div>`).join('')}</div>`
      }
      const procs = () =>
        table(
          ['Process', 'CPU', 'RAM'],
          [['postgres', 9, '96 MB'], ['api', 7, '182 MB'], ['nginx', 3, '24 MB'], ['dockerd', 2, '88 MB'], ['redis-server', 1, '8 MB'], ['sshd', 0, '6 MB']].map(
            ([n, c, m]) => [String(n), `${(Number(c) * (0.8 + last1(charts.cpu) / 120)).toFixed(1)}%`, String(m)],
          ),
        )
      const body = () => (sel === 'procs' ? procs() : cards())
      const view = sided(w, {
        nav: () => [
          { head: state.host, items: [{ key: 'overview', label: 'Overview', icon: 'layout-grid' }, { key: 'procs', label: 'Processes', icon: 'list' }] },
          { head: 'Hardware', items: [['cpu', 'CPU', 'cpu'], ['mem', 'Memory', 'device-sd-card'], ['disk', 'Disk', 'server-2'], ['net', 'Network', 'arrows-down-up']].map(([key, label, icon]) => ({ key: key!, label: label!, icon: icon! })) },
        ],
        sel: () => sel,
        pick: (s) => (sel = s),
        title: () => ({ overview: 'Overview', procs: 'Processes', cpu: 'CPU', mem: 'Memory', disk: 'Disk', net: 'Network' })[sel]!,
        body,
      })
      // Only the body: the sidebar's buttons must not change under a click.
      return { ...view, tick: () => (w.el.querySelector('.dk-body')!.innerHTML = body()) }
    },

    docker(w) {
      let sel = 'all'
      const list = (s: string) => state.containers.filter((c) => s === 'all' || c.on === (s === 'on'))
      return sided(w, {
        nav: () => [
          {
            head: 'Containers',
            items: [['all', 'All', 'box'], ['on', 'Running', 'player-play'], ['off', 'Stopped', 'player-stop']].map(([key, label, icon]) => ({ key: key!, label: label!, icon: icon!, note: String(list(key!).length) })),
          },
        ],
        sel: () => sel,
        pick: (s) => (sel = s),
        title: () => ({ all: 'All', on: 'Running', off: 'Stopped' })[sel]!,
        body: () =>
          table(
            ['Name', 'Status', 'Port', 'CPU', 'RAM', ''],
            list(sel).map((c) => [
              `<b>${c.name}</b><small>${c.image}</small>`,
              dot(c.on),
              c.port || '—',
              c.on ? c.cpu : '—',
              c.on ? c.ram : '—',
              act('toggle', c.name, c.on ? 'Stop' : 'Start', c.on ? 'player-stop' : 'player-play', c.on ? 'red' : ''),
            ]),
          ),
        act: (_, name) => {
          const c = state.containers.find((x) => x.name === name)!
          c.on = !c.on
          termPrint?.(`# docker ${c.on ? 'start' : 'stop'} ${name}`)
        },
      })
    },

    services(w) {
      let sel = 'all'
      const list = (s: string) => state.services.filter((c) => s === 'all' || c.on === (s === 'on'))
      return sided(w, {
        nav: () => [
          { head: 'Services', items: [['all', 'All'], ['on', 'Active'], ['off', 'Inactive']].map(([key, label]) => ({ key: key!, label: label!, icon: 'list', note: String(list(key!).length) })) },
        ],
        sel: () => sel,
        pick: (s) => (sel = s),
        title: () => 'Services',
        body: () =>
          table(
            ['Name', 'Status', ''],
            list(sel).map((c) => [
              `<b>${c.name}</b><small>${c.note}</small>`,
              dot(c.on, 'Active', 'Inactive'),
              // Stopping ssh would cut the connection, so the app guards it.
              c.name === 'ssh' ? '' : act('toggle', c.name, c.on ? 'Stop' : 'Start', c.on ? 'player-stop' : 'player-play', c.on ? 'red' : ''),
            ]),
          ),
        act: (_, name) => {
          const c = state.services.find((x) => x.name === name)!
          c.on = !c.on
          termPrint?.(`# systemctl ${c.on ? 'start' : 'stop'} ${name}`)
        },
      })
    },

    logs(w) {
      const samples = [
        ['nginx', 'GET /api/orders 200 12ms'],
        ['nginx', 'GET /health 200 1ms'],
        ['api', 'order paid by bank transfer'],
        ['sshd', 'Accepted publickey for dangth'],
        ['api', 'slow query: orders 412ms', 'warn'],
        ['cron', 'backup finished in 38s'],
        ['worker', 'connection refused, retrying in 5s', 'err'],
      ]
      let n = 0
      const line = (ago = 0) => {
        const [who, text, cls = ''] = samples[(n++ * 3) % samples.length]!
        return `<p class="${cls}"><time>${new Date(Date.now() - ago * 1000).toTimeString().slice(0, 8)}</time> <b>${who}</b> ${text}</p>`
      }
      let live = true
      w.el.innerHTML = `<header data-drag>${CTL}<b>Logs</b><span class="dk-tools"><input type="search" placeholder="Filter" aria-label="Filter the log" maxlength="60"><button type="button" class="dk-btn">Pause</button></span></header><div class="dk-log">${Array.from({ length: 9 }, (_, i) => line(9 - i)).join('')}</div>`
      const box = w.el.querySelector<HTMLElement>('.dk-log')!
      const q = w.el.querySelector('input')!
      const b = w.el.querySelector<HTMLElement>('.dk-btn')!
      const filter = () => {
        const s = q.value.toLowerCase()
        box.querySelectorAll('p').forEach((p) => (p.hidden = !p.textContent!.toLowerCase().includes(s)))
      }
      q.addEventListener('input', filter)
      b.addEventListener('click', () => {
        live = !live
        b.textContent = live ? 'Pause' : 'Follow'
      })
      return {
        tick() {
          if (!live) return
          const end = box.scrollHeight - box.scrollTop - box.clientHeight < 30
          box.insertAdjacentHTML('beforeend', line())
          if (box.children.length > 200) box.firstElementChild!.remove()
          filter()
          if (end) box.scrollTop = box.scrollHeight
        },
      }
    },

    editor(w) {
      w.el.innerHTML = `<header data-drag>${CTL}<b></b><span class="dk-tools"><button type="button" class="dk-btn blue">Save</button></span></header><textarea aria-label="File text" spellcheck="false" autocomplete="off" autocapitalize="off" maxlength="20000"></textarea>`
      const area = w.el.querySelector('textarea')!
      const title = w.el.querySelector('header b')!
      const saveBtn = w.el.querySelector<HTMLButtonElement>('.blue')!
      const mark = () => {
        const dirty = drafts.has(editing)
        title.textContent = `${base(editing)}${dirty ? ' •' : ''}`
        saveBtn.disabled = !dirty
      }
      const draw = () => {
        const n = node(editing)
        const text = drafts.get(editing) ?? (typeof n === 'string' ? n : '')
        if (area.value !== text) area.value = text
        mark()
      }
      const save = () => {
        const dir = node(parent(editing))
        if (!drafts.has(editing) || !isDir(dir)) return
        dir[base(editing)] = drafts.get(editing)!
        drafts.delete(editing)
        changed()
      }
      area.addEventListener('input', () => {
        if (area.value === node(editing)) drafts.delete(editing)
        else drafts.set(editing, area.value)
        mark()
      })
      w.el.addEventListener('keydown', (e) => {
        if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 's') return
        e.preventDefault()
        save()
      })
      saveBtn.addEventListener('click', save)
      return { draw, focus: () => area.focus({ preventScroll: true }) }
    },

    settings(w) {
      // Every section of the app is listed. Those without rows here only
      // show in the list, to keep this light.
      const seg = (key: string, options: [string | number, string][]) =>
        `<span class="dk-seg">${options.map(([v, l]) => `<button type="button" data-act="${key}" data-arg="${v}" aria-pressed="${prefs[key] === v}">${l}</button>`).join('')}</span>`
      const flip = (key: string, label: string) =>
        `<button type="button" class="dk-flip" role="switch" aria-checked="${prefs[key]}" aria-label="${label}" data-act="${key}" data-arg="${!prefs[key]}"></button>`
      const size = (key: string) =>
        `<span class="dk-seg"><button type="button" data-act="${key}" data-arg="${Math.max(10, Number(prefs[key]) - 1)}" aria-label="Smaller font">${ico('minus')}</button><b>${prefs[key]}</b><button type="button" data-act="${key}" data-arg="${Math.min(18, Number(prefs[key]) + 1)}" aria-label="Larger font">${ico('plus')}</button></span>`
      const row = (label: string, hint: string, control: string) => `<div class="dk-row"><div>${label}<small>${hint}</small></div>${control}</div>`
      const on = (key: string, label: string, hint = '') => row(label, hint, flip(key, label))
      const pics = (key: string, attr: string, names: string[], inner = '') =>
        `<div class="dk-pics">${names.map((n) => `<button type="button" data-act="${key}" data-arg="${n}" data-${attr}="${n}" aria-pressed="${prefs[key] === n}"><i>${inner}</i>${n[0]!.toUpperCase()}${n.slice(1)}</button>`).join('')}</div>`

      const panes: Record<string, () => string> = {
        appearance: () =>
          row('Theme', 'Auto follows this page.', seg('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']])) +
          `<div class="dk-row col"><div>Wallpaper color</div>${pics('wall', 'wall', ['aurora', 'dusk', 'forest'])}</div>`,
        performance: () =>
          on('blur', 'Frosted blur', 'Blurs whatever sits behind a window.') +
          on('shadow', 'Window shadow', 'A deep shadow under the window in front.') +
          on('blobs', 'Wallpaper color blobs', 'Turn off for a single flat color.') +
          on('motion', 'Motion', 'The open, close and minimize animations.'),
        menubar: () => on('cpu', 'CPU') + on('mem', 'RAM') + on('disk', 'Disk') + on('net', 'Network'),
        dock: () =>
          row('Size', '', seg('tile', [[36, 'Small'], [44, 'Medium'], [50, 'Large']])) +
          on('clear', 'Transparent Dock', 'Only the icons over the wallpaper.') +
          on('hide', 'Automatically hide', 'Move the pointer to the bottom edge to show it.'),
        terminal: () =>
          row('Font size', 'Applies to every Terminal window.', size('termFont')) +
          `<div class="dk-row col"><div>Color scheme</div>${pics('scheme', 'scheme', ['davish', 'phosphor', 'solarized', 'dracula'], '~ <u>$</u> ls')}</div>` +
          row('Cursor', '', seg('cursor', [['bar', 'Bar'], ['block', 'Block'], ['underscore', 'Underline']])),
        editor: () => row('Font size', 'The text size in every Editor window.', size('editFont')) + on('wrap', 'Wrap long lines', 'Long lines continue on the next row.'),
        files: () => on('dotfiles', 'Show hidden files', 'Names that start with a dot, such as .bashrc.'),
        about: () => `<div class="dk-about">${art('server', '#5ab1ff', '#1d58d4')}<b>Davish</b><p>Open source under the GPL-3.0 license.</p></div>`,
      }
      const art = (icon: string, from: string, to: string) => `<span class="dk-art" style="--a:${from};--b:${to}">${ico(icon)}</span>`
      const app = (id: string) => `<span class="dk-art">${appIcons[id]}</span>`
      const items: [string, string, string][] = [
        ['account', 'Account', art('user', '#a4abba', '#697084')],
        ['general', 'General', app('settings')],
        ['keyboard', 'Keyboard', art('keyboard', '#9aa4b8', '#4f586c')],
        ['appearance', 'Appearance', art('contrast-2', '#8a93ff', '#3a3fd0')],
        ['performance', 'Performance', art('gauge', '#ffbe4d', '#f06a00')],
        ['menubar', 'Menu bar', art('app-window', '#6ad3ff', '#1a8ae0')],
        ['dock', 'Dock', art('layout-bottombar', '#5ab1ff', '#1d58d4')],
        ['terminal', 'Terminal', app('terminal')],
        ['editor', 'Editor', app('editor')],
        ['files', 'Files', app('files')],
        ['alerts', 'Alerts', art('bell', '#ff7a70', '#d9231a')],
        ['security', 'Security', art('lock', '#b88cff', '#6a2ee0')],
        ['mcp', 'AI agents (MCP)', art('robot', '#5ee3b0', '#0f8f63')],
        ['about', 'About Davish', art('server', '#5ab1ff', '#1d58d4')],
      ]
      let sel = 'appearance'
      return sided(w, {
        nav: () => [{ items: items.map(([key, label, art]) => ({ key, label, art, icon: '', inert: !panes[key] })) }],
        sel: () => sel,
        pick: (s) => (sel = s),
        title: () => items.find(([key]) => key === sel)![1],
        body: () => `<div class="dk-rows">${panes[sel]!()}</div>`,
        act: (key, v) => {
          const was = prefs[key]
          prefs[key] = typeof was === 'number' ? Number(v) : typeof was === 'boolean' ? v === 'true' : v
          apply()
        },
      })
    },

    git(w) {
      let sel = state.commits[0]!.id
      return sided(w, {
        nav: () => [{ head: state.host, items: [{ key: 'api', label: 'api', icon: 'git-branch', note: String(state.commits.length) }] }],
        sel: () => 'api',
        pick: () => {},
        title: () => 'api',
        body: () => {
          const c = state.commits.find((x) => x.id === sel)!
          return `<div class="dk-commits">${state.commits
            .map((x) => `<button type="button" data-act="commit" data-arg="${x.id}"${x === c ? ' aria-current="true"' : ''}>${x.tag && `<em>${x.tag}</em>`}<span>${esc(x.msg)}</span></button>`)
            .join('')}</div><div class="dk-detail"><b>${esc(c.msg)}</b><p><code>${c.id}</code> · ${esc(c.who)}</p>${c.files
            .map((f) => `<code>${esc(f).replace(/(\+\d+) (-\d+)$/, '<ins>$1</ins> <del>$2</del>')}</code>`)
            .join('')}</div>`
        },
        act: (_, id) => (sel = id),
      })
    },

    database(w) {
      const db: Record<string, { cols: string[]; rows: (string | number)[][] }> = {
        orders: { cols: ['id', 'customer', 'total', 'status'], rows: [[1042, 'Minh Anh', 48.5, 'paid'], [1043, 'Sofia', 120, 'shipped'], [1044, 'Kenji', 19.9, 'new'], [1045, 'Lucas', 75, 'paid'], [1046, 'Amira', 230, 'new']] },
        products: { cols: ['id', 'name', 'price', 'stock'], rows: [[1, 'Desk lamp', 32, 18], [2, 'Notebook', 6.5, 240], [3, 'Keyboard', 89, 12], [4, 'Coffee mug', 11, 75]] },
        users: { cols: ['id', 'name', 'role'], rows: [[1, 'dangth', 'admin'], [2, 'Lê Hoa', 'editor'], [3, 'Sofia', 'customer'], [4, 'Kenji', 'customer']] },
      }
      let sel = 'orders'
      let by = 0
      let up = true
      return sided(w, {
        nav: () => [{ head: 'shop', items: Object.entries(db).map(([key, t]) => ({ key, label: key, icon: 'table', note: String(t.rows.length) })) }],
        sel: () => sel,
        pick: (s) => {
          sel = s
          by = 0
          up = true
        },
        title: () => sel,
        body: () => {
          const t = db[sel]!
          const rows = [...t.rows].sort((a, b) => {
            const [x, y] = [a[by]!, b[by]!]
            return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * (up ? 1 : -1)
          })
          return `${table(
            t.cols.map((c, i) => `<button type="button" data-act="sort" data-arg="${i}">${c}${i === by ? (up ? ' ↑' : ' ↓') : ''}</button>`),
            rows.map((r) => r.map((c) => esc(String(c)))),
          )}<p class="dk-sql">SELECT * FROM ${sel} ORDER BY ${t.cols[by]}${up ? '' : ' DESC'};</p>`
        },
        act: (_, i) => {
          up = Number(i) === by ? !up : true
          by = Number(i)
        },
      })
    },

    servers(w) {
      const hosts: [string, string, number, number][] = [['dangth-vps', 'Ubuntu 24.04', 35, 34], ['shop-prod', 'Debian 12', 61, 72], ['staging', 'Ubuntu 22.04', 8, 21], ['backup', 'Alpine 3.20', 3, 14]]
      const bar = (n: string, v: number) => `<label>${n}<i style="--v:${v}%"></i><small>${v}%</small></label>`
      return sided(w, {
        nav: () => [{ head: 'Servers', items: hosts.map(([key]) => ({ key, label: key, icon: 'server' })) }],
        sel: () => state.host,
        pick: connect,
        title: () => 'All servers',
        body: () =>
          `<div class="dk-cards">${hosts.map(([n, os, c, m]) => `<div class="dk-card"><b>${n}</b><span>${os}</span>${bar('CPU', c)}${bar('RAM', m)}${n === state.host ? '<span class="dk-state on">Connected</span>' : act('connect', n, 'Connect', 'terminal-2')}</div>`).join('')}</div>`,
        act: (_, n) => connect(n),
      })
    },

    security(w) {
      const checks = [
        { name: 'Password login over SSH is on', cmd: "sed -i 's/^#\\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config", ok: false },
        { name: 'Automatic security updates are off', cmd: 'apt-get install -y unattended-upgrades', ok: false },
        { name: 'The firewall is on', cmd: '', ok: true },
        { name: 'Root cannot sign in with a password', cmd: '', ok: true },
      ]
      let asking = -1
      return sided(w, {
        nav: () => [{ head: state.host, items: [{ key: 'checks', label: 'Checks', icon: 'shield-check', note: String(checks.filter((c) => !c.ok).length || '') }] }],
        sel: () => 'checks',
        pick: () => {},
        title: () => {
          const n = checks.filter((c) => !c.ok).length
          return n ? `${n} to fix` : 'All good'
        },
        body: () =>
          `<div class="dk-checks">${checks
            .map((c, i) => `<div class="${c.ok ? 'ok' : ''}">${ico(c.ok ? 'circle-check' : 'alert-triangle')}<span>${c.name}${c.ok && c.cmd ? ' (fixed)' : ''}</span>${c.ok || asking === i ? '' : act('ask', String(i), 'Fix…')}</div>${asking === i ? `<div class="dk-ask"><p>This command will run:</p><code>${esc(c.cmd)}</code>${act('no', '', 'Cancel')}${act('run', String(i), 'Run', '', 'blue')}</div>` : ''}`)
            .join('')}</div>`,
        act: (a, i) => {
          asking = a === 'ask' ? Number(i) : -1
          if (a !== 'run') return
          checks[Number(i)]!.ok = true
          termPrint?.(`# ${checks[Number(i)]!.cmd}`)
        },
      })
    },
  }

  let typeDemo: (text: string) => Promise<void> = async () => {}

  function connect(host: string) {
    if (host === state.host) return
    state.host = host
    termPrint?.(`Connected to ${host} (sample)`)
    changed()
  }

  function apply() {
    const on = (name: string, v: boolean) => desk!.toggleAttribute(`data-${name}`, v)
    desk!.dataset.wall = String(prefs.wall)
    desk!.dataset.scheme = String(prefs.scheme)
    desk!.style.colorScheme = prefs.theme === 'auto' ? '' : String(prefs.theme)
    desk!.style.setProperty('--term-font', `${prefs.termFont}px`)
    desk!.style.setProperty('--edit-font', `${prefs.editFont}px`)
    desk!.style.setProperty('--caret', String(prefs.cursor))
    dock.style.setProperty('--tile', `${prefs.tile}px`)
    for (const k of ['blur', 'shadow', 'blobs', 'motion', 'wrap']) on(`no-${k}`, !prefs[k])
    dock.classList.toggle('clear', !!prefs.clear)
    dock.classList.toggle('hide', !!prefs.hide)
    desk!.querySelectorAll<HTMLElement>('[data-reading]').forEach((r) => (r.hidden = !prefs[r.dataset.reading!]))
    wins.get('files')?.view.draw?.()
  }

  /** The windows of the first screen. */
  function home() {
    launchpad(false)
    for (const w of [...wins.values()]) if (!['terminal', 'files', 'monitor'].includes(w.id)) close(w)
    const at: Record<string, Partial<Box>> = { files: { x: 380, y: 44 }, terminal: { x: 22, y: 50 }, monitor: { x: 300, y: 148 } }
    for (const [id, p] of Object.entries(at)) {
      const w = open(id, p, true)
      w.back = undefined
      w.el.classList.remove('full')
      w.box = { x: p.x!, y: p.y!, w: APPS[id]!.w, h: APPS[id]!.h }
      place(w)
    }
  }

  const shown = () => wrap.clientWidth > 0

  demo.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!shown()) return
      touched = true
      launchpad(false)
      if (b.dataset.tab === 'desktop') home()
      else open(b.dataset.tab!)
      sync()
    }),
  )
  for (const ev of ['pointerdown', 'keydown'])
    desk.addEventListener(ev, () => {
      if (!touched) {
        touched = true
        // What the demo had half typed goes away.
        const i = desk.querySelector<HTMLInputElement>('.dk-line input')
        if (i && document.activeElement !== i) i.value = ''
      }
    }, { capture: true })

  function clock() {
    $('[data-stat="clock"]').textContent = new Date().toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace(',', '')
    $('[data-stat="cpu"]').textContent = `${Math.round(last1(charts.cpu))}%`
    $('[data-stat="net"]').textContent = `${(last1(charts.net) / 11).toFixed(1)} MB/s`
    $('[data-stat="mem"]').textContent = `${Math.round(last1(charts.mem))}%`
  }

  apply()
  home()
  clock()
  desk.dataset.ready = ''

  // Runs only while someone can see it.
  let seen = false
  let demoed = false
  new IntersectionObserver(
    ([e]) => {
      seen = e!.isIntersecting
      if (!seen || demoed || calm()) return
      demoed = true
      setTimeout(() => void typeDemo('docker ps'), 1400)
    },
    { threshold: 0.3 },
  ).observe(wrap)
  setInterval(() => {
    if (!seen || document.hidden) return
    charts.cpu = [...charts.cpu.slice(1), step(last1(charts.cpu), 35, 12)]
    charts.mem = [...charts.mem.slice(1), step(last1(charts.mem), 34, 2)]
    charts.disk = [...charts.disk.slice(1), step(last1(charts.disk), 24, 14)]
    charts.net = [...charts.net.slice(1), step(last1(charts.net), 40, 18)]
    clock()
    for (const w of wins.values()) if (!w.min) w.view.tick?.()
  }, 1000)
}
