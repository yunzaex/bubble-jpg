import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, loadSettings, saveSettings, serviceFilter, SETTINGS_KEY, validateSettings } from '../../src/features/settings/settings'
import { dateStampLayout, localDate } from '../../src/engine/dateStamp'

afterEach(() => vi.unstubAllGlobals())

describe('settings storage boundary', () => {
  it.each([undefined, null, false, [], 'bad', { filter: '__proto__', grain: '1', showDateStamp: 0, mirrorCamera: 'false', soundEnabled: null }])('restores defaults from %j', (input) => {
    expect(validateSettings(input)).toEqual(DEFAULT_SETTINGS)
  })
  it('recovers fields independently, clamps finite grain and always bypasses Original', () => {
    expect(validateSettings({ filter: 'daydream' })).toEqual({ ...DEFAULT_SETTINGS, filter: 'daydream', grain: 0.7 })
    expect(validateSettings({ filter: 'faded-memory', grain: NaN, showDateStamp: false })).toMatchObject({ grain: 0.75, showDateStamp: false })
    for (const [grain, expected] of [[-2, 0], [9, 1], [Infinity, 0.45], [0.37, 0.37]]) {
      expect(validateSettings({ grain }).grain).toBe(expected)
    }
    expect(validateSettings({ filter: 'original', grain: 0.9 }).grain).toBe(0)
  })
  it('tolerates missing, corrupt and blocked storage; persists only validated service fields', () => {
    const getItem = vi.fn().mockReturnValue(null)
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { getItem, setItem })
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
    getItem.mockReturnValue('{broken')
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
    getItem.mockReturnValue(JSON.stringify({ ...DEFAULT_SETTINGS, mirrorCamera: false, grain: 0.23 }))
    expect(loadSettings()).toMatchObject({ mirrorCamera: false, grain: 0.23 })
    saveSettings({ ...DEFAULT_SETTINGS, video: 'private', exposure: 99 } as typeof DEFAULT_SETTINGS)
    expect(setItem).toHaveBeenCalledWith(SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS))
    getItem.mockImplementation(() => { throw new Error('denied') })
    setItem.mockImplementation(() => { throw new Error('quota') })
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
    expect(() => saveSettings({ ...DEFAULT_SETTINGS })).not.toThrow()
  })
  it('takes service filters from the shared presets and keeps copies isolated from lab edits', () => {
    const filter = serviceFilter({ ...DEFAULT_SETTINGS, filter: 'daydream', grain: 0.31 })
    expect(filter.values).toMatchObject({ exposure: 0.25, grain: 0.31 })
    filter.values.exposure = 99
    expect(serviceFilter({ ...DEFAULT_SETTINGS, filter: 'daydream' }).values.exposure).toBe(0.25)
    expect(serviceFilter({ ...DEFAULT_SETTINGS, filter: 'original' }).values.grain).toBe(0)
  })
})

it('uses local calendar fields and CSS-pixel stamp placement at responsive widths', () => {
  expect(localDate(new Date(2026, 0, 2, 23, 59))).toBe('2026/01/02')
  expect(dateStampLayout(960, 640)).toEqual({ fontSize: 24, x: 936, y: 606 })
  expect(dateStampLayout(500, 640)).toEqual({ fontSize: 19, x: 488, y: 618 })
  expect(dateStampLayout(320, 480)).toEqual({ fontSize: 16, x: 308, y: 400 })
})
