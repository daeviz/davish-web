// The light or dark button in the top bar (src/components/Nav.astro), wired
// here once, so no page with the bar can forget it. Base.astro defines
// __setTheme, before paint.
const w = window as unknown as { __setTheme?: (t: string) => void }
document
  .querySelector('.nav [data-theme-toggle]')
  ?.addEventListener('click', () => w.__setTheme?.(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'))
