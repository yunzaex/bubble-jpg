import { describe, expect, it } from 'vitest'
import { BubbleField, bubbleFieldConfig, createBubble } from '../../src/features/bubbles/bubblePhysics'
import type { Bubble } from '../../src/features/bubbles/bubblePhysics'

function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return state / 0x1_0000_0000
  }
}

function initialBubbles(count: number, width: number, height: number, seed = 0xbabb1e) {
  const random = seededRandom(seed)
  const columns = Math.ceil(Math.sqrt(count * width / height))
  const rows = Math.ceil(count / columns)
  return Array.from({ length: count }, (_, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    const x = width * (0.12 + 0.76 * (column + 0.5) / columns)
    const y = height * (0.12 + 0.76 * (row + 0.5) / rows)
    return createBubble(x, y, {}, random)
  })
}

function legacyEdgeSteering(position: number, low: number, high: number) {
  const range = Math.min(60, (high - low) / 2)
  if (range <= 0) return 0
  const pressure = (distance: number) => Math.max(0, Math.min(1, 1 - distance / range)) ** 2
  return pressure(position - low) - pressure(high - position)
}

function legacyUpdate(bubbles: Bubble[], seconds: number, width: number, height: number) {
  const blend = 1 - Math.exp(-seconds / 0.55)
  for (const bubble of bubbles) {
    bubble.age += seconds
    bubble.heading += (Math.sin(bubble.age * 0.7 + bubble.phase) * 0.45
      + Math.cos(bubble.age * 0.29 - bubble.phase) * 0.31) * seconds
    const padding = bubble.radius * 1.02
    const left = Math.min(padding, width / 2)
    const right = width - left
    const top = Math.min(padding, height / 2)
    const bottom = height - top
    const dx = Math.cos(bubble.heading) + 2.4 * legacyEdgeSteering(bubble.x, left, right)
    const dy = Math.sin(bubble.heading) + 2.4 * legacyEdgeSteering(bubble.y, top, bottom)
    const scale = bubble.speed / Math.max(1, Math.hypot(dx, dy))
    bubble.vx += (dx * scale - bubble.vx) * blend
    bubble.vy += (dy * scale - bubble.vy) * blend
    const x = bubble.x + bubble.vx * seconds
    const y = bubble.y + bubble.vy * seconds
    if (x < left && bubble.vx < 0) bubble.vx *= -0.25
    if (x > right && bubble.vx > 0) bubble.vx *= -0.25
    if (y < top && bubble.vy < 0) bubble.vy *= -0.25
    if (y > bottom && bubble.vy > 0) bubble.vy *= -0.25
    bubble.x = Math.max(left, Math.min(right, x))
    bubble.y = Math.max(top, Math.min(bottom, y))
  }
}

interface MotionMetrics {
  boundaryRatio: number
  cornerRatio: number
  overlapRatio: number
  severeOverlapRatio: number
  averageSpeed: number
  centroidX: number
  centroidY: number
  occupiedCells: number
}

function measure(bubbles: readonly Bubble[], width: number, height: number) {
  let boundary = 0
  let corners = 0
  let overlap = 0
  let severeOverlap = 0
  let pairs = 0
  let speed = 0
  let centroidX = 0
  let centroidY = 0
  const cells = new Set<number>()
  for (const bubble of bubbles) {
    const x = bubble.x / width
    const y = bubble.y / height
    const horizontal = Math.min(bubble.radius * 1.02, width / 2)
    const vertical = Math.min(bubble.radius * 1.02, height / 2)
    const availableX = width - horizontal * 2
    const availableY = height - vertical * 2
    const normalizedX = availableX > 0 ? (bubble.x - horizontal) / availableX : 0.5
    const normalizedY = availableY > 0 ? (bubble.y - vertical) / availableY : 0.5
    const nearX = normalizedX < 0.08 || normalizedX > 0.92
    const nearY = normalizedY < 0.08 || normalizedY > 0.92
    if (nearX || nearY) boundary++
    if (nearX && nearY) corners++
    speed += Math.hypot(bubble.vx, bubble.vy)
    centroidX += x
    centroidY += y
    cells.add(Math.min(3, Math.floor(x * 4)) + Math.min(2, Math.floor(y * 3)) * 4)
  }
  for (let i = 0; i < bubbles.length; i++) {
    for (let j = i + 1; j < bubbles.length; j++) {
      const first = bubbles[i]
      const second = bubbles[j]
      const distance = Math.hypot(second.x - first.x, second.y - first.y)
      const radius = first.radius + second.radius
      if (distance < radius) overlap++
      if (distance < radius * 0.55) severeOverlap++
      pairs++
    }
  }
  const count = Math.max(1, bubbles.length)
  return {
    boundaryRatio: boundary / count,
    cornerRatio: corners / count,
    overlapRatio: pairs ? overlap / pairs : 0,
    severeOverlapRatio: pairs ? severeOverlap / pairs : 0,
    averageSpeed: speed / count,
    centroidX: centroidX / count,
    centroidY: centroidY / count,
    occupiedCells: cells.size,
  } satisfies MotionMetrics
}

