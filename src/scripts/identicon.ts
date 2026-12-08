const SVG = 'http://www.w3.org/2000/svg'

/**
 * The default picture, in the manner of GitHub's: a 5 by 5 pattern, mirrored
 * left to right, in one colour, all drawn from the SHA-256 of the account's
 * id, so it is the same on every visit and different for each account. It
 * says nothing about the person (not even a letter of the address).
 */
export async function drawIdenticon(box: HTMLElement, seed: string) {
  drawFromHash(box, new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed))))
}

/**
 * The same picture from the hash already made: a public profile gets the
 * SHA-256 of the id (in hex) from the API, never the id, and draws from it
 * the picture the account page draws from the id.
 */
export function drawIdenticonHex(box: HTMLElement, hex: string) {
  if (!/^[0-9a-f]{64}$/.test(hex)) return false
  drawFromHash(box, new Uint8Array(hex.match(/../g)!.map((b) => parseInt(b, 16))))
  return true
}

function drawFromHash(box: HTMLElement, h: Uint8Array) {
  const hue = ((h[0]! << 8) | h[1]!) % 360
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '-0.75 -0.75 6.5 6.5')
  svg.setAttribute('shape-rendering', 'crispEdges')
  const cell = (x: number, y: number, w: number, fill: string) => {
    const r = document.createElementNS(SVG, 'rect')
    r.setAttribute('x', String(x))
    r.setAttribute('y', String(y))
    r.setAttribute('width', String(w))
    r.setAttribute('height', String(w))
    r.setAttribute('fill', fill)
    svg.append(r)
  }
  // The backdrop's lightness follows the theme (global.css, .identicon-bg).
  cell(-1, -1, 8, `hsl(${hue} 45% 92%)`)
  svg.lastElementChild!.setAttribute('class', 'identicon-bg')
  svg.style.setProperty('--ident-h', String(hue))
  const ink = `hsl(${hue} 58% 52%)`
  let on = 0
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 3; x++) {
      // One bit per cell of the left half and the middle column.
      const bit = y * 3 + x
      if (!((h[2 + (bit >> 3)]! >> (bit & 7)) & 1)) continue
      on++
      for (const cx of x === 2 ? [2] : [x, 4 - x]) cell(cx, y, 1, ink)
    }
  }
  // An empty pattern would look like a missing picture: fill the middle.
  if (on === 0) cell(1, 1, 3, ink)
  box.replaceChildren(svg)
}
