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
  driftPhaseA: number
  driftPhaseB: number
  driftRateA: number
  driftRateB: number
  turnRate: number
  speedPhase: number
  speedRate: number
}

export const bubbleFieldConfig = {
  maxBubbles: 40,
  wallMargin: 90,
  maxStepSeconds: 1 / 60,
  velocityResponseSeconds: 0.9,
  wallSteering: 3.2,
  separationRadiusScale: 0.86,
  separationPadding: 6,
  separationAcceleration: 28,
  maxSpeedScale: 1.45,
}
export const MATERIAL_COUNT = 8
type RandomSource = () => number

export function bubbleBlur(radius: number, focus: number) {
  return Math.max(0, (radius - 42) * 0.055) * focus
}

export function createBubble(
  x: number,
  y: number,
  options: Partial<BubbleOptions> = {},
  random: RandomSource = Math.random,
): Bubble {
  const phase = random() * Math.PI * 2
  const radius = options.radius ?? 24 + random() * 46
  const rotation = options.rotation ?? (random() - 0.5) * 1.3
  const speed = options.speed ?? 10 + random() * 14
  const focus = random()
  return {
    x, y, radius, phase, speed, rotation, focus,
    vx: Math.cos(phase) * speed,
    vy: Math.sin(phase) * speed,
    age: 0,
    heading: phase,
    blur: options.blur ?? bubbleBlur(radius, focus),
    spin: Math.sin(phase) * 0.23,
    material: Math.floor(random() * MATERIAL_COUNT),
    driftPhaseA: random() * Math.PI * 2,
    driftPhaseB: random() * Math.PI * 2,
    driftRateA: 0.11 + random() * 0.08,
    driftRateB: 0.035 + random() * 0.035,
    turnRate: (random() < 0.5 ? -1 : 1) * (0.012 + random() * 0.02),
    speedPhase: random() * Math.PI * 2,
    speedRate: 0.08 + random() * 0.08,
  }
}

function edgeSteering(position: number, low: number, high: number) {
  const range = Math.min(bubbleFieldConfig.wallMargin, (high - low) / 2)
  if (range <= 0) return 0
  const pressure = (distance: number) => {
    const amount = Math.max(0, Math.min(1, 1 - distance / range))
    return amount * amount * (3 - 2 * amount)
  }
  return pressure(position - low) - pressure(high - position)
}

export class BubbleField {
  private bubbles: Bubble[] = []
  private width?: number
  private height?: number

  constructor(private random: RandomSource = () => Math.random()) {}

  get active(): readonly Bubble[] {
    return this.bubbles
  }

  get full() {
    return this.bubbles.length >= bubbleFieldConfig.maxBubbles
  }

  spawn(x: number, y: number, options: Partial<BubbleOptions> = {}) {
    if (this.full) return
    const bubble = createBubble(x, y, options, this.random)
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
    width = Math.max(0, width)
    height = Math.max(0, height)
    this.fitResize(width, height)
    this.constrain(width, height)

    let remaining = Math.max(0, seconds)
    while (remaining > 1e-9) {
      const step = Math.min(remaining, bubbleFieldConfig.maxStepSeconds)
      this.step(step, width, height)
      remaining -= step
    }
    return this.bubbles
  }

  private fitResize(width: number, height: number) {
    if (this.width !== undefined && this.height !== undefined
      && (width !== this.width || height !== this.height)) {
      for (const bubble of this.bubbles) {
        // Preserve composition within the radius-aware field instead of stacking at a new edge.
        bubble.x = remapAxis(bubble.x, bubble.radius, this.width, width)
        bubble.y = remapAxis(bubble.y, bubble.radius, this.height, height)
      }
    }
    this.width = width
    this.height = height
  }

  private constrain(width: number, height: number) {
    for (const bubble of this.bubbles) {
      const { left, right, top, bottom } = bounds(bubble, width, height)
      bubble.x = Math.max(left, Math.min(right, bubble.x))
      bubble.y = Math.max(top, Math.min(bottom, bubble.y))
    }
  }

