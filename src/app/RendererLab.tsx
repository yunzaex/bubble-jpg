import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { CanvasBubbleRenderer } from '../engine/bubbleRenderer'
import { WebGLBubbleRenderer } from '../engine/webglBubbleRenderer'
import { createBubble, MATERIAL_COUNT } from '../features/bubbles/bubblePhysics'
import { bubbleInteractionConfig } from '../features/bubbles/bubbleInteraction'

const height = 212
const density = 2
const minRadius = 10
const { maxRadius } = bubbleInteractionConfig

export default function RendererLab() {
  const cpu = useRef<HTMLCanvasElement>(null)
  const gpu = useRef<HTMLCanvasElement>(null)
  const readout = useRef<HTMLOutputElement>(null)
  const settings = useRef({ radius: maxRadius, material: 3, background: '#181a1b', growing: false })
  const growthStart = useRef<number | undefined>(undefined)
  const [status, setStatus] = useState('Initializing WebGL2…')

  function update(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget)
    settings.current = {
      radius: Number(data.get('radius')),
      material: Number(data.get('material')),
      background: String(data.get('background')),
      growing: data.has('growing'),
    }
    const input = event.target as HTMLInputElement
    if (input.name === 'growing') growthStart.current = undefined
  }

  useEffect(() => {
    const canvas2d = cpu.current?.getContext('2d', { alpha: false })
    const canvasGl = gpu.current?.getContext('2d', { alpha: false })
    if (!canvas2d || !canvasGl) return

    const renderer2d = new CanvasBubbleRenderer()
    let rendererGl: WebGLBubbleRenderer | undefined
    let statusText = 'WebGL2 procedural'
    try {
      rendererGl = new WebGLBubbleRenderer()
    } catch (error) {
      console.warn('Renderer lab could not start WebGL2', error)
      statusText = 'WebGL2 unavailable'
    }
    // Report context creation after mount. Drawing parameters stay outside React's frame loop.
    const mountedStatus = requestAnimationFrame(() => setStatus(statusText))
    const bubble = createBubble(0, height / 2, { radius: maxRadius, rotation: 0.19 })
    bubble.phase = 0
    const bubbles = [bubble]
    let previous = ''
    let raf = 0

    function draw(now: number) {
      const { radius, material, background, growing } = settings.current
      const width = Math.min(canvas2d!.canvas.clientWidth, canvasGl!.canvas.clientWidth)
      if (growing) growthStart.current ??= now
      const progress = growing ? ((now - growthStart.current!) % 5_000) / 4_000 : 1
      const visibleRadius = minRadius + (radius - minRadius) * Math.min(progress, 1)
      const key = `${width}:${visibleRadius}:${material}:${background}`
      if (width && key !== previous) {
        previous = key
        bubble.x = width / 2
        bubble.radius = visibleRadius
        bubble.material = material
        for (const target of [canvas2d!, canvasGl!]) {
          const canvas = target.canvas
          if (canvas.width !== width * density || canvas.height !== height * density) {
            canvas.width = width * density
            canvas.height = height * density
          }
          target.setTransform(density, 0, 0, density, 0, 0)
          target.fillStyle = background
          target.fillRect(0, 0, width, height)
        }
        renderer2d.draw(canvas2d!, bubbles)
        if (rendererGl && !rendererGl.composite(canvasGl!, width, height, bubbles)) {
          rendererGl.dispose()
          rendererGl = undefined
          setStatus('WebGL2 context lost')
        }
        if (readout.current) readout.current.value = `${visibleRadius.toFixed(1)} CSS px · DPR 2 backing`
      }
      raf = requestAnimationFrame(draw)
    }

    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(mountedStatus)
      cancelAnimationFrame(raf)
      rendererGl?.dispose()
    }
  }, [])

  return (
    <main className="renderer-lab">
      <a href="?debug=true">Back to webcam</a>
      <h1>Bubble renderer lab</h1>
      <p>Both panels use the same radius, material and 0.19 rad rotation. Canvas backing is fixed at DPR 2.</p>
      <form onChange={update} className="renderer-lab-settings">
        <label>Radius <input type="range" name="radius" min={minRadius} max={maxRadius} defaultValue={maxRadius} /></label>
        <label>Material <select name="material" defaultValue={3}>
          {Array.from({ length: MATERIAL_COUNT }, (_, i) => <option key={i} value={i}>{i}</option>)}
        </select></label>
        <label>Background <select name="background" defaultValue="#181a1b">
          <option value="#181a1b">Dark</option>
          <option value="#d3ccbf">Light</option>
        </select></label>
        <label><input name="growing" type="checkbox" /> Loop growth</label>
        <output ref={readout} aria-label="Lab radius" aria-live="off" />
      </form>
      <div className="renderer-lab-panels">
        <figure>
          <figcaption>Canvas 2D cached material</figcaption>
          <canvas ref={cpu} aria-label="Canvas 2D comparison" />
        </figure>
        <figure>
          <figcaption role="status">{status}</figcaption>
          <canvas ref={gpu} aria-label="WebGL2 comparison" />
        </figure>
      </div>
    </main>
  )
}
