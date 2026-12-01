import { createFilterSettings, filterPresets } from '../filters/filterPresets'
import type { FilterId } from '../filters/filterPresets'

export interface CameraSettings {
  filter: FilterId
  grain: number
  showDateStamp: boolean
  mirrorCamera: boolean
  soundEnabled: boolean
}

export const SETTINGS_KEY = 'bubble-jpg-settings-v1'
export const DEFAULT_SETTINGS: Readonly<CameraSettings> = Object.freeze({
  filter: 'night-flash', grain: filterPresets['night-flash'].values.grain,
  showDateStamp: true, mirrorCamera: true, soundEnabled: true,
})

export function validateSettings(value: unknown): CameraSettings {
  const input = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const filter = typeof input.filter === 'string' && Object.hasOwn(filterPresets, input.filter)
    ? input.filter as FilterId : DEFAULT_SETTINGS.filter
  return {
    filter,
    grain: filter === 'original' ? 0 : typeof input.grain === 'number' && Number.isFinite(input.grain)
      ? Math.max(0, Math.min(1, input.grain)) : filterPresets[filter].values.grain,
    showDateStamp: typeof input.showDateStamp === 'boolean' ? input.showDateStamp : DEFAULT_SETTINGS.showDateStamp,
    mirrorCamera: typeof input.mirrorCamera === 'boolean' ? input.mirrorCamera : DEFAULT_SETTINGS.mirrorCamera,
    soundEnabled: typeof input.soundEnabled === 'boolean' ? input.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
  }
}

export function loadSettings(): CameraSettings {
  try {
    return validateSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null'))
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: CameraSettings) {
  try {
    // Whitelist and validate: never persist lab parameters or runtime camera data.
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(validateSettings(settings)))
  } catch {
    // Blocked storage still allows settings for the current visit.
  }
}

export function serviceFilter(settings: CameraSettings) {
  const filter = createFilterSettings(settings.filter)
  filter.values.grain = settings.filter === 'original' ? 0 : settings.grain
  return filter
}
