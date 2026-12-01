import { describe, expect, it } from 'vitest'
import { coverFrame, mirrorLandmark } from '../../src/features/camera/coordinates'

describe('camera cover and mirror', () => {
  it('uses the same centered crop for the portrait preview and landmarks', () => {
    const frame = coverFrame(1280, 720, 400, 800)

    expect(frame.height).toBe(800)
    expect(frame.x + frame.width / 2).toBeCloseTo(200)
    expect(mirrorLandmark({ x: 0.4, y: 0.25 }, frame)).toEqual({
      x: expect.closeTo(342.2222),
      y: 200,
    })
  })

  it('crops vertically when the preview is wider than the source', () => {
    const frame = coverFrame(800, 600, 1600, 900)

    expect(frame).toEqual({ mirrored: true, x: 0, y: -150, width: 1600, height: 1200 })
    expect(mirrorLandmark({ x: 0.75, y: 0.5 }, frame)).toEqual({ x: 400, y: 450 })
  })
})
