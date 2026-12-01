export const baseBubbleTextureSize = 256
export const highBubbleTextureSize = 384
export const highestBubbleTextureSize = 512
const TAU = Math.PI * 2
const SPECTRAL_WAVELENGTHS = [650, 530, 455]

function smoothstep(low: number, high: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)))
  return t * t * (3 - 2 * t)
}

function reflection(angle: number, center: number, radius: number, width: number, length: number) {
  const distance = Math.abs(Math.atan2(Math.sin(angle - center), Math.cos(angle - center)))
  return (1 - smoothstep(length * 0.35, length, distance))
    * Math.exp(-((radius / width) ** 2))
}

export function createBubbleMaterial(variant: number, size = baseBubbleTextureSize) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  const texture = context.createImageData(size, size)
  const phase = variant * 1.63
  const tint = 104 + variant * 12

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size * 2.1 - 1.05
      const v = (y + 0.5) / size * 2.1 - 1.05
      const angle = Math.atan2(v, u)
      const radius = Math.hypot(u, v) / (1 + 0.007 * Math.sin(3 * angle + phase))
      if (radius > 1.005) continue

      const edge = smoothstep(0.68, 1, radius)
      const surface = Math.sqrt(Math.max(0, 1 - radius * radius))
      const fade = 1 - smoothstep(0.987, 1.005, radius)
      const thickness = tint + (1 - v) * 76 + 69 * Math.sin(2 * angle + radius * 6 + phase)
        + 30 * Math.sin(4 * angle - radius * 8 + phase)
      const path = 2.67 * thickness * Math.sqrt(1 - (radius / 1.34) ** 2)
      const film = edge * (0.13 + 0.33 * smoothstep(-0.75, 0.85, Math.cos(2 * angle + phase)))
        + 0.034 * Math.max(0, Math.sin(thickness / 39)) * surface

      const brightArc = reflection(angle, -2.12, radius - 0.968, 0.017, 0.62) * 0.72
      const windowReflection = reflection(angle, -2.18, radius - 0.80 - 0.028 * Math.sin(angle * 6 + phase),
        0.055 + 0.014 * Math.cos(angle * 13), 0.45) * (0.32 + 0.28 * smoothstep(-0.6, 0.1, Math.cos(angle * 18 + phase)))
      const secondary = reflection(angle, 0.94, radius - 0.91, 0.045, 0.56) * 0.26
      const glint = reflection(angle, -2.77, radius - 0.89, 0.023, 0.11) * 0.42
      const white = Math.min(0.92, brightArc + windowReflection + secondary + glint)
      const darkRim = Math.exp(-(((radius - 0.982) / 0.009) ** 2)) * (0.12 + 0.19 * Math.max(0, Math.cos(angle * 2)))
      const alpha = film + white * (1 - film) + darkRim * (1 - film) * (1 - white)
      const index = (y * size + x) * 4
      const weight = film * (1 - white)

      for (let channel = 0; channel < 3; channel++) {
        const wave = 0.5 - 0.5 * Math.cos(TAU * path / SPECTRAL_WAVELENGTHS[channel])
        texture.data[index + channel] = (weight * (96 + 157 * wave) + white * 251) / alpha
      }
      texture.data[index + 3] = alpha * fade * 255
    }
  }
  context.putImageData(texture, 0, 0)
  return canvas
}