  private step(seconds: number, width: number, height: number) {
    const count = this.bubbles.length
    const separationX = new Array<number>(count).fill(0)
    const separationY = new Array<number>(count).fill(0)
    // This is a soft local influence, not a hard collision or a layout constraint.
    for (let i = 0; i < count; i++) {
      const first = this.bubbles[i]
      for (let j = i + 1; j < count; j++) {
        const second = this.bubbles[j]
        let dx = second.x - first.x
        let dy = second.y - first.y
        let distance = Math.hypot(dx, dy)
        const separationDistance = (first.radius + second.radius) * bubbleFieldConfig.separationRadiusScale
          + bubbleFieldConfig.separationPadding
        if (distance >= separationDistance) continue
        if (distance < 1e-6) {
          const angle = first.driftPhaseA + second.driftPhaseB + (i + 1) * 1.618 + (j + 1) * 0.618
          dx = Math.cos(angle)
          dy = Math.sin(angle)
          distance = 1
        }
        const pressure = (1 - distance / separationDistance) ** 2
        const x = dx / distance * pressure
        const y = dy / distance * pressure
        separationX[i] -= x
        separationY[i] -= y
        separationX[j] += x
        separationY[j] += y
      }
    }

    const blend = 1 - Math.exp(-seconds / bubbleFieldConfig.velocityResponseSeconds)
    for (let index = 0; index < count; index++) {
      const bubble = this.bubbles[index]
      bubble.age += seconds
      bubble.rotation += bubble.spin * seconds
      // Drift phases are independent from the initial heading; coupling them caused a shared bias.
      bubble.heading = bubble.phase
        + bubble.turnRate * bubble.age
        + 0.65 * (Math.sin(bubble.age * bubble.driftRateA + bubble.driftPhaseA) - Math.sin(bubble.driftPhaseA))
        + 0.38 * (Math.sin(bubble.age * bubble.driftRateB + bubble.driftPhaseB) - Math.sin(bubble.driftPhaseB))

      const { left, right, top, bottom } = bounds(bubble, width, height)
      let directionX = Math.cos(bubble.heading)
        + bubbleFieldConfig.wallSteering * edgeSteering(bubble.x, left, right)
      let directionY = Math.sin(bubble.heading)
        + bubbleFieldConfig.wallSteering * edgeSteering(bubble.y, top, bottom)
      const directionLength = Math.max(1e-6, Math.hypot(directionX, directionY))
      directionX /= directionLength
      directionY /= directionLength

      const speedPulse = 0.9 + 0.1 * Math.sin(bubble.age * bubble.speedRate + bubble.speedPhase)
      const cruiseSpeed = bubble.speed * speedPulse
      let separateX = separationX[index]
      let separateY = separationY[index]
      const separationLength = Math.hypot(separateX, separateY)
      if (separationLength > 1) {
        separateX /= separationLength
        separateY /= separationLength
      }
      const movementScale = Math.min(1, bubble.speed / 10)
      const desiredX = directionX * cruiseSpeed
      const desiredY = directionY * cruiseSpeed
      const previousVx = bubble.vx
      const previousVy = bubble.vy
      bubble.vx += (desiredX - bubble.vx) * blend
      bubble.vy += (desiredY - bubble.vy) * blend
      bubble.vx += separateX * bubbleFieldConfig.separationAcceleration * movementScale * seconds
      bubble.vy += separateY * bubbleFieldConfig.separationAcceleration * movementScale * seconds
      const maxSpeed = bubble.speed * bubbleFieldConfig.maxSpeedScale
      const velocity = Math.hypot(bubble.vx, bubble.vy)
      if (velocity > maxSpeed && maxSpeed >= 0) {
        bubble.vx *= maxSpeed / velocity
        bubble.vy *= maxSpeed / velocity
      }

      const x = bubble.x + (previousVx + bubble.vx) * 0.5 * seconds
      const y = bubble.y + (previousVy + bubble.vy) * 0.5 * seconds
      if (x < left && bubble.vx < 0) bubble.vx *= -0.35
      if (x > right && bubble.vx > 0) bubble.vx *= -0.35
      if (y < top && bubble.vy < 0) bubble.vy *= -0.35
      if (y > bottom && bubble.vy > 0) bubble.vy *= -0.35
      bubble.x = Math.max(left, Math.min(right, x))
      bubble.y = Math.max(top, Math.min(bottom, y))
    }
  }
}

function bounds(bubble: Bubble, width: number, height: number) {
  // Fit the center to the viewport even if a resized axis is narrower than the bubble.
  const padding = bubble.radius * 1.02
  const horizontal = Math.min(padding, width / 2)
  const vertical = Math.min(padding, height / 2)
  return {
    left: horizontal,
    right: width - horizontal,
    top: vertical,
    bottom: height - vertical,
  }
}

function remapAxis(position: number, radius: number, previousSize: number, nextSize: number) {
  const previousPadding = Math.min(radius * 1.02, previousSize / 2)
  const nextPadding = Math.min(radius * 1.02, nextSize / 2)
  const previousRange = previousSize - previousPadding * 2
  const nextRange = nextSize - nextPadding * 2
  const ratio = previousRange > 0 ? (position - previousPadding) / previousRange : 0.5
  return nextPadding + Math.max(0, Math.min(1, ratio)) * nextRange
}
