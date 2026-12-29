// The small screens' menu in the top bar (src/components/Nav.astro). It is a
// <details>, so it opens without this; here it also closes: on a link (one
// may lead to a section of this same page), on a tap outside and on Escape.
const menu = document.querySelector<HTMLDetailsElement>('[data-nav-more]')
if (menu) {
  const close = () => (menu.open = false)
  document.addEventListener('click', (e) => {
    const at = e.target as Element
    if (!menu.contains(at) || at.closest('a')) close()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.open) return
    close()
    menu.querySelector('summary')?.focus()
  })
}
