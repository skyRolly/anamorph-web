type PublicURL = `https://${string}`
export const platforms = ['macOS', 'Windows', 'Linux'] as const
export type Platform = typeof platforms[number]
type Capture = {
  src: `/src/approved/${string}`
  alt: string
  width: number
  height: number
}

export interface Release {
  canonical?: PublicURL
  version: string | null
  downloads: Partial<Record<Platform, PublicURL>>
  links: Partial<Record<'Manual' | 'Support' | 'Privacy' | 'Legal', PublicURL>>
  captures: { simple?: Capture, advanced?: Capture } | null
  formats: { system: Platform, formats: string }[]
  formatsConfirmed: boolean
}

// Owner-approved public data only. No build discovery or runtime requests.
export const release: Release = {
  version: null,
  downloads: {},
  links: {},
  captures: null,
  formats: [
    { system: 'macOS', formats: 'VST3 / AU / Standalone' },
    { system: 'Windows', formats: 'VST3 / Standalone' },
    { system: 'Linux', formats: 'VST3 / Standalone' },
  ],
  formatsConfirmed: false,
}
