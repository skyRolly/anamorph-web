// These build-time SVGs keep the first paint and the unpinned story
// independent of canvas, JavaScript and the reference directory.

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

export function withStills(html: string) {
  return html.replace('<!-- mono -->', mono).replace('<!-- stereo -->', stereo)
}
