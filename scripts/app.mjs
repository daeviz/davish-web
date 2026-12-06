// The site shows parts of the app repo, 2hjaito/davish: its changelogs,
// the screenshots and icons in assets/, and the number of apps in
// frontend/src/apps. They live there, written once, so the build checks
// out only those paths into .app/ (a shallow, sparse clone).
//
// .app/ is left as it is if it exists, so a local build can use a working
// copy of the app instead: `ln -s ../../dangth/davish .app`. Set APP_REF to
// build against another branch or tag of the app.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const dir = '.app'
const repo = process.env.APP_REPO ?? 'https://github.com/2hjaito/davish.git'
const ref = process.env.APP_REF ?? 'main'
const paths = ['/CHANGELOG.md', '/CHANGELOG.en.md', '/assets/', '/frontend/src/apps/']

if (!existsSync(dir)) {
  const git = (...args) => execFileSync('git', args, { stdio: 'inherit' })
  git('clone', '--depth', '1', '--branch', ref, '--filter=blob:none', '--no-checkout', repo, dir)
  git('-C', dir, 'sparse-checkout', 'set', '--no-cone', ...paths)
  git('-C', dir, 'checkout', ref)
}