function simulate(count: number, width: number, height: number, legacy: boolean) {
  const initial = initialBubbles(count, width, height)
  const field = new BubbleField()
  for (const bubble of initial) field.add({ ...bubble })
  const old = initial.map((bubble) => ({ ...bubble }))
  const totals = { boundary: 0, corner: 0, overlap: 0, severe: 0, speed: 0, samples: 0 }
  const checkpoints = new Map<number, MotionMetrics>()
  for (let frame = 1; frame <= 120 * 30; frame++) {
    if (legacy) legacyUpdate(old, 1 / 30, width, height)
    else field.update(1 / 30, width, height)
    if (frame % 3 === 0) {
      const metrics = measure(legacy ? old : field.active, width, height)
      totals.boundary += metrics.boundaryRatio
      totals.corner += metrics.cornerRatio
      totals.overlap += metrics.overlapRatio
      totals.severe += metrics.severeOverlapRatio
      totals.speed += metrics.averageSpeed
      totals.samples++
    }
    const elapsedSeconds = frame / 30
    if ([30, 60, 120].includes(elapsedSeconds)) {
      checkpoints.set(elapsedSeconds, measure(legacy ? old : field.active, width, height))
    }
  }
  const final = measure(legacy ? old : field.active, width, height)
  return {
    ...final,
    boundaryRatio: totals.boundary / totals.samples,
    cornerRatio: totals.corner / totals.samples,
    overlapRatio: totals.overlap / totals.samples,
    severeOverlapRatio: totals.severe / totals.samples,
    averageSpeed: totals.speed / totals.samples,
    checkpoints,
  }
}

