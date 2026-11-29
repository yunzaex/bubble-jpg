export interface BubbleOptions {
  radius: number
  rotation: number
  speed: number
  blur: number
}

export interface Bubble extends BubbleOptions {
  x: number
  y: number
  age: number
  lifetime: number
  phase: number
  spin: number
  material: number
}

const MAX_BUBBLES = 40
export const MATERIAL_COUNT = 8

export class BubbleField {
  private bubbles: Bubble[] = []

  spawn(x: number, y: number, options: Partial<BubbleOptions> = {}) {
    if (this.bubbles.length === MAX_BUBBLES) this.bubbles.shift()
    const phase = Math.random() * Math.PI * 2
    const radius = options.radius ?? 24 + Math.random() * 46
    this.bubbles.push({
      x, y, radius, phase,
      age: 0,
      lifetime: 8 + Math.random() * 5,
      rotation: options.rotation ?? (Math.random() - 0.5) * 1.3,
      speed: options.speed ?? 14 + Math.random() * 20,
      blur: options.blur ?? Math.max(0, (radius - 42) * 0.055) * Math.random(),
      spin: Math.sin(phase) * 0.23,
      material: Math.floor(Math.random() * MATERIAL_COUNT),
    })
  }

  update(seconds: number, width: number, height: number): readonly Bubble[] {
    for (const bubble of this.bubbles) {
      bubble.age += seconds
      const sway = Math.sin(bubble.age * 1.3 + bubble.phase)
      bubble.x += (sway * 17 + Math.cos(bubble.phase) * 10) * seconds
      bubble.y -= bubble.speed * (1 + sway * 0.22) * seconds
      bubble.rotation += bubble.spin * seconds
    }
    this.bubbles = this.bubbles.filter(({ x, y, radius, age, lifetime }) => {
      const margin = radius * 1.2
      return age < lifetime && x > -margin && x < width + margin && y > -margin && y < height + margin
    })
    return this.bubbles
  }
}
