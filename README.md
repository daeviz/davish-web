# davish-web

The website at [davish.app](https://davish.app): the landing page, the docs, the changelog and the blog of [Davish](https://github.com/2hjaito/davish). Static HTML built with Astro and Starlight, published on GitHub Pages.

It used to live in the app repo under `site/` and moved here so the site can grow on its own.

## What comes from elsewhere

The build fetches these, and they are edited where they live:

| What | From | Fetched by |
|---|---|---|
| Changelogs, screenshots, icons, the number of apps | [2hjaito/davish](https://github.com/2hjaito/davish) (`CHANGELOG*.md`, `assets/`, `frontend/src/apps`) | `scripts/app.mjs`, into `.app/` |
| Blog posts | [daeviz/blog-davish](https://github.com/daeviz/blog-davish) | `scripts/blog.mjs`, into `.blog/` (on CI only) |
| Latest release, stars, downloads | GitHub API, at build | `src/lib/` |

Everything else (pages, docs, translations) is in this repo.

## Run it

```bash
npm ci
npm run dev      # checks out .app/ the first time
npm run build    # into dist/
```

To build against your own copy of the app instead of a fresh checkout, link it: `ln -s ../../dangth/davish .app` (any path works). `APP_REF=some-branch` checks out another branch of the app. For the blog, link the posts the same way: `ln -s ../blog-davish .blog`.

Blog posts come from outside contributors and are served from davish.app, the origin the account pages share, so a post is Markdown and nothing more: raw HTML and `javascript:`/`data:` links are refused (`src/lib/blog-safe.mjs`, a Sätteri plugin that touches only files under `.blog/`), and an SVG with scripts, event handlers, embedded HTML or outside references stops the build (`scripts/blog-svg.mjs`). With `BLOG_STRICT=1`, which the blog repo's check sets, a post that breaks a rule fails the build with its file and line; on the site's own build it is defused instead (the HTML shows as text, the link goes nowhere), so one bad post cannot hold up a deploy.

## Account pages

The account pages, in every language, are the website's side of Davish's optional account: `/sign-in/`, `/register/`, `/forgot-password/`, `/account/`, `/account/devices/`, `/device/` (where the app's code is approved), and the pages the API's e-mails link to: `/verify-email/`, `/reset-password/`, `/link-account/`, `/delete-account/`. They are static HTML plus one script, `src/scripts/account.ts`, which calls [davish-api](https://github.com/daeviz/davish-api) from the browser and does what its `docs/WEB.md` asks. The session is an `httpOnly` cookie the API sets; changes carry the CSRF token from `/v1/me`. Links from e-mails, the app and the API open the English pages; a visitor whose browser prefers another of the site's languages is sent on to it. The account page shows a profile picture: GitHub's or Google's, or one uploaded straight from the browser to Cloudinary with fields the API signs (davish-api `docs/WEB.md`, "Profile picture"). Nothing about anyone's servers is shown here.

The API is `https://api.davish.app`, or `http://localhost:8080` under `npm run dev` (the API's default `WEB_URL` is this dev server); `PUBLIC_API_URL` overrides both. After the build, `scripts/csp.mjs` gives these pages a strict Content-Security-Policy that allows only this site's scripts, requests to the API and Cloudinary's upload endpoint, and pictures from Cloudinary, GitHub and Google.

## Deploy

`.github/workflows/site.yml` builds and publishes on every push to `main`, once a day, by hand, and on a `repository_dispatch`: `app-changed` from the app repo (after a release, so the download buttons point at the new files) or `blog-changed` from daeviz/blog-davish (after a post lands). Both are sent with a fine-grained token that has only "Contents: Read and write" on this repo, which can be one token used by both.

## License

GPL-3.0, like the app.
