// After the build: a strict Content-Security-Policy for the account pages
// (src/components/AccountPage.astro), the only pages that talk to the API.
// GitHub Pages cannot send headers, so it goes in a <meta> tag, which
// browsers honour for everything except frame-ancestors (the page's script
// refuses to run inside a frame instead).
//
// Scripts and styles may come from this site only; the few inline ones the
// build writes (the theme switch before paint) are allowed by their hash, so
// any other inline script, injected or not, is refused. Requests may go to
// the API, and to Cloudinary to upload a profile picture.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const api = process.env.PUBLIC_API_URL ?? 'https://api.davish.app'
const views = [
  'sign-in',
  'register',
  'forgot-password',
  'reset-password',
  'verify-email',
  'link-account',
  'delete-account',
  'account',
  'account/devices',
  'device',
  // A public profile: it reads the API, and shows pictures from Cloudinary.
  'u',
  // A Davish Access group invitation: it reads the link's # part only.
  'join',
]
const langs = ['', 'vi/', 'zh/', 'ko/', 'fr/', 'ar/', 'ru/', 'ja/']

const hash = (body) => `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`
const inline = (html, tag) =>
  [...html.matchAll(new RegExp(`<${tag}(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => hash(m[1]))

let done = 0
for (const lang of langs) {
  for (const view of views) {
    const file = `dist/${lang}${view}/index.html`
    if (!existsSync(file)) throw new Error(`csp: ${file} is missing`)
    const html = readFileSync(file, 'utf8')
    if (/\son[a-z]+=|style="/.test(html)) throw new Error(`csp: ${file} has an inline handler or style attribute`)
    const policy = [
      "default-src 'none'",
      `script-src 'self' ${inline(html, 'script').join(' ')}`,
      `style-src 'self' ${inline(html, 'style').join(' ')}`,
      // Profile pictures: uploaded ones at Cloudinary, or GitHub's or Google's.
      "img-src 'self' data: https://res.cloudinary.com https://avatars.githubusercontent.com https://*.googleusercontent.com",
      "font-src 'self'",
      // The API, and Cloudinary for the one upload of a picture.
      `connect-src ${api} https://api.cloudinary.com`,
      "base-uri 'none'",
      "form-action 'none'",
      "object-src 'none'",
    ].join('; ')
    const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}">`
    // First in <head>, so it covers everything after it.
    writeFileSync(file, html.replace(/<head>/, `<head>${meta}`))
    done++
  }
}
console.log(`csp: ${done} account pages`)
