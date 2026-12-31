// The Dock's magnify and the windows' genie, the same maths as the app
// (frontend/src/lib/shell/magnify.ts and lib/wm/genie.ts).
export const MAX_SCALE = 1.2
export const MAX_LIFT = 8
const REACH = 2
const SMOOTH_MS = 70

/** Scale of a tile whose resting center is `d` px from the pointer. */
export function magnify(d: number, step: number): number {
  const reach = REACH * step
  const a = Math.abs(d)
  return a >= reach ? 1 : 1 + ((MAX_SCALE - 1) * (Math.cos((Math.PI * a) / reach) + 1)) / 2
}

export function approach(current: number, target: number, dt: number): number {
  const next = target + (current - target) * Math.exp(-dt / SMOOTH_MS)
  return Math.abs(next - target) < 0.0005 ? target : next
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (v: number) => v * v * (3 - 2 * v)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** The window at progress p, from 0 (as it is) to 1 (all of it in the tile). */
function genieFrame(win: Box, tile: Box, p: number): Keyframe {
  const pour = smooth(clamp(p / 0.45))
  const slide = smooth(clamp((p - 0.3) / 0.7))
  const top = lerp(win.y, tile.y, slide)
  const bottom = lerp(win.y + win.h, tile.y + tile.h, pour)
  const height = Math.max(bottom - top, 0.5)
  const l = tile.x - win.x
  const r = l + tile.w
  const left: string[] = []
  const right: string[] = []
  for (let i = 0; i <= 12; i++) {
    const v = i / 12
    const bend = smooth(v)
    const y = (v * 100).toFixed(2)
    left.push(`${lerp(lerp(0, l, slide), lerp(0, l, pour), bend).toFixed(2)}px ${y}%`)
    right.push(`${lerp(lerp(win.w, r, slide), lerp(win.w, r, pour), bend).toFixed(2)}px ${y}%`)
  }
  return {
    transformOrigin: '0 0',
    transform: `translateY(${(top - win.y).toFixed(2)}px) scaleY(${(height / win.h).toFixed(4)})`,
    clipPath: `polygon(${[...left, ...right.reverse()].join(', ')})`,
    opacity: 1 - smooth(clamp((p - 0.8) / 0.2)),
  }
}

export const genie = (win: Box, tile: Box): Keyframe[] =>
  Array.from({ length: 25 }, (_, i) => genieFrame(win, tile, i / 24))
