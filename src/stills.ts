// These build-time SVGs keep the first paint and the unpinned story
// independent of canvas, JavaScript and the reference directory.
import { b0, type Rim } from './geometry.ts'
import { example } from './study.ts'

function svg(viewBox: string, content: string) {
  return `<svg class="still" aria-hidden="true" viewBox="${viewBox}" fill="none">${content}</svg>`
}

function horizon(id: string, r: number, stops: string) {
  // A radial mask limits the glow to the rim. Its diagonal gradient
  // illuminates the upper right and returns more softly at lower left.
  const extent = r * 1.28
  return `<defs>
    <radialGradient id="${id}-falloff">${[
      [0.48, 0], [0.662, 0.03], [0.74, 0.12], [0.77, 0.25], [0.78125, 0.57],
      [0.793, 0.22], [0.83, 0.09], [0.91, 0.024], [1, 0],
    ].map(([at, strength]) => `<stop offset="${at}" stop-color="white" stop-opacity="${strength}"/>`).join('')}</radialGradient>
    <linearGradient id="${id}-light" x1="15%" y1="85%" x2="85%" y2="15%">${stops}</linearGradient>
    <mask id="${id}-mask"><circle r="${extent}" fill="url(#${id}-falloff)"/></mask>
    <g id="${id}">
      <circle r="${extent}" fill="url(#${id}-light)" mask="url(#${id}-mask)"/>
      <circle r="${r}" stroke="url(#${id}-light)" stroke-width="5" opacity=".15"/>
      <circle r="${r}" stroke="url(#${id}-light)" stroke-width="1.45"/>
    </g>
  </defs>`
}

const mono = svg('-335 -335 670 670', horizon('one', 335,
  `<stop stop-color="#99e0f6"/><stop offset=".07" stop-color="#40627c"/>
   <stop offset=".27" stop-color="#172638"/><stop offset=".56" stop-color="#182c3d"/>
   <stop offset=".87" stop-color="#367397"/><stop offset=".98" stop-color="#86d8ff"/>
   <stop offset="1" stop-color="#e3fcff"/>`) + '<use href="#one"/>')

const stereo = svg('-407 -297 814 594', horizon('two', 297,
  `<stop stop-color="#5b8aa6"/><stop offset=".24" stop-color="#3c6179"/>
   <stop offset=".56" stop-color="#446c81"/><stop offset=".87" stop-color="#84c8e9"/>
   <stop offset="1" stop-color="#adddff"/>`) +
   '<use x="-110" href="#two"/><use x="-110" href="#two" transform="rotate(180)"/>')

function d(p: Rim) {
  return `M${p[0]} C${p.slice(1, 4).join(' ')} C${p.slice(4).join(' ')}`
}

const mark = svg('0 0 1024 1024',
  `<defs>
    <linearGradient id="arc" x2="0" y2="1">
      <stop stop-color="#0b1826" stop-opacity="0"/><stop offset=".25" stop-color="#88daff"/>
      <stop offset=".5" stop-color="#fff"/><stop offset=".75" stop-color="#88daff"/>
      <stop offset="1" stop-color="#0b1826" stop-opacity="0"/>
    </linearGradient>
    <path id="mark" d="${d(b0.left)}${d(b0.right)}" stroke="url(#arc)"/>
    <radialGradient id="source">
      <stop stop-color="white"/><stop offset=".18" stop-color="#7fe4ff" stop-opacity=".67"/>
      <stop offset="1" stop-color="#35bdff" stop-opacity="0"/>
    </radialGradient>
  </defs>` + [92, 58, 35, 21, 13, 8, 5, 2.4].map((width, i) =>
    `<use href="#mark" stroke-width="${width}" opacity="${[0.018, 0.025, 0.04, 0.05, 0.08, 0.1, 0.2, 1][i]}"/>`).join('') +
  `<g transform="translate(${b0.flare.join(' ')})" fill="url(#source)">
    <ellipse rx="161" ry="89" opacity=".64"/><ellipse rx="225" ry="4"/><circle r="14"/>
  </g>`)

function staticScope() {
  // Subsample the entire stereo example for a compact, silent still.
  const points = example().filter((_, i) => i % 5 === 0)
    .map(([x, y]) => `M${Math.round(x * 200)} ${Math.round(y * 200)}h0`).join('')
  return svg('-225 -225 450 450', `<defs>
    <linearGradient id="signal">
      <stop stop-color="#35d0c0"/><stop offset=".5" stop-color="#5aa6ff"/><stop offset="1" stop-color="#35d0c0"/>
    </linearGradient>
    </defs>
    <g stroke="#243c58">
      <circle r="200"/><circle r="132"/><circle r="66"/>
      <path d="M0 -200V200M-200 0H200M-141 -141L141 141M141 -141L-141 141"/>
    </g>
    <g fill="#aabfcd" font-size="15" text-anchor="middle">
      <text y="-212">M</text><text x="-155" y="-151">L</text><text x="155" y="-151">R</text>
    </g>
    <path d="${points}" stroke="url(#signal)" stroke-linecap="round" stroke-width="1.85" opacity=".8"/>`)
}

export function withStills(html: string) {
  return html.replace('<!-- mono -->', mono).replace('<!-- stereo -->', stereo)
    .replace('<!-- mark -->', mark).replace('<!-- field -->', staticScope())
}
