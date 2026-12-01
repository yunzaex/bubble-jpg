import type { Bubble } from '../features/bubbles/bubblePhysics'
import { bubbleBlur } from '../features/bubbles/bubblePhysics'
import { bubbleInteractionConfig } from '../features/bubbles/bubbleInteraction'
import type { DiagnosticEvents } from '../features/diagnostics/diagnosticEvents'
import type { DiagnosticSession } from '../features/diagnostics/diagnosticSession'
import { baseBubbleTextureSize, createBubbleMaterial, highBubbleTextureSize, highestBubbleTextureSize } from './bubbleMaterial'

const spritePadding = 1.05
const wobbleAmount = 0.014

export function bubbleTextureSize(pixelRatio: number) {
  // Choose for the largest supported sprite, so a growing bubble never switches tiers.
  const maxWidth = 2 * bubbleInteractionConfig.maxRadius * spritePadding / (1 - wobbleAmount) * pixelRatio
  if (maxWidth <= baseBubbleTextureSize) return baseBubbleTextureSize
  if (maxWidth <= highBubbleTextureSize) return highBubbleTextureSize
  return highestBubbleTextureSize
}

export interface BubbleRenderer {
  draw(context: CanvasRenderingContext2D, bubbles: readonly Bubble[]): void
}

export class CanvasBubbleRenderer implements BubbleRenderer {
  private materials = new Map<string, HTMLCanvasElement>()
  private softMaterials = new Map<string, HTMLCanvasElement>()
  private reported = new WeakMap<Bubble, { data: DiagnosticEvents['appearance']; at: number; epoch: number }>()

  constructor(private diagnostics?: DiagnosticSession) {}

  draw(context: CanvasRenderingContext2D, bubbles: readonly Bubble[]) {
    if (!bubbles.length) return
    const mode = this.diagnostics?.quality ?? 'sharp'
    const transform = context.getTransform()
    const pixelRatio = Math.max(Math.hypot(transform.a, transform.b), Math.hypot(transform.c, transform.d))
    const textureSize = mode === 'original' ? baseBubbleTextureSize : bubbleTextureSize(pixelRatio)
    for (const bubble of bubbles) {
      const variant = mode === 'fixed' ? 0 : bubble.material
      const focus = mode === 'fixed' ? 0.5 : bubble.focus
      const blur = mode === 'sharp' ? 0 : mode === 'fixed' ? bubbleBlur(bubble.radius, focus) : bubble.blur
      const key = `${variant}:${textureSize}`
      let material = this.materials.get(key)
      if (!material) {
        material = createBubbleMaterial(variant, textureSize)
        this.materials.set(key, material)
      }

      context.save()
      context.translate(bubble.x, bubble.y)
      context.rotate(bubble.rotation)
      const wobble = 1 + wobbleAmount * Math.sin(bubble.age * 2.5 + bubble.phase)
      context.scale(wobble, 1 / wobble)
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      let path: DiagnosticEvents['appearance']['path'] = 'sprite'
      if (blur > 0.3) {
        if (typeof context.filter === 'string') {
          context.filter = `blur(${blur * pixelRatio}px)`
          path = 'canvas-blur'
        } else {
          material = this.softMaterial(material, key)
          path = 'soft-sprite'
        }
      }
      const radius = bubble.radius * spritePadding
      context.drawImage(material, -radius, -radius, radius * 2, radius * 2)
      context.restore()
      if (this.diagnostics?.recording) {
        const previous = this.reported.get(bubble)
        const epoch = this.diagnostics.recordingEpoch
        const displayDpr = window.devicePixelRatio || 1
        const canvasWidth = context.canvas.width
        const canvasHeight = context.canvas.height
        const changedPath = !previous || previous.epoch !== epoch || previous.data.mode !== mode
          || previous.data.path !== path || previous.data.pixelRatio !== pixelRatio
          || previous.data.displayDpr !== displayDpr
          || previous.data.canvasWidth !== canvasWidth || previous.data.canvasHeight !== canvasHeight
        const changedSize = previous && previous.data.radius !== bubble.radius
        if (changedPath || changedSize) {
          const now = performance.now()
          if (changedPath || (previous && now - previous.at >= 250)) {
            const data = {
              ...this.diagnostics.bubbleInfo(bubble), mode, radius: bubble.radius, material: variant,
              originalMaterial: bubble.material, focus, blurCssPx: blur, textureWidth: material.width, pixelRatio,
              displayDpr, canvasWidth, canvasHeight, spriteLongSidePx: radius * 2 * Math.max(wobble, 1 / wobble) * pixelRatio,
              path, appliedBlurPx: path === 'canvas-blur' ? blur * pixelRatio : path === 'sprite' ? 0 : null,
            }
            this.reported.set(bubble, { data, at: now, epoch })
            this.diagnostics.report('appearance', data)
          }
        }
      }
    }
  }

  private softMaterial(source: HTMLCanvasElement, key: string) {
    let material = this.softMaterials.get(key)
    if (!material) {
      material = document.createElement('canvas')
      material.width = material.height = 96
      const context = material.getContext('2d')!
      context.imageSmoothingQuality = 'high'
      context.drawImage(source, 0, 0, material.width, material.height)
      this.softMaterials.set(key, material)
    }
    return material
  }
}
