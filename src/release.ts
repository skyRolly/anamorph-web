type PublicURL = `https://${string}`
export const platforms = ['macOS', 'Windows', 'Linux'] as const
export type Platform = typeof platforms[number]
type Capture = {
  src: `/src/approved/${string}`
  alt: string
}

export interface Release {
  version: string | null
  downloads: Partial<Record<Platform, PublicURL>>
  links: Partial<Record<'Manual' | 'Support' | 'Privacy' | 'Legal', PublicURL>>
  captures: { simple?: Capture, advanced?: Capture } | null
  audio: { dry: string, wet: string } | null
  formats: { system: string, formats: string }[]
  formatNote: string | null
  formatsConfirmed: boolean
}

// Owner-approved public data only. No build discovery or runtime requests.
export const release: Release = {
  version: null,
  downloads: {},
  links: {},
  captures: null,
  audio: null,
  formats: [
    { system: 'macOS', formats: 'VST3 / AU / Standalone' },
    { system: 'Windows', formats: 'VST3 / Standalone' },
    { system: 'Linux', formats: 'VST3 / portable Standalone' },
  ],
  formatNote: 'The Linux installer handles VST3 only.',
  formatsConfirmed: false,
}
