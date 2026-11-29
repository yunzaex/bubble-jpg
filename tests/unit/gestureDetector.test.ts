import { describe, expect, it } from 'vitest'
import { detectHand, detectMouth, handPose, lipPose } from '../../src/features/gestures/gestureDetector'
import { face, hand } from '../fixtures/gestures'

describe('gesture geometry', () => {
  it('separates a finger ring from a pinch with the same contact and index angle', () => {
    const circle = detectHand(handPose(hand('circle'))!, 16 / 9)!
    const pinch = detectHand(handPose(hand('pinch'))!, 16 / 9)!
    expect(circle.tipDistance).toBeCloseTo(pinch.tipDistance)
    expect(circle.indexPip).toBeCloseTo(pinch.indexPip)
    expect(circle.circleGap).toBeGreaterThan(pinch.circleGap)
    expect(circle.circle).toBe(true)
    expect(pinch.circle).toBe(false)
  })

  it('is invariant to image aspect ratio, hand scale and mirroring', () => {
    const original = detectHand(handPose(hand('circle'))!, 16 / 9)!
    const changed = detectHand(handPose(hand('circle', { scale: 0.61, aspect: 0.75, mirror: true }))!, 0.75)!
    expect(changed.circle).toBe(true)
    expect(changed.indexPip).toBeCloseTo(original.indexPip)
    expect(changed.circleGap).toBeCloseTo(original.circleGap)
  })

  it('requires only the index finger extended with the thumb tucked', () => {
    const pointed = hand('point')
    expect(detectHand(handPose(pointed)!, 16 / 9)).toMatchObject({ circle: false, indexOnly: true })
    expect(detectHand(handPose(hand('open'))!, 16 / 9)?.indexOnly).toBe(false)
    pointed[4].x += 0.19
    expect(detectHand(handPose(pointed)!, 16 / 9)?.indexOnly).toBe(false)
  })

  it('uses a wider exit limit for a ring already held', () => {
    const points = hand('circle')
    points[4].x -= 25 / 640
    const pose = handPose(points)!
    expect(detectHand(pose, 16 / 9)?.circle).toBe(false)
    expect(detectHand(pose, 16 / 9, { circle: true, indexOnly: false })?.circle).toBe(true)
  })

  it('combines mouth opening and pucker or funnel with hysteresis', () => {
    const lips = lipPose(face(0.22))!
    expect(detectMouth(lips, 16 / 9, { pucker: 0.68, funnel: 0 }, false)?.rounded).toBe(true)
    expect(detectMouth(lips, 16 / 9, { pucker: 0, funnel: 0.8 }, false)?.rounded).toBe(true)
    expect(detectMouth(lips, 16 / 9, { pucker: 0.40, funnel: 0 }, false)?.rounded).toBe(false)
    expect(detectMouth(lips, 16 / 9, { pucker: 0.40, funnel: 0 }, true)?.rounded).toBe(true)
    expect(detectMouth(lipPose(face(0.01))!, 16 / 9, { pucker: 0.9, funnel: 0 }, false)?.rounded).toBe(false)
    expect(detectMouth(lipPose(face(0.8))!, 16 / 9, { pucker: 0.9, funnel: 0 }, false)?.rounded).toBe(false)
  })
})
