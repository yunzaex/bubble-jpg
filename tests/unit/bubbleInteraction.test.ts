import { describe, expect, it } from 'vitest'
import { projectRing } from '../../src/features/bubbles/bubbleAnchor'
import { BubbleInteraction, bubbleInteractionConfig } from '../../src/features/bubbles/bubbleInteraction'
import { segmentCircleHit } from '../../src/features/bubbles/collision'
import { coverFrame, mirrorLandmark } from '../../src/features/camera/coordinates'

const frame = coverFrame(400, 400, 400, 400)
const ring = [{ x: 0.45, y: 0.45 }, { x: 0.55, y: 0.45 }, { x: 0.55, y: 0.55 }, { x: 0.45, y: 0.55 }]
const ringHand = { id: 1, ring, indexOnly: false, indexTip: ring[0] }
type Gesture = Parameters<BubbleInteraction['track']>[0]

function gesture(state: Gesture['state'], effectiveGrowthMs = 0, hands: Gesture['hands'] = [ringHand]): Gesture {
  const filmHandId = state === 'READY' || state === 'BLOWING' || (state === 'RELEASING' && hands.some((hand) => hand.ring)) ? 1 : undefined
  return { state, handId: 1, filmHandId, effectiveGrowthMs, growthObserved: state === 'BLOWING', hands }
}

function pointAt(x: number, y: number, id = 1) {
  return { id, ring: undefined, indexOnly: true, indexTip: { x, y } }
}

function floating(interaction: BubbleInteraction) {
  return interaction.update(0, 400, 400)
}

describe('attached bubble', () => {
  it('shows a film inside the projected ring in READY and cancels without spawning', () => {
    const interaction = new BubbleInteraction()
    interaction.track(gesture('READY'), frame, 0)
    expect(interaction.attached(frame).anchor).toMatchObject({
      x: expect.closeTo(200), y: expect.closeTo(200), radius: expect.closeTo(22.57, 2),
    })
    expect(interaction.attached(frame).bubble).toBeUndefined()
    expect(floating(interaction)).toHaveLength(0)

    interaction.track(gesture('IDLE'), frame, 65)
    expect(interaction.attached(frame).anchor).toBeUndefined()
    expect(floating(interaction)).toHaveLength(0)
  })

  it('grows relative to entry into BLOWING and follows the ring including after a resize', () => {
    const interaction = new BubbleInteraction()
    interaction.track(gesture('READY'), frame, 0)
    interaction.track(gesture('BLOWING', 520), frame, 60)
    const initial = interaction.attached(frame).bubble!.radius
    const moved = ring.map((point) => ({ x: point.x - 0.08, y: point.y + 0.04 }))
    interaction.track(gesture('BLOWING', 1_020, [{ ...ringHand, ring: moved }]), frame, 125)
    expect(interaction.attached(frame).bubble).toMatchObject({
      x: expect.closeTo(232), y: expect.closeTo(216), radius: expect.closeTo(initial + 8.5),
    })

    const portrait = coverFrame(400, 400, 200, 480)
    const expected = mirrorLandmark({ x: 0.42, y: 0.54 }, portrait)
    expect(interaction.attached(portrait).bubble).toMatchObject({
      x: expect.closeTo(expected.x), y: expect.closeTo(expected.y), radius: expect.closeTo(initial + 8.5),
    })
  })

  it('uses minimum size and independently caps growth time and maximum radius', () => {
    const tinyRing = ring.map(({ x, y }) => ({ x: 0.5 + (x - 0.5) / 5, y: 0.5 + (y - 0.5) / 5 }))
    const hands = [{ ...ringHand, ring: tinyRing }]
    const slow = new BubbleInteraction({ ...bubbleInteractionConfig, growthPerSecond: 5 })
    slow.track(gesture('BLOWING', 120, hands), frame, 0)
    expect(slow.attached(frame).bubble?.radius).toBe(10)
    slow.track(gesture('BLOWING', 8_120, hands), frame, 65)
    expect(slow.attached(frame).bubble?.radius).toBe(30)

    const fast = new BubbleInteraction({ ...bubbleInteractionConfig, growthPerSecond: 50 })
    fast.track(gesture('BLOWING', 120, hands), frame, 0)
    fast.track(gesture('BLOWING', 2_120, hands), frame, 65)
    expect(fast.attached(frame).bubble?.radius).toBe(80)
  })

  it.each(['mouth', 'hand'])('releases the same object once after %s release and keeps other bubbles', (source) => {
    const interaction = new BubbleInteraction()
    interaction.spawn(340, 340)
    interaction.track(gesture('BLOWING', 120), frame, 0)
    const preview = interaction.attached(frame).bubble

    const release = gesture('RELEASING', source === 'mouth' ? 0 : 200, source === 'mouth' ? [ringHand] : [])
    interaction.track(release, frame, 65)
    interaction.track(release, frame, 130)
    expect(interaction.attached(frame).bubble).toBeUndefined()
    expect(Boolean(interaction.attached(frame).anchor)).toBe(source === 'mouth')
    const field = floating(interaction)
    expect(field).toHaveLength(2)
    expect(field[1]).toBe(preview)
    expect(field[1].age).toBe(0)
    const released = interaction.update(0.25, 400, 400)[1]
    expect(Math.hypot(released.x - 200, released.y - 200)).toBeGreaterThan(0)
  })

  it('retains the last ring during tracking grace and keeps measured growth through a paused mouth hold', () => {
    const interaction = new BubbleInteraction()
    interaction.track(gesture('READY'), frame, 0)
    interaction.track(gesture('READY', 0, []), frame, 55)
    expect(interaction.attached(frame).anchor).toBeDefined()

    interaction.track(gesture('BLOWING', 120), frame, 110)
    interaction.track(gesture('BLOWING', 250), frame, 175)
    const radius = interaction.attached(frame).bubble?.radius
    interaction.track(gesture('BLOWING', 250, []), frame, 240)
    expect(interaction.attached(frame).bubble).toMatchObject({ x: expect.closeTo(200), y: expect.closeTo(200), radius })
    expect(floating(interaction)).toHaveLength(0)
    interaction.track(gesture('RELEASING', 0, []), frame, 390)
    expect(floating(interaction)).toHaveLength(1)
    expect(floating(interaction)[0].radius).toBe(radius)
  })
})

