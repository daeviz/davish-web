// Blog posts come from outside contributors (daeviz/blog-davish, ADR 0036),
// and they are served from davish.app, the origin the account pages share
// with the API's CORS. A script in a post could therefore act for whoever is
// signed in. So a post is Markdown and nothing more:
//
// - raw HTML (<script>, <img onerror>, <iframe>, any tag) is not allowed;
// - a link or picture must go to http(s), mailto, a path or an anchor, never
//   javascript: or data:.
//
// With BLOG_STRICT=1 (the blog repo's own check) a post that breaks a rule
// fails the build, naming the file and line, so the author fixes it. On the
// site's build it is defused instead: the HTML shows as text and the link
// goes nowhere, so one bad post cannot stop davish.app from deploying, and
// still cannot run. Only files under .blog/ are touched; the docs are ours.

import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const strict = () => process.env.BLOG_STRICT === '1'

/** A link target that cannot run anything when followed. */
export function safeUrl(url) {
  const u = String(url ?? '').trim()
  if (u === '' || u.startsWith('#') || u.startsWith('/') || u.startsWith('./') || u.startsWith('../')) return true
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(u.replace(/[\u0000- ]/g, ''))
  if (!scheme) return true // a relative path such as picture.png
  return ['http', 'https', 'mailto'].includes(scheme[1].toLowerCase())
}

// .blog may be a link to a working copy of the blog (scripts/blog.mjs), so
// its real path counts too.
const blogRoot = existsSync('.blog') ? realpathSync('.blog').replaceAll('\\', '/') + '/' : null

/** Whether a file is one of the blog's posts. */
export function fromBlog(path) {
  const p = String(path ?? '').replaceAll('\\', '/')
  return p.includes('/.blog/') || (blogRoot !== null && p.startsWith(blogRoot))
}

/**
 * The Sätteri mdast plugin (Astro's Markdown processor): for a blog post it
 * checks the tree, or defuses it; for anything else it stays out.
 */
export function blogSafe(ctx) {
  const path = ctx.fileURL ? fileURLToPath(ctx.fileURL) : ''
  if (!fromBlog(path)) return null
  const problems = []
  // Positions count from after the front matter; the author wants the line
  // in the file, so look the snippet up there.
  const lines = existsSync(path) ? readFileSync(path, 'utf8').split('\n') : []
  const lineOf = (node, snippet) => {
    const at = snippet ? lines.findIndex((l) => l.includes(snippet)) : -1
    return at >= 0 ? at + 1 : (node.position?.start?.line ?? '?')
  }
  const note = (node, text, snippet) => problems.push(`line ${lineOf(node, snippet)}: ${text}`)
  const checkUrl = (node, c) => {
    if (safeUrl(node.url)) return
    note(node, `${node.type} to ${JSON.stringify(String(node.url).slice(0, 40))} is not allowed; use http(s), mailto or a path`, String(node.url).slice(0, 30))
    c.setField(node, 'url', '#')
  }
  return {
    name: 'davish-blog-safe',
    options: { position: true },
    html(node, c) {
      note(node, `raw HTML is not allowed in a post (${JSON.stringify(node.value.slice(0, 40))})`, node.value.split('\n')[0].slice(0, 30))
      c.replaceNode(node, { type: 'text', value: node.value })
    },
    link: checkUrl,
    image: checkUrl,
    definition: checkUrl,
    after() {
      if (problems.length === 0) return
      const where = path.replaceAll('\\', '/').replace(blogRoot ?? '\u0000', '').replace(/^.*\/\.blog\//, '')
      const text = `${where}:\n  ${problems.join('\n  ')}`
      if (strict()) throw new Error(`blog post breaks the rules\n${text}`)
      console.warn(`blog: defused ${problems.length} problem(s) in ${text}`)
    },
  }
}
