import { expect, it } from 'vitest'
import { bubbleTextureSize } from '../../src/engine/bubbleRenderer'

it.each([[1, 256], [1.5, 256], [2, 384], [2.5, 512], [3, 512]])('selects a texture that covers the growth limit at DPR %s', (dpr, size) => {
  expect(bubbleTextureSize(dpr)).toBe(size)
  expect(size).toBeGreaterThanOrEqual(80 * 2 * 1.05 / (1 - 0.014) * dpr)
})