describe('long-running bubble motion', () => {
  it('removes the legacy lower-left drift while keeping calm independent motion', () => {
    const legacy = simulate(40, 960, 640, true)
    const current = simulate(40, 960, 640, false)
    expect(Math.abs(current.centroidX - 0.5)).toBeLessThan(Math.abs(legacy.centroidX - 0.5))
    expect(Math.abs(current.centroidY - 0.5)).toBeLessThan(Math.abs(legacy.centroidY - 0.5))
    expect(Math.abs(current.centroidX - 0.5)).toBeLessThan(0.1)
    expect(Math.abs(current.centroidY - 0.5)).toBeLessThan(0.1)
    expect(current.boundaryRatio).toBeLessThan(legacy.boundaryRatio * 0.6)
    expect(current.cornerRatio).toBeLessThan(legacy.cornerRatio * 0.25)
    expect(current.severeOverlapRatio).toBeLessThan(legacy.severeOverlapRatio * 0.25)
    expect(current.occupiedCells).toBeGreaterThanOrEqual(10)
    expect(current.averageSpeed).toBeGreaterThanOrEqual(8)
    expect(current.averageSpeed).toBeLessThanOrEqual(26)
  })

  it.each([
    ['square', 720, 720],
    ['landscape', 1280, 720],
    ['portrait', 390, 844],
  ] as const)('keeps 1, 5, 10, 20 and 40 bubbles moving across a %s field', (_, width, height) => {
    for (const count of [1, 5, 10, 20, 40]) {
      const result = simulate(count, width, height, false)
      expect(result.averageSpeed).toBeGreaterThanOrEqual(8)
      expect(result.averageSpeed).toBeLessThanOrEqual(26)
      expect(result.cornerRatio).toBeLessThan(0.16)
      expect(result.severeOverlapRatio).toBeLessThan(0.08)
      if (count >= 20) {
        expect(result.occupiedCells).toBeGreaterThanOrEqual(7)
        for (const seconds of [30, 60, 120]) {
          const checkpoint = result.checkpoints.get(seconds)
          expect(checkpoint).toBeDefined()
          expect(Math.abs(checkpoint!.centroidX - 0.5)).toBeLessThan(0.22)
          expect(Math.abs(checkpoint!.centroidY - 0.5)).toBeLessThan(0.22)
          expect(checkpoint!.occupiedCells).toBeGreaterThanOrEqual(6)
        }
      }
    }
  })

  it('keeps trajectories consistent across frame durations and remaps a live resize', () => {
    const initial = initialBubbles(20, 960, 640, 42)
    const steady = new BubbleField()
    const varied = new BubbleField()
    for (const bubble of initial) {
      steady.add({ ...bubble })
      varied.add({ ...bubble })
    }
    for (let frame = 0; frame < 60 * 30; frame++) steady.update(1 / 30, 960, 640)
    const pattern = [1 / 120, 1 / 24, 1 / 50, 1 / 40]
    let elapsed = 0
    let index = 0
    while (elapsed < 60 - 1e-9) {
      const step = Math.min(pattern[index++ % pattern.length], 60 - elapsed)
      varied.update(step, 960, 640)
      elapsed += step
    }
    for (let bubble = 0; bubble < initial.length; bubble++) {
      expect(Math.hypot(
        varied.active[bubble].x - steady.active[bubble].x,
        varied.active[bubble].y - steady.active[bubble].y,
      )).toBeLessThan(3)
    }

    const before = steady.active.map(({ x, y, radius }) => ({
      x: (x - Math.min(radius * 1.02, 960 / 2)) / (960 - Math.min(radius * 1.02, 960 / 2) * 2),
      y: (y - Math.min(radius * 1.02, 640 / 2)) / (640 - Math.min(radius * 1.02, 640 / 2) * 2),
    }))
    steady.update(0, 390, 844)
    for (let bubble = 0; bubble < initial.length; bubble++) {
      const { x, y, radius } = steady.active[bubble]
      const normalizedX = (x - Math.min(radius * 1.02, 390 / 2)) / (390 - Math.min(radius * 1.02, 390 / 2) * 2)
      const normalizedY = (y - Math.min(radius * 1.02, 844 / 2)) / (844 - Math.min(radius * 1.02, 844 / 2) * 2)
      expect(normalizedX).toBeCloseTo(before[bubble].x, 8)
      expect(normalizedY).toBeCloseTo(before[bubble].y, 8)
    }
  })

  it('gently separates coincident bubbles instead of teleporting them into a layout', () => {
    const field = new BubbleField(seededRandom(0x51de))
    for (let index = 0; index < 10; index++) field.spawn(480, 320, { radius: 34, speed: 17 })
    field.update(1 / 60, 960, 640)
    for (const bubble of field.active) {
      expect(Math.hypot(bubble.x - 480, bubble.y - 320)).toBeLessThan(1)
    }
    for (let frame = 1; frame < 30 * 30; frame++) field.update(1 / 30, 960, 640)
    const metrics = measure(field.active, 960, 640)
    expect(metrics.severeOverlapRatio).toBeLessThan(0.2)
    expect(new Set(field.active.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`)).size).toBe(10)
  })

  it('keeps the 40-bubble calculation within a broad realtime budget', () => {
    const field = new BubbleField(seededRandom(7))
    for (const bubble of initialBubbles(bubbleFieldConfig.maxBubbles, 1280, 720, 7)) field.add(bubble)
    const started = performance.now()
    for (let frame = 0; frame < 600; frame++) field.update(1 / 60, 1280, 720)
    expect(performance.now() - started).toBeLessThan(1_000)
  })
})
