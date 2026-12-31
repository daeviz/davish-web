// The apps of the hero's desktop: their names and window sizes, in the
// desk's own px (W x H; the page scales it to fit).
export const W = 860
export const H = 560

export interface AppInfo {
  title: string
  w: number
  h: number
}

export const APPS: Record<string, AppInfo> = {
  launchpad: { title: 'Launchpad', w: 0, h: 0 },
  terminal: { title: 'Terminal', w: 460, h: 280 },
  files: { title: 'Files', w: 460, h: 290 },
  monitor: { title: 'Monitor', w: 480, h: 330 },
  services: { title: 'Services', w: 590, h: 310 },
  docker: { title: 'Docker', w: 600, h: 350 },
  logs: { title: 'Logs', w: 560, h: 300 },
  editor: { title: 'Editor', w: 540, h: 330 },
  settings: { title: 'Settings', w: 600, h: 400 },
  git: { title: 'Git', w: 600, h: 350 },
  database: { title: 'Database', w: 600, h: 340 },
  servers: { title: 'All servers', w: 580, h: 330 },
  security: { title: 'Security', w: 580, h: 350 },
}

/** Kept in the Dock, as in the app; the others join it while open. */
export const PINNED = ['terminal', 'files', 'monitor', 'services', 'docker', 'logs', 'editor', 'settings', 'git']
