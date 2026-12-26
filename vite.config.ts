import { defineConfig } from 'vite'
import { release } from './src/release.ts'
import { withRelease } from './src/publication.ts'
import { withStills } from './src/stills.ts'

export default defineConfig({
  base: './',
  // Include the full-size inspection link in Vite's asset hashing, too.
  html: {
    additionalAssetSources: {
      a: { srcAttributes: ['href'], filter: ({ value }) => value.startsWith('/src/approved/') },
    },
  },
  plugins: [{
    name: 'anamorph-html',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => withStills(withRelease(html, release)),
    },
  }],
})
