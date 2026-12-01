export interface BubbleOptions {
  radius: number
  rotation: number
  speed: number
  blur: number
}

export interface Bubble extends BubbleOptions {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  heading: number
  focus: number
  phase: number
  spin: number
  material: number
}

export const bubbleFieldConfig = { maxBubbles: 40, wallMargin: 60 }
export const MATERIAL_COUNT = 8

export function bubbleBlur(radius: number, focus: number) {
  return Math.max(0, (radius - 42) * 0.055) * focus
}

export function createBubble(x: number, y: number, options: Partial<BubbleOptions> = {}): Bubble {
  const phase = Math.random() * Math.PI * 2
  const radius = options.radius ?? 24 + Math.random() * 46
  const rotation = options.rotation ?? (Math.random() - 0.5) * 1.3
  const speed = options.speed ?? 14 + Math.random() * 20
  const focus = Math.random()
  return {
    x, y, radius, phase, speed, rotation, focus,
    vx: Math.cos(phase) * speed,
    vy: Math.sin(phase) * speed,
    age: 0,
    heading: phase,
    blur: options.blur ?? bubbleBlur(radius, focus),
    spin: Math.sin(phase) * 0.23,
    material: Math.floor(Math.random() * MATERIAL_COUNT),
  }
}

function edgeSteering(position: number, low: number, high: number) {
  const range = Math.min(bubbleFieldConfig.wallMargin, (high - low) / 2)
  if (range <= 0) return 0
  const pressure = (distance: number) => Math.max(0, Math.min(1, 1 - distance / range)) ** 2
  return pressure(position - low) - pressure(high - position)
}

export class BubbleField {
  private bubbles: Bubble[] = []

  get active(): readonly Bubble[] {
    return this.bubbles
  }

  get full() {
    return this.bubbles.length >= bubbleFieldConfig.maxBubbles
  }

  spawn(x: number, y: number, options: Partial<BubbleOptions> = {}) {
    if (this.full) return
    const bubble = createBubble(x, y, options)
    this.add(bubble)
    return bubble
  }

  add(bubble: Bubble) {
    if (!this.full) this.bubbles.push(bubble)
  }

  remove(bubble: Bubble) {
    const index = this.bubbles.indexOf(bubble)
    if (index !== -1) this.bubbles.splice(index, 1)
  }

  update(seconds: number, width: number, height: number): readonly Bubble[] {
    const blend = 1 - Math.exp(-seconds / 0.55)
    for (const bubble of this.bubbles) {
      bubble.age += seconds
      bubble.rotation += bubble.spin * seconds
      bubble.heading += (Math.sin(bubble.age * 0.7 + bubble.phase) * 0.45
        + Math.cos(bubble.age * 0.29 - bubble.phase) * 0.31) * seconds

      // Fit the center to the viewport even if a resized axis is narrower than the bubble.
      const padding = bubble.radius * 1.02
      const left = Math.min(padding, width / 2)
      const right = width - left
      const top = Math.min(padding, height / 2)
      const bottom = height - top
      const dx = Math.cos(bubble.heading) + 2.4 * edgeSteering(bubble.x, left, right)
      const dy = Math.sin(bubble.heading) + 2.4 * edgeSteering(bubble.y, top, bottom)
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
    return this.bubbles
  }
}
