import { expect, it } from 'vitest'
import { DiagnosticSession } from '../../src/features/diagnostics/diagnosticSession'

it('keeps the marked interval after the rolling buffer moves on', () => {
  let now = 100
  const log = new DiagnosticSession(() => now)
  log.start()
  function event(offset: number) {
    now = 100 + offset
    log.report('tracking', { action: 'started' })
  }
  event(14_000)
  event(15_000)
  event(24_000)
  now = 25_100
  log.mark()
  event(35_000)
  event(36_000)
  event(60_000)
  log.stop()

  const report = log.exportLog()
  expect(report.markers).toMatchObject([{ atMs: 25_000, fromMs: 15_000, untilMs: 35_000, capturedThroughMs: 35_000 }])
  expect(report.events.filter(({ type }) => type === 'tracking').map(({ atMs }) => atMs)).toEqual([15_000, 24_000, 35_000, 60_000])
  expect(report.events.filter(({ type }) => type === 'marker')).toHaveLength(1)
})

it('makes overlapping marks share records and preserves the capture boundary on stop', () => {
  let now = 0
  const log = new DiagnosticSession(() => now)
  log.start()
  now = 3_000
  log.mark()
  now = 4_000
  log.mark()
  now = 5_000
  log.stop()
  now = 7_000
  log.start()
  now = 45_000
  log.report('tracking', { action: 'started' })

  const report = log.exportLog()
  expect(report.markers.map(({ capturedThroughMs }) => capturedThroughMs)).toEqual([5_000, 5_000])
  expect(report.events.filter(({ type }) => type === 'marker')).toHaveLength(2)
  expect(report.events.filter(({ type, atMs }) => type === 'recording' && atMs === 0)).toHaveLength(1)
})

it('keeps live reasons while stopped and clears all saved markers and records on reset', () => {
  let now = 25_000
  const log = new DiagnosticSession(() => now)
  log.report('film', { drawn: false, reason: 'hand_missing', source: 'missing', outline: null })
  expect(log.film?.reason).toBe('hand_missing')
  expect(log.hasLog).toBe(false)
  log.start()
  log.mark()
  now += 1_000
  log.reset()
  expect(log.exportLog()).toMatchObject({
    recording: true, markers: [], events: [{ atMs: 0, seq: 1, type: 'recording' }],
  })
  log.stop()
  log.reset()
  expect(log.hasLog).toBe(false)
})
