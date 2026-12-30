// The language menu (src/components/Nav.astro) links to this page in each
// language by its path only. Switching language on the same page keeps what
// the path does not say: the query (a device code, an e-mail token, ?next=
// moved to the new language, a profile's ?name) and the section (#devices). A profile shown as /u/name
// goes to /<lang>/u/?name. A link to another page (a post's fallback to
// English, a page not written in that language) is left as it is.
const prefix = /^\/(?:vi|zh|ko|fr|ar|ru|ja)(?=\/)/
const bare = (path: string) => path.replace(prefix, '') || '/'

function carry(a: HTMLAnchorElement) {
  const target = new URL(a.dataset.href!, location.href)
  const here = bare(location.pathname)
  const there = bare(target.pathname)
  const profile = /^\/u\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(here)
  if (profile && there === '/u/') {
    target.search = `?${profile[1]}`
  } else if (here === there) {
    target.search = location.search
    // Where sign-in leads next is a page of this site: in the new language
    // too. Only then is the query rebuilt (a profile's "?name" has no "=").
    const q = new URLSearchParams(location.search)
    const next = q.get('next')
    if (next?.startsWith('/') && !next.startsWith('//')) {
      q.set('next', (prefix.exec(target.pathname)?.[0] ?? '') + bare(next))
      target.search = `?${q}`
    }
    target.hash = location.hash
  }
  a.href = target.pathname + target.search + target.hash
}

for (const a of document.querySelectorAll<HTMLAnchorElement>('.lang a[hreflang]')) {
  a.dataset.href = a.getAttribute('href') ?? '/'
  // Asked when the link is about to be used, since the hash and the query
  // change while the page is open.
  for (const ev of ['pointerdown', 'focus', 'click'] as const) a.addEventListener(ev, () => carry(a))
}
