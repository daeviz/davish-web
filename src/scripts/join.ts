// The join page (src/components/JoinPage.astro): reads the group invitation
// from the part of the address after "#", which the browser never sends,
// and shows who invites and into which group as the invitation says.
// Nothing is checked here and nothing is sent anywhere: Davish checks the
// signature when the person pastes the link. Text goes in with textContent.

interface Invite {
  group?: unknown
  person?: unknown
  ownerName?: unknown
  expires?: unknown
}

const prefix = 'DAVISH-ACCESS1:ginvite.'

function read(hash: string): Invite | null {
  const text = decodeURIComponent(hash.replace(/^#/, ''))
  if (!text.startsWith(prefix) || text.length > 8192) return null
  const [body] = text.slice(prefix.length).split('.')
  if (!body) return null
  try {
    const b64 = body.replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
    const v: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return v && typeof v === 'object' ? (v as Invite) : null
  } catch {
    return null
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 64) : '')

function show() {
  const root = document.querySelector<HTMLElement>('[data-join]')
  if (!root) return
  const part = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)
  const inv = read(location.hash)
  for (const name of ['ok', 'missing', 'expired']) part(name)?.setAttribute('hidden', '')
  if (!inv || !str(inv.group)) {
    part('missing')?.removeAttribute('hidden')
    return
  }
  if (typeof inv.expires === 'number' && inv.expires * 1000 < Date.now()) {
    part('expired')?.removeAttribute('hidden')
    return
  }
  part('owner')!.textContent = str(inv.ownerName) || '—'
  part('group')!.textContent = str(inv.group)
  part('person')!.textContent = str(inv.person) || '—'
  // Open in Davish: the same invitation behind davish://, which Davish
  // registers and reads into its Access app (it checks the signature).
  const open = root.querySelector<HTMLAnchorElement>('[data-open]')
  if (open) open.href = 'davish://join' + location.hash
  part('ok')?.removeAttribute('hidden')
}

show()
window.addEventListener('hashchange', show)

document.querySelector<HTMLButtonElement>('[data-copy]')?.addEventListener('click', async (e) => {
  const b = e.currentTarget as HTMLButtonElement
  try {
    await navigator.clipboard.writeText(location.href)
    b.textContent = b.dataset.done ?? b.textContent
  } catch {
    // The address bar still holds the link.
  }
})
