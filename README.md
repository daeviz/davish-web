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

## Deploy

`.github/workflows/site.yml` builds and publishes on every push to `main`, once a day, by hand, and when the app repo sends a `repository_dispatch` of type `app-changed` (after a release, so the download buttons point at the new files).

## License

GPL-3.0, like the app.
