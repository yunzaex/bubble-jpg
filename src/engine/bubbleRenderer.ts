import type { Bubble } from '../features/bubbles/bubblePhysics'
import { createBubbleMaterial } from './bubbleMaterial'

export interface BubbleRenderer {
  draw(context: CanvasRenderingContext2D, bubbles: readonly Bubble[]): void
}

export class CanvasBubbleRenderer implements BubbleRenderer {
  private materials = new Map<number, HTMLCanvasElement>()
  private softMaterials = new Map<number, HTMLCanvasElement>()

  draw(context: CanvasRenderingContext2D, bubbles: readonly Bubble[]) {
    for (const bubble of bubbles) {
      let material = this.materials.get(bubble.material)
      if (!material) {
        material = createBubbleMaterial(bubble.material)
        this.materials.set(bubble.material, material)
      }

      const pixelRatio = context.getTransform().a
      context.save()
      context.translate(bubble.x, bubble.y)
      context.rotate(bubble.rotation)
      const wobble = 1 + 0.014 * Math.sin(bubble.age * 2.5 + bubble.phase)
      context.scale(wobble, 1 / wobble)
      context.globalAlpha = Math.min(1, (bubble.lifetime - bubble.age) / 1.1)
      if (bubble.blur > 0.3) {
        if (typeof context.filter === 'string') {
          context.filter = `blur(${bubble.blur * pixelRatio}px)`
        } else {
          material = this.softMaterial(material, bubble.material)
        }
      }
      const radius = bubble.radius * 1.05
      context.drawImage(material, -radius, -radius, radius * 2, radius * 2)
      context.restore()
    }
  }

  private softMaterial(source: HTMLCanvasElement, variant: number) {
    let material = this.softMaterials.get(variant)
    if (!material) {
      material = document.createElement('canvas')
      material.width = material.height = 32
      const context = material.getContext('2d')!
      context.imageSmoothingQuality = 'high'
      context.drawImage(source, 0, 0, 32, 32)
      this.softMaterials.set(variant, material)
    }
    return material
  }
}