describe('floating bubbles', () => {
  it('finds a swept contact and excludes the attached bubble and duplicate pops', () => {
    const interaction = new BubbleInteraction()
    interaction.spawn(200, 200)
    interaction.track(gesture('BLOWING', 120, [ringHand, pointAt(0.9, 0.5, 2)]), frame, 0)
    interaction.track(gesture('BLOWING', 200, [ringHand, pointAt(0.1, 0.5, 2), pointAt(0.5, 0.5, 3)]), frame, 65)
    expect(floating(interaction)).toHaveLength(0)
    expect(interaction.attached(frame).bubble).toBeDefined()
    expect(interaction.popEffects).toHaveLength(1)
    expect(interaction.lastHit?.x).toBeLessThan(200)
    expect(interaction.lastHit?.y).toBe(200)
    interaction.update(0.15, 400, 400)
    expect(interaction.popEffects).toHaveLength(1)
    interaction.update(0.18, 400, 400)
    expect(interaction.popEffects).toHaveLength(0)
  })

  it.each(['missing', 'pose lost', 'long gap', 'resize'] as const)('breaks the sweep after %s', (reason) => {
    const interaction = new BubbleInteraction()
    interaction.spawn(200, 200)
    const start = pointAt(0.9, 0.5)
    interaction.track(gesture('IDLE', 0, [start]), frame, 0)
    if (reason === 'missing') interaction.track(gesture('IDLE', 0, []), frame, 60)
    if (reason === 'pose lost') interaction.track(gesture('IDLE', 0, [{ ...start, indexOnly: false }]), frame, 60)

    const nextFrame = reason === 'resize' ? coverFrame(400, 400, 420, 400) : frame
    interaction.track(gesture('IDLE', 0, [pointAt(0.1, 0.5)]), nextFrame, reason === 'long gap' ? 250 : 120)
    expect(floating(interaction)).toHaveLength(1)
    expect(interaction.popEffects).toHaveLength(0)
    interaction.track(gesture('IDLE', 0, [pointAt(0.5, 0.5)]), nextFrame, 300)
    expect(floating(interaction)).toHaveLength(0)
  })

  it('uses the camera cover and mirror for both ring geometry and index collision', () => {
    const cropped = coverFrame(640, 360, 400, 640)
    const point = { x: 0.4, y: 0.25 }
    const projected = mirrorLandmark(point, cropped)
    expect(projected).toEqual({ x: expect.closeTo(313.78, 2), y: 160 })
    const shifted = ring.map(({ x, y }) => ({ x: x - 0.1, y: y - 0.25 }))
    expect(projectRing(shifted, cropped)).toMatchObject({ x: expect.closeTo(projected.x), y: expect.closeTo(projected.y) })

    const interaction = new BubbleInteraction()
    interaction.spawn(projected.x, projected.y)
    interaction.track(gesture('IDLE', 0, [pointAt(point.x, point.y)]), cropped, 0)
    expect(interaction.lastHit).toEqual(projected)
    expect(floating(interaction)).toHaveLength(0)
  })

  it('handles stationary hits, grazing hits and misses', () => {
    const circle = { x: 50, y: 50, radius: 10 }
    expect(segmentCircleHit(circle, circle, circle)).toBe(circle)
    expect(segmentCircleHit({ x: 0, y: 60 }, { x: 100, y: 60 }, circle)).toEqual({ x: 50, y: 60 })
    expect(segmentCircleHit({ x: 0, y: 61 }, { x: 100, y: 61 }, circle)).toBeUndefined()
    expect(segmentCircleHit({ x: 0, y: 50 }, { x: 39, y: 50 }, circle)).toBeUndefined()
  })
})

