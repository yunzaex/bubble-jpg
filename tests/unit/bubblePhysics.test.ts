import { expect, it } from 'vitest'
import { BubbleField } from '../../src/features/bubbles/bubblePhysics'

it('spawns at the supplied point with independent parameters and then rises', () => {
  const field = new BubbleField()
  field.spawn(200, 300, { radius: 37, rotation: 0, speed: 25, blur: 1.2 })

  expect(field.update(0, 800, 600)[0]).toMatchObject({
    x: 200, y: 300, radius: 37, rotation: 0, speed: 25, blur: 1.2,
  })
  expect(field.update(0.25, 800, 600)[0].y).toBeLessThan(300)
})

it('limits active bubbles and removes expired bubbles', () => {
  const field = new BubbleField()
  for (let x = 0; x < 42; x++) field.spawn(x, 200, { speed: 0 })

  const bubbles = field.update(0, 400, 400)
  expect(bubbles).toHaveLength(40)
  expect(bubbles[0].x).toBe(2)
  expect(field.update(14, 400, 400)).toHaveLength(0)
})
