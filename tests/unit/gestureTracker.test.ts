import { expect, it } from 'vitest'
import { GestureTracker } from '../../src/features/gestures/gestureTracker'
import { face, frame, hand } from '../fixtures/gestures'

it('smooths matching hands independently of MediaPipe order and does not draw missing points', () => {
  const tracker = new GestureTracker()
  const left = hand('circle')
  const right = hand('point', { offset: 0.71 })
  const initial = tracker.update(frame(0, { hands: [left, right], handedness: ['Left', 'Right'], faces: [face(0.2)] }))
  const shifted = hand('circle', { offset: 0.37 })
  const next = tracker.update(frame(55, { hands: [right, shifted], handedness: ['Right', 'Left'], faces: [face(0.28)] }))
  expect(next.gesture.hands.map(({ id }) => id)).toEqual(initial.gesture.hands.map(({ id }) => id).reverse())
  expect(next.landmarks.hands[1][0].x).toBeCloseTo(0.35 + 0.02 * (1 - Math.exp(-1)), 6)
  expect(next.landmarks.faces[0][13].y).toBeLessThan(initial.landmarks.faces[0][13].y)
  expect(next.landmarks.faces[0][13].y).toBeGreaterThan(face(0.28)[13].y)

  const missing = tracker.update(frame(110))
  expect(missing.landmarks.hands).toHaveLength(0)
  expect(missing.landmarks.faces).toHaveLength(0)
  expect(missing.gesture.mouth).toBeUndefined()
  const reacquired = tracker.update(frame(155, { hands: [left], handedness: ['Left'] }))
  expect(reacquired.gesture.hands[0].id).toBe(initial.gesture.hands[0].id)

  const returnedLate = tracker.update(frame(360, { hands: [shifted], handedness: ['Left'], faces: [face(0.4)] }))
  expect(returnedLate.gesture.hands[0].id).not.toBe(initial.gesture.hands[0].id)
  expect(returnedLate.landmarks.hands[0][0].x).toBe(shifted[0].x)
  expect(returnedLate.landmarks.faces[0][13].y).toBe(face(0.4)[13].y)
})

it('measures mouth proximity in face widths independently of zoom', () => {
  const originalHand = hand('circle', { offset: 0.60 })
  const originalFace = face(0.22)
  const zoom = (points: typeof originalHand) => points.map((point) => ({
    ...point, x: 0.5 + (point.x - 0.5) * 1.4, y: 0.5 + (point.y - 0.5) * 1.4,
  }))
  const sample = (hands: typeof originalHand[], faces: typeof originalFace[]) =>
    new GestureTracker().update(frame(0, { hands, faces })).gesture.hands[0]
  const near = sample([originalHand], [originalFace]).distance!
  expect(near).toBeLessThan(0.42)
  expect(sample([zoom(originalHand)], [zoom(originalFace)]).distance).toBeCloseTo(near)
  expect(sample([hand('circle')], [originalFace]).distance).toBeGreaterThan(0.57)
  expect(sample([originalHand], []).distance).toBeUndefined()
})
