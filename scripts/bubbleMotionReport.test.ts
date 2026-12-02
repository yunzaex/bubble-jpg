import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { BubbleField, createBubble } from '../src/features/bubbles/bubblePhysics'
import type { Bubble } from '../src/features/bubbles/bubblePhysics'

const width = 960
const height = 640
const seconds = 120

function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return state / 0x1_0000_0000
  }
}

function createInitialBubbles() {
  const random = seededRandom(0xbabb1e)
  return Array.from({ length: 20 }, (_, index) => createBubble(
    width * (0.12 + 0.76 * ((index % 5) + 0.5) / 5),
    height * (0.12 + 0.76 * (Math.floor(index / 5) + 0.5) / 4),
    {},
    random,
  ))
}

function legacyEdgeSteering(position: number, low: number, high: number) {
  const range = Math.min(60, (high - low) / 2)
  if (range <= 0) return 0
  const pressure = (distance: number) => Math.max(0, Math.min(1, 1 - distance / range)) ** 2
  return pressure(position - low) - pressure(high - position)
}

function legacyUpdate(bubbles: Bubble[], step: number) {
  const blend = 1 - Math.exp(-step / 0.55)
  for (const bubble of bubbles) {
    bubble.age += step
    bubble.heading += (Math.sin(bubble.age * 0.7 + bubble.phase) * 0.45
      + Math.cos(bubble.age * 0.29 - bubble.phase) * 0.31) * step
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
    const x = bubble.x + bubble.vx * step
    const y = bubble.y + bubble.vy * step
    if (x < left && bubble.vx < 0) bubble.vx *= -0.25
    if (x > right && bubble.vx > 0) bubble.vx *= -0.25
    if (y < top && bubble.vy < 0) bubble.vy *= -0.25
    if (y > bottom && bubble.vy > 0) bubble.vy *= -0.25
    bubble.x = Math.max(left, Math.min(right, x))
    bubble.y = Math.max(top, Math.min(bottom, y))
  }
}

function simulate() {
  const initial = createInitialBubbles()
  const legacy = initial.map((bubble) => ({ ...bubble }))
  const current = new BubbleField()
  for (const bubble of initial) current.add({ ...bubble })
  const oldPaths = legacy.map((bubble) => [{ x: bubble.x, y: bubble.y }])
  const newPaths = current.active.map((bubble) => [{ x: bubble.x, y: bubble.y }])
  const checkpoints = { legacy: new Map<number, { x: number; y: number }[]>(), current: new Map<number, { x: number; y: number }[]>() }
  for (let frame = 1; frame <= seconds * 30; frame++) {
    legacyUpdate(legacy, 1 / 30)
    current.update(1 / 30, width, height)
    if (frame % 15 === 0) {
      legacy.forEach((bubble, index) => oldPaths[index].push({ x: bubble.x, y: bubble.y }))
      current.active.forEach((bubble, index) => newPaths[index].push({ x: bubble.x, y: bubble.y }))
    }
    const elapsed = frame / 30
    if ([30, 60, 120].includes(elapsed)) {
      checkpoints.legacy.set(elapsed, legacy.map(({ x, y }) => ({ x, y })))
      checkpoints.current.set(elapsed, current.active.map(({ x, y }) => ({ x, y })))
    }
  }
  return { oldPaths, newPaths, checkpoints }
}

function pathData(path: { x: number; y: number }[], offsetX: number, offsetY: number, scale: number) {
  return path.map(({ x, y }, index) => `${index ? 'L' : 'M'}${(offsetX + x * scale).toFixed(1)},${(offsetY + y * scale).toFixed(1)}`).join(' ')
}

it('writes the deterministic legacy/current motion comparison', () => {
  const { oldPaths, newPaths, checkpoints } = simulate()
  const panelWidth = 600
  const panelHeight = 400
  const gap = 32
  const top = 118
  const left = 28
  const right = left + panelWidth + gap
  const scale = panelWidth / width
  const colors = ['#d8ffff', '#f9b8ff', '#ffe7a3', '#b9c9ff', '#b9ffd3']
  const panels = [
    { id: 'legacy', x: left, paths: oldPaths, title: 'BEFORE · correlated steering', subtitle: 'paths converge toward the lower-left boundary' },
    { id: 'current', x: right, paths: newPaths, title: 'AFTER · independent air flow', subtitle: 'paths remain distributed across the frame' },
  ] as const
  const drawings = panels.map((panel) => {
    const paths = panel.paths.map((path, index) => `<path d="${pathData(path, panel.x, top, scale)}" stroke="${colors[index % colors.length]}"/>`).join('')
    const markers = [30, 60, 120].map((time, timeIndex) => checkpoints[panel.id].get(time)!.map(({ x, y }, index) => (
      `<circle cx="${(panel.x + x * scale).toFixed(1)}" cy="${(top + y * scale).toFixed(1)}" r="${timeIndex + 1}" fill="${colors[index % colors.length]}" fill-opacity="${0.42 + timeIndex * 0.2}"/>`
    )).join('')).join('')
    return `<g clip-path="url(#clip-${panel.id})">${paths}${markers}</g>
      <rect x="${panel.x}" y="${top}" width="${panelWidth}" height="${panelHeight}" class="frame"/>
      <text x="${panel.x}" y="${top - 34}" class="title">${panel.title}</text>
      <text x="${panel.x}" y="${top - 12}" class="subtitle">${panel.subtitle}</text>`
  }).join('\n')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1260" height="578" viewBox="0 0 1260 578">
  <defs>
    <clipPath id="clip-legacy"><rect x="${left}" y="${top}" width="${panelWidth}" height="${panelHeight}"/></clipPath>
    <clipPath id="clip-current"><rect x="${right}" y="${top}" width="${panelWidth}" height="${panelHeight}"/></clipPath>
    <style>
      text { font-family: Inter, Arial, sans-serif; fill: #f4f4f4 } .title { font-size: 16px; font-weight: 600; letter-spacing: .04em }
      .subtitle { font-size: 12px; fill: #a9a9a9 } .frame { fill: none; stroke: #454545; stroke-width: 1 }
      path { fill: none; stroke-width: 1.2; stroke-opacity: .32; stroke-linecap: round; stroke-linejoin: round }
    </style>
  </defs>
  <rect width="1260" height="578" fill="#111"/>
  <text x="28" y="31" font-size="20" font-weight="700">bubble.jpg · 120 second motion comparison</text>
  <text x="28" y="54" class="subtitle">same seed, positions, radii and speeds · dots mark 30s / 60s / 120s</text>
  ${drawings}
  <text x="28" y="550" class="subtitle">Deterministic simulation: 20 bubbles · 960×640 · 30 physics updates/sec</text>
</svg>`
  const directory = resolve('artifacts')
  const output = resolve(directory, 'bubble-motion-comparison.svg')
  mkdirSync(directory, { recursive: true })
  writeFileSync(output, svg)
  expect(svg).toContain('AFTER · independent air flow')
})
