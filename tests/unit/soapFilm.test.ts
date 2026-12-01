import { expect, it } from 'vitest'
import { BubbleInteraction } from '../../src/features/bubbles/bubbleInteraction'
import { coverFrame } from '../../src/features/camera/coordinates'
import { GestureTracker } from '../../src/features/gestures/gestureTracker'
import { edgeOnCircle, face, frame, hand } from '../fixtures/gestures'

const camera = coverFrame(640, 360, 640, 360)

function setup() {
  const tracker = new GestureTracker()
  const interaction = new BubbleInteraction()
  return (timestamp: number, points: ReturnType<typeof hand>[] = [], faces: ReturnType<typeof face>[] = [], pucker?: number) => {
    const { gesture } = tracker.update(frame(timestamp, {
      hands: points, faces, mouthScores: pucker === undefined ? undefined : { pucker, funnel: 0 },
    }))
    interaction.track(gesture, camera, timestamp)
    return { gesture, ...interaction.attached(camera) }
  }
}

it('draws an accepted face-front circle even when its 2D ring collapses', () => {
  const tick = setup()
  tick(0, [edgeOnCircle()], [face(0.02)], 0)
  const sample = tick(150, [edgeOnCircle()], [face(0.02)], 0)
  expect(sample.gesture.hands).toHaveLength(1)
  expect(sample.gesture.hands[0].circle).toBe(true)
  expect(sample.gesture.state).toBe('READY')
  expect(sample.film).toMatchObject({ narrowProjection: true })
  expect(sample.film!.radius).toBeGreaterThan(0)
})

it('uses the same ring geometry inside and outside the face, regardless of an observed mouth shape', () => {
  const results = [0.35, 0.60].map((offset) => {
    const tick = setup()
    const points = hand('circle', { offset })
    tick(0, [points], [face(0.02)], 0)
    return tick(150, [points], [face(0.02)], 0)
  })
  const [outside, front] = results
  expect(outside.film).toMatchObject({ narrowProjection: false })
  expect(front.film).toMatchObject({ narrowProjection: false })
  expect(front.film?.radius).toBeCloseTo(outside.film!.radius, 6)
  expect(front.film!.x).toBeLessThan(outside.film!.x)
  expect(front.bubble).toBeUndefined()
})

it.each([[0.4, 0.55], [0.55, 0.4]])('keeps the film moving from offset %s to %s through face loss and recovery', (from, to) => {
  const tick = setup()
  tick(0, [hand('circle', { offset: from })])
  const first = tick(150, [hand('circle', { offset: from })])
  const changed = tick(215, [hand('circle', { offset: to })], [face(0.02)], 0)
  const missingFace = tick(280, [hand('circle', { offset: to })])
  expect(first.film).toBeDefined()
  expect(changed.gesture.filmHandId).toBe(first.gesture.filmHandId)
  expect(missingFace.gesture.distance).toBeUndefined()
  expect(changed.film?.radius).toBeCloseTo(first.film!.radius)
  expect(missingFace.film?.x).not.toBeCloseTo(first.film!.x)
  expect(Math.sign(missingFace.film!.x - first.film!.x)).toBe(Math.sign(from - to))
})

it('retains an established ring through short hand loss and removes it when the hand opens or loss expires', () => {
  const tick = setup()
  const circle = hand('circle', { offset: 0.6 })
  tick(0, [circle])
  const held = tick(150, [circle])
  expect(tick(210).film?.x).toBe(held.film?.x)
  expect(tick(270, [circle]).film).toBeDefined()
  expect(tick(410, [hand('open', { offset: 0.6 })]).film).toBeUndefined()
  tick(450, [circle])
  tick(520, [circle])
  tick(605, [circle])
  expect(tick(690, [circle]).film).toBeDefined()
  expect(tick(891).film).toBeUndefined()
})
