// A post's author (src/components/BlogPost.astro): from the GitHub id in the
// post's header, the API finds the Davish profile linked to that GitHub
// account, and the byline shows its name and picture and links to it. With
// no such public profile the header's name stays, as plain text.
// Everything from the API goes on the page as text or a checked attribute.
import { drawIdenticonHex } from './identicon'
import { API } from './signed-in'

interface Author {
  username: string
  name: string
  avatar_url: string
  identicon: string
}

const el = document.querySelector<HTMLAnchorElement>('[data-author]')

async function start(a: HTMLAnchorElement) {
  const id = a.dataset.author ?? ''
  if (!/^[1-9][0-9]{0,18}$/.test(id)) return
  let p: Author
  try {
    const res = await fetch(`${API}/v1/users/by-github/${id}`)
    if (!res.ok) return
    p = (await res.json()) as Author
  } catch {
    return
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.username ?? '')) return
  a.href = `${a.dataset.base ?? '/'}u/?${encodeURIComponent(p.username)}`
  a.querySelector<HTMLElement>('[data-author-name]')!.textContent = p.name || `@${p.username}`
  const img = a.querySelector<HTMLImageElement>('[data-author-img]')!
  if (/^https:\/\//.test(p.avatar_url ?? '')) {
    img.src = p.avatar_url
    img.hidden = false
    a.querySelector<HTMLElement>('.author-pic')!.hidden = false
  } else if (drawIdenticonHex(a.querySelector<HTMLElement>('[data-author-identicon]')!, p.identicon ?? '')) {
    a.querySelector<HTMLElement>('.author-pic')!.hidden = false
  }
}

if (el) void start(el)
