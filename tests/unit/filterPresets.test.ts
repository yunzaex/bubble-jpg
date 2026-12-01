import { expect, it } from 'vitest'
import { createFilterSettings } from '../../src/features/filters/filterPresets'
import type { FilterId, FilterParameters } from '../../src/features/filters/filterPresets'

const confirmed: Record<FilterId, FilterParameters> = {
  'night-flash': { exposure: 0.3, contrast: 1.25, saturation: 0.9, temperature: -0.15,
    blackPoint: -0.06, highlights: 0.1, curve: 0.09, vignette: 0.16, grain: 0.45 },
  daydream: { exposure: 0.25, contrast: 0.9, saturation: 0.95, temperature: 0,
    blackPoint: 0.07, highlights: 0.07, curve: 0, vignette: 0.04, grain: 0.7 },
  'faded-memory': { exposure: -0.05, contrast: 0.88, saturation: 0.8, temperature: -0.3,
    blackPoint: -0.07, highlights: 0.2, curve: -0.09, vignette: 0.09, grain: 0.75 },
  original: { exposure: 0, contrast: 1, saturation: 1, temperature: 0,
    blackPoint: 0, highlights: 0, curve: 0, vignette: 0, grain: 0 },
}

it.each(Object.keys(confirmed) as FilterId[])('uses the confirmed values for %s', (preset) => {
  expect(createFilterSettings(preset)).toEqual({ preset, values: confirmed[preset] })
})

it('starts with Night Flash and gives each selection an independent copy to tune', () => {
  const settings = createFilterSettings()
  expect(settings).toEqual({ preset: 'night-flash', values: confirmed['night-flash'] })
  settings.values.grain = 0
  expect(createFilterSettings().values.grain).toBe(0.45)
})
