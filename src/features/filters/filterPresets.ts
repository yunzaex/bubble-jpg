export const filterPresets = {
  'night-flash': {
    name: 'Night Flash',
    values: { exposure: 0.3, contrast: 1.25, saturation: 0.9, temperature: -0.15,
      blackPoint: -0.06, highlights: 0.1, curve: 0.09, vignette: 0.16, grain: 0.45 },
  },
  daydream: {
    name: 'Daydream',
    values: { exposure: 0.25, contrast: 0.9, saturation: 0.95, temperature: 0,
      blackPoint: 0.07, highlights: 0.07, curve: 0, vignette: 0.04, grain: 0.7 },
  },
  'faded-memory': {
    name: 'Faded Memory',
    values: { exposure: -0.05, contrast: 0.88, saturation: 0.8, temperature: -0.3,
      blackPoint: -0.07, highlights: 0.2, curve: -0.09, vignette: 0.09, grain: 0.75 },
  },
  original: {
    name: 'Original',
    values: { exposure: 0, contrast: 1, saturation: 1, temperature: 0,
      blackPoint: 0, highlights: 0, curve: 0, vignette: 0, grain: 0 },
  },
}

export type FilterId = keyof typeof filterPresets
export type FilterParameters = (typeof filterPresets)[FilterId]['values']
export type FilterSettings = { preset: FilterId; values: FilterParameters }

export function createFilterSettings(preset: FilterId = 'night-flash'): FilterSettings {
  return { preset, values: { ...filterPresets[preset].values } }
}

export const filterControls = {
  exposure: { label: 'Exposure (EV)', min: -0.75, max: 0.75, step: 0.01 },
  contrast: { label: 'Contrast', min: 0.65, max: 1.5, step: 0.01 },
  saturation: { label: 'Saturation', min: 0, max: 1.4, step: 0.01 },
  temperature: { label: 'Temperature', min: -0.6, max: 0.6, step: 0.01 },
  blackPoint: { label: 'Black point', min: -0.12, max: 0.16, step: 0.005 },
  highlights: { label: 'Highlights', min: -0.35, max: 0.35, step: 0.01 },
  curve: { label: 'Tone curve', min: -0.35, max: 0.35, step: 0.01 },
  vignette: { label: 'Vignette', min: 0, max: 0.35, step: 0.01 },
  grain: { label: 'Grain', min: 0, max: 1, step: 0.01 },
} satisfies Record<keyof FilterParameters, { label: string; min: number; max: number; step: number }>
