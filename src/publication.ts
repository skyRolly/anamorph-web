import { faApple, faWindows, faLinux } from '@fortawesome/free-brands-svg-icons'
import { initialPreset, presets, sources } from './demo/catalog.ts'
import { platforms, type Release } from './release.ts'

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function destination(href: string) {
  const url = new URL(href)
  if (!href.startsWith('https://') || url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Expected an approved HTTPS destination without credentials.')
  }
  return escape(url.href)
}

function link(label: string, href: string) {
  if (!label.trim()) throw new Error('Expected a link label.')
  return `<a draggable="false" href="${destination(href)}">${escape(label)}</a>`
}

const icons = { macOS: faApple, Windows: faWindows, Linux: faLinux }

function installers(urls: Release['downloads']) {
  const controls = platforms.map(platform => {
    const url = urls[platform]
    const href = url === undefined ? `#formats-${platform}` : destination(url)
    const label = url === undefined ? `${platform} formats` : `Download Anamorph for ${platform}`
    const [width, height, , , path] = icons[platform].icon
    return `<a class="installer" aria-label="${label}" href="${href}" draggable="false">
      <svg class="os" aria-hidden="true" width="22" height="22" viewBox="0 0 ${width} ${height}"><path d="${path}"/></svg>
      ${platform}
      <svg class="download-arrow" aria-hidden="true" width="19" height="22" viewBox="0 0 20 22">
        <path d="M10 1v14m-7-7 7 7 7-7M1 17v3h18v-3"/></svg>
    </a>`
  })
  return `<div class="platforms">${controls.join('')}</div>`
}

function transport(name: string) {
  const options = Object.entries(sources).map(([key, label]) => `<option value="${key}">${label}</option>`)
  return `<button type="button" class="play" aria-label="Play ${name}"></button>
    <label class="choice"><span class="sr-only">${name} source</span>
      <select class="source">${options.join('')}</select>
    </label>`
}

function presetButtons() {
  return presets.map((name, i) => `<label>
    <input type="radio" value="${i}" name="preset"${i === initialPreset ? ' checked' : ''}>
    <span>${name}</span>
  </label>`).join('')
}

function productViews(captures: Release['captures']) {
  const images = (['simple', 'advanced'] as const).flatMap(key => {
    const capture = captures?.[key]
    if (!capture) return []
    if (!capture.alt.trim() || !/^\/src\/approved\/[\w.-]+\.(png|webp|avif|jpe?g)$/i.test(capture.src)) {
      throw new Error('Each approved view needs a local capture and descriptive alt text.')
    }
    if (![capture.width, capture.height].every(n => Number.isSafeInteger(n) && n > 0)) {
      throw new Error('Each approved view needs its width and height in pixels.')
    }
    const label = key === 'simple' ? 'Simple' : 'Advanced'
    const src = escape(capture.src)
    return [{
      button: `<label><input type="radio" name="view" value="${key}" ${key === 'simple' ? 'checked' : ''}>${label}</label>`,
      image: `<a class="${key}" href="${src}" aria-label="Inspect the ${label} view at full size" draggable="false"><img src="${src}" width="${capture.width}" height="${capture.height}" loading="lazy" alt="${escape(capture.alt)}" draggable="false"></a>`,
    }]
  })
  if (!images.length) return ''
  const toggle = images.length === 2
    ? `<fieldset><legend class="sr-only">Plug-in view</legend>${images.map(i => i.button).join('')}</fieldset>`
    : ''
  return `<section aria-label="Anamorph interface" class="captures">${toggle}${images.map(i => i.image).join('')}</section>`
}

// Insert confirmed material into the HTML before Vite resolves assets.
// All links and any approved images also work without client-side JS.
export function withRelease(html: string, data: Release) {
  const canonical = data.canonical ? `<link rel="canonical" href="${destination(data.canonical)}">` : ''
  const version = data.version ? `<span>${escape(data.version)}</span>` : ''
  const links = Object.entries(data.links).map(([label, href]) => link(label, href)).join('')
  const formats = data.formats.map(({ system, formats }) =>
    `<div id="formats-${escape(system)}" tabindex="-1"><dt>${escape(system)}</dt><dd>${escape(formats)}</dd></div>`).join('')
  const options = presets.map((name, i) =>
    `<option value="${i}"${i === initialPreset ? ' selected' : ''}>${name}</option>`)
  return html
    .replace('<!-- canonical -->', () => canonical)
    .replace('<!-- bands-player -->', () => transport('multiband'))
    .replace('<!-- scope-player -->', () => transport('vectorscope'))
    .replace('<!-- compare-player -->', () => transport('comparison'))
    .replace('<!-- scope-presets -->', () => options.join(''))
    .replace('<!-- presets -->', presetButtons)
    .replace('<!-- downloads -->', () => installers(data.downloads))
    .replace('<!-- version -->', () => version)
    .replace('<!-- links -->', () => links)
    .replace('<!-- platform-link -->', platforms.some(p => data.downloads[p]) ? 'Downloads' : 'Platforms')
    .replace('<!-- captures -->', () => productViews(data.captures))
    .replace('<!-- formats-title -->', 'Formats')
    .replace('<!-- formats -->', () => formats)
}
