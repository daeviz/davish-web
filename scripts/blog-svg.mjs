// Before the build: every SVG in the blog's posts must be a plain picture.
// An SVG is served as a file on davish.app, and one opened directly runs its
// scripts there, on the origin the account pages share (src/lib/blog-safe.mjs
// says why that matters). So scripts, event handlers, embedded HTML,
// javascript: links, references to other sites and DTD entities stop the
// build, in the blog's check and on the site alike: an SVG cannot be defused
// the way Markdown can, and a picture is not worth the risk.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = '.blog/posts'

const rules = [
  [/<script\b/i, 'a <script> element'],
  [/\son[a-z]+\s*=/i, 'an event handler attribute (on…=)'],
  [/<foreignObject\b/i, 'a <foreignObject> (HTML inside the SVG)'],
  [/<(iframe|embed|object|audio|video|animate|set|handler|listener)\b/i, 'an element that loads or runs something'],
  [/(href|src)\s*=\s*["']?\s*(javascript|data|vbscript):/i, 'a javascript:, data: or vbscript: link'],
  [/(href|src)\s*=\s*["']?\s*(https?:)?\/\//i, 'a reference to another site'],
  [/<!ENTITY\b/i, 'a DTD entity'],
  [/url\(\s*["']?\s*(https?:)?\/\//i, 'a CSS url() to another site'],
  [/@import\b/i, 'a CSS @import'],
]

function* svgs(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* svgs(p)
    else if (/\.svg$/i.test(name)) yield p
  }
}

const problems = []
let n = 0
if (existsSync(root)) {
  for (const file of svgs(root)) {
    n++
    const text = readFileSync(file, 'utf8')
    for (const [re, what] of rules) if (re.test(text)) problems.push(`${relative(root, file)}: ${what}`)
  }
}
if (problems.length) {
  console.error(`blog: unsafe SVG, not built:\n  ${problems.join('\n  ')}`)
  process.exit(1)
}
console.log(`blog: ${n} SVG checked`)
