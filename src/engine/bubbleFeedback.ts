import type { BubbleAnchor } from '../features/bubbles/bubbleAnchor'
import { bubbleInteractionConfig } from '../features/bubbles/bubbleInteraction'
import type { BubblePop } from '../features/bubbles/bubbleInteraction'

export function drawSoapFilm(context: CanvasRenderingContext2D, { x, y, radius, outline }: BubbleAnchor) {
  context.save()
  context.beginPath()
  context.moveTo(outline[0].x, outline[0].y)
  for (const point of outline.slice(1)) context.lineTo(point.x, point.y)
  context.closePath()
  context.clip()

  const light = context.createLinearGradient(x - radius, y - radius, x + radius, y + radius)
  light.addColorStop(0, 'rgba(223, 243, 248, 0.38)')
  light.addColorStop(0.30, 'rgba(228, 241, 249, 0.10)')
  light.addColorStop(0.56, 'rgba(240, 239, 230, 0.03)')
  light.addColorStop(1, 'rgba(221, 203, 236, 0.27)')
  context.fillStyle = light
  context.fill()
  context.strokeStyle = 'rgba(235, 247, 248, 0.46)'
  context.lineWidth = 1.3
  context.stroke()
  context.restore()
}

export function drawBubblePops(context: CanvasRenderingContext2D, pops: readonly BubblePop[]) {
  for (const { x, y, radius, contact, age } of pops) {
    const progress = Math.min(1, age / bubbleInteractionConfig.popSeconds)
    const angle = Math.atan2(contact.y - y, contact.x - x)
    const rim = radius * (1 - Math.min(1, progress * 5) * 0.17 + progress * 0.18)
    context.save()
    context.globalAlpha = (1 - progress) ** 1.4 * 0.85
    context.lineWidth = Math.min(2.4, 1.2 + radius * 0.014)
    context.strokeStyle = '#e8f1ef'
    context.beginPath()
    context.arc(x, y, rim, angle + 0.18 + progress * 0.9, angle + 1.75)
    context.moveTo(x + Math.cos(angle + 2.35) * rim, y + Math.sin(angle + 2.35) * rim)
    context.arc(x, y, rim, angle + 2.35, angle + 4.6 - progress * 1.2)
    context.stroke()

    const spread = 1 - (1 - progress) ** 2
    context.fillStyle = 'rgba(232, 247, 249, 0.30)'
    context.strokeStyle = 'rgba(237, 249, 250, 0.56)'
    context.lineWidth = 0.7
    for (let i = 0; i < 8; i++) {
      const direction = angle + i * 2.39996
      const distance = radius * (0.75 + spread * (0.36 + (i % 3) * 0.13))
      const size = Math.max(0.75, Math.min(2.4, radius * (0.022 + (i % 3) * 0.009))) * (1 - progress * 0.4)
      context.beginPath()
      context.ellipse(
        x + Math.cos(direction) * distance,
        y + Math.sin(direction) * distance + progress ** 2 * 6,
        size * 1.24, size, direction, 0, Math.PI * 2,
      )
      context.fill()
      context.stroke()
    }
    context.restore()
  }
}