it('leaves room to release a growing bubble at the cap and reopens a slot when a bubble pops', () => {
  const interaction = new BubbleInteraction()
  for (let i = 0; i < 39; i++) interaction.spawn(350, 350)
  interaction.track(gesture('BLOWING'), frame, 0)
  const preview = interaction.attached(frame).bubble
  interaction.spawn(350, 350)
  expect(floating(interaction)).toHaveLength(39)
  interaction.track(gesture('RELEASING'), frame, 60)
  const residents = [...floating(interaction)]
  expect(residents).toHaveLength(40)
  expect(residents.at(-1)).toBe(preview)

  interaction.track(gesture('BLOWING', 200), frame, 120)
  expect(interaction.attached(frame).bubble).toBeUndefined()
  expect(floating(interaction)).toEqual(residents)
  interaction.track(gesture('BLOWING', 265, [ringHand, pointAt(0.5, 0.5, 2)]), frame, 185)
  expect(floating(interaction)).toEqual(residents.slice(0, -1))
  expect(interaction.attached(frame).bubble?.radius).toBeCloseTo(interaction.attached(frame).startRadius!)
})

it('leaves room to grow even with a large ring and retains focus and material through release', () => {
  const interaction = new BubbleInteraction()
  const large = [{ ...ringHand, ring: ring.map(({ x, y }) => ({ x: 0.5 + (x - 0.5) * 6, y: 0.5 + (y - 0.5) * 6 })) }]
  interaction.track(gesture('BLOWING', 0, large), frame, 0)
  const initial = interaction.attached(frame)
  expect(initial.startRadius).toBe(32)
  expect(initial.bubble?.blur).toBe(0)
  interaction.track(gesture('BLOWING', 3_000, large), frame, 65)
  const grown = interaction.attached(frame).bubble!
  expect(grown.radius).toBe(80)
  expect(grown.blur).toBeCloseTo((80 - 42) * 0.055 * grown.focus, 6)
  const visual = { material: grown.material, blur: grown.blur, radius: grown.radius }
  interaction.track(gesture('RELEASING', 3_000, large), frame, 130)
  expect(floating(interaction)[0]).toMatchObject(visual)
})

it('keeps floating objects and growth across mirror switches, without a synthetic collision sweep', () => {
  const interaction = new BubbleInteraction()
  const normal = coverFrame(400, 400, 400, 400, false)
  interaction.spawn(200, 200)
  const resident = floating(interaction)[0]
  const before = { ...resident }
  const shifted = [{ ...ringHand, ring: ring.map(({ x, y }) => ({ x: x - 0.2, y })) }]
  interaction.track(gesture('BLOWING', 120, [...shifted, pointAt(0.2, 0.5, 2)]), frame, 0)
  const growing = interaction.attached(frame).bubble!
  const radius = growing.radius
  expect(growing.x).toBeCloseTo(280)
  expect(interaction.attached(normal).bubble).toBe(growing)
  expect(growing.x).toBeCloseTo(120)
  expect(growing.radius).toBe(radius)
  interaction.track(gesture('BLOWING', 240, [...shifted, pointAt(0.2, 0.5, 2)]), normal, 65)
  expect(floating(interaction)[0]).toBe(resident)
  expect(resident).toEqual(before)
  expect(growing.radius).toBeGreaterThan(radius)
  expect(interaction.popEffects).toHaveLength(0)
  interaction.track(gesture('RELEASING', 240, shifted), normal, 130)
  expect(floating(interaction)[1]).toBe(growing)
  interaction.track(gesture('IDLE', 0, [pointAt(0.5, 0.5, 2)]), normal, 195)
  expect(floating(interaction)).not.toContain(resident)
})
