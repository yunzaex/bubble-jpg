import { expect, it, vi } from 'vitest'
import { BubbleField, bubbleFieldConfig } from '../../src/features/bubbles/bubblePhysics'

it('spawns at the supplied point and can drift in opposite vertical directions', () => {
  const field = new BubbleField()
  const random = vi.spyOn(Math, 'random')
  try {
    random.mockReturnValue(0.25)
    field.spawn(200, 300, { radius: 37, rotation: 0, speed: 25, blur: 1.2 })
    random.mockReturnValue(0.75)
    field.spawn(300, 300, { radius: 37, speed: 25 })
  } finally {
    random.mockRestore()
  }
  expect(field.update(0, 800, 600)[0]).toMatchObject({ x: 200, y: 300, radius: 37, rotation: 0, speed: 25, blur: 1.2 })
  const [down, up] = field.update(0.25, 800, 600)
  expect(down.y).toBeGreaterThan(300)
  expect(up.y).toBeLessThan(300)
})

it('steers inward near a boundary and keeps the bubble in view after resize', () => {
  const field = new BubbleField()
  const random = vi.spyOn(Math, 'random').mockReturnValue(0)
  try {
    field.spawn(295, 140, { radius: 24, speed: 24 })
  } finally {
    random.mockRestore()
  }
  for (let i = 0; i < 50; i++) field.update(0.02, 320, 280)
  const bubble = field.active[0]
  expect(bubble.x).toBeLessThan(320 - 24)
  expect(bubble.vx).toBeLessThan(0)
  field.update(0, 160, 40)
  expect(bubble.x).toBeLessThanOrEqual(160 - 24)
  expect(bubble.y).toBe(20)
  expect(bubble.radius).toBe(24)
})

it('retains every existing bubble at the limit and persists beyond the old lifetime', () => {
  const field = new BubbleField()
  for (let x = 0; x < bubbleFieldConfig.maxBubbles; x++) field.spawn(100 + x, 200, { speed: 0, radius: 30 })
  const originals = [...field.active]
  field.spawn(220, 200, { speed: 0 })
  for (let i = 0; i < 400; i++) field.update(0.05, 400, 400)
  expect(field.active).toEqual(originals)
  expect(field.active[0]).toMatchObject({ x: 100, radius: 30, age: expect.closeTo(20) })
  field.remove(originals[0])
  field.spawn(220, 200, { speed: 0 })
  expect(field.active).toHaveLength(bubbleFieldConfig.maxBubbles)
  expect(field.active[0]).toBe(originals[1])
  expect(field.active.at(-1)?.x).toBe(220)
})
