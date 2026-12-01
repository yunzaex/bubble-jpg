import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { DiagnosticEvent } from '../../src/features/diagnostics/diagnosticEvents'
import { edgeOnCircle, face, frame, hand } from '../fixtures/gestures'

test.use({ deviceScaleFactor: 2 })
const nearOffset = 0.60

async function startTracking(page: Page, path: string, useCanvas2d = false) {
  await page.setViewportSize({ width: 640, height: 360 })
  await page.route('**/src/features/tracking/landmarkers.ts', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `
      const model = { close() {} }
      export async function loadLandmarkers() { return { hand: model, face: model } }
      export function runTracking(_video, _models, onFrame) {
        const receive = (event) => onFrame(event.detail)
        window.addEventListener('test-landmark-frame', receive)
        return () => window.removeEventListener('test-landmark-frame', receive)
      }
    `,
  }))
  await page.addInitScript(() => {
    const source = document.createElement('canvas')
    source.width = 640
    source.height = 360
    const context = source.getContext('2d')!
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = source.captureStream(30)
      requestAnimationFrame(() => context.fillRect(0, 0, source.width, source.height))
      return stream
    }

    const drawing = CanvasRenderingContext2D.prototype
    const compositors = new WeakSet<HTMLCanvasElement>()
    function readout(context: CanvasRenderingContext2D) {
      if (compositors.has(context.canvas)) return document.querySelector<HTMLCanvasElement>('canvas[role="button"]')
      return null
    }
    const glLayers = new WeakMap<HTMLCanvasElement, WebGL2RenderingContext>()
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
      apply(target, receiver: HTMLCanvasElement, args) {
        const context = Reflect.apply(target, receiver, args)
        if (args[0] === 'webgl2' && context) glLayers.set(receiver, context)
        return context
      },
    })
    const instances = new WeakMap<WebGL2RenderingContext, Float32Array>()
    const glPrototype = WebGL2RenderingContext.prototype
    glPrototype.bufferSubData = new Proxy(glPrototype.bufferSubData, {
      apply(target, receiver: WebGL2RenderingContext, args) {
        if (args[2] instanceof Float32Array) instances.set(receiver, args[2])
        return Reflect.apply(target, receiver, args)
      },
    })
    let webgl: WebGL2RenderingContext | undefined
    let loseContext: WEBGL_lose_context | null | undefined
    window.addEventListener('test-lose-bubble-context', () => {
      loseContext = webgl?.getExtension('WEBGL_lose_context')
      loseContext?.loseContext()
    })
    window.addEventListener('test-restore-bubble-context', () => loseContext?.restoreContext())
    const sprites = new WeakMap<HTMLCanvasElement, number>()
    let spriteCount = 0
    drawing.clip = new Proxy(drawing.clip, {
      apply(clip, receiver: CanvasRenderingContext2D, args) {
        const canvas = readout(receiver)
        if (canvas) canvas.dataset.filmDrawn = 'true'
        return Reflect.apply(clip, receiver, args)
      },
    })
    drawing.drawImage = new Proxy(drawing.drawImage, {
      apply(drawImage, receiver: CanvasRenderingContext2D, args) {
        if (args[0] instanceof HTMLVideoElement && receiver.getTransform().a < 0) compositors.add(receiver.canvas)
        const canvas = readout(receiver)
        if (canvas && args[0] instanceof HTMLCanvasElement) {
          const sprite = args[0]
          if (!sprites.has(sprite)) sprites.set(sprite, ++spriteCount)
          canvas.dataset.bubbleDrawn = 'true'
          canvas.dataset.sprite = String(sprites.get(sprite))
          const gl = glLayers.get(sprite)
          if (gl) {
            webgl = gl
            canvas.dataset.bubbleRenderer = 'webgl2'
            canvas.dataset.diameter = String((instances.get(gl)?.[2] ?? 0) * 2.1)
            return Reflect.apply(drawImage, receiver, args)
          }
          canvas.dataset.bubbleRenderer = 'canvas2d'
          canvas.dataset.textureWidth = String(sprite.width)
          canvas.dataset.diameter = String(args[3])
          canvas.dataset.smoothing = receiver.imageSmoothingQuality
          canvas.dataset.filter = receiver.filter
        }
        return Reflect.apply(drawImage, receiver, args)
      },
    })
    drawing.stroke = new Proxy(drawing.stroke, {
      apply(stroke, receiver: CanvasRenderingContext2D, args) {
        const canvas = readout(receiver)
        if (canvas && receiver.strokeStyle === '#e8f1ef') {
          canvas.dataset.popDrawn = 'true'
        }
        return Reflect.apply(stroke, receiver, args)
      },
    })
  })

  await page.goto(path)
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await expect(page.getByRole('button', { name: 'Stop camera' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'getting things ready...' })).toHaveCount(0)
  if (useCanvas2d) {
    await page.getByRole('button', { name: 'Use Canvas 2D' }).click()
    await expect(page.getByLabel('Bubble renderer')).toHaveText('Canvas 2D')
  }
  return (
    timestamp: number,
    pose: Parameters<typeof hand>[0] | ReturnType<typeof hand> | 'missing',
    expression: 'neutral' | 'pucker' | 'missing',
    offset = nearOffset,
  ) => {
    const sample = frame(timestamp, {
      hands: pose === 'missing' ? [] : [typeof pose === 'string' ? hand(pose, { offset }) : pose],
      handedness: ['Left'],
      faces: expression === 'missing' ? [] : [face(expression === 'pucker' ? 0.22 : 0.02)],
      mouthScores: expression === 'missing' ? undefined : {
        pucker: expression === 'pucker' ? 0.80 : 0.04, funnel: 0.06,
      },
    })
    return page.evaluate((detail) => window.dispatchEvent(new CustomEvent('test-landmark-frame', { detail })), sample)
  }
}

test('shows the Phase 1-A gesture cycle and bubble interaction in the development HUD', async ({ page }) => {
  const send = await startTracking(page, '/?debug=true')
  const diagnostics = page.getByLabel('Gesture tracking')
  const bubbles = page.getByLabel('Bubble interaction')
  const canvas = page.getByRole('button', { name: 'Make a bubble' })

  await send(0, 'circle', 'neutral')
  await expect(diagnostics).toBeVisible()
  await expect(diagnostics).toContainText('Gesture IDLE')
  await expect(diagnostics).toContainText('Circle yes')
  await expect(diagnostics).toContainText(/Tip [\d.]+\s+Gap [\d.]+\s+Index PIP\/DIP/)
  await send(75, 'circle', 'neutral')
  await send(150, 'circle', 'neutral')
  await expect(diagnostics).toContainText('Gesture READY')
  await expect(bubbles).toContainText('Film yes   Growth —   Floating 0')
  await expect(bubbles).toContainText(/Anchor \d+,\d+/)
  await expect(canvas).toHaveAttribute('data-film-drawn', 'true')

  await send(200, 'circle', 'pucker')
  await send(265, 'circle', 'pucker')
  await send(330, 'circle', 'pucker')
  await expect(diagnostics).toContainText('Gesture BLOWING')
  await expect(diagnostics).toContainText('Mouth held 130 ms')
  await expect(diagnostics).toContainText(/Mouth yes\s+H\/W [\d.]+\s+Pucker 0\.80\s+Funnel 0\.06/)
  await expect(bubbles).toContainText(/Film no\s+Growth [\d.]+ px\s+Floating 0/)
  await expect(canvas).toHaveAttribute('data-bubble-drawn', 'true')
  await expect(canvas).toHaveAttribute('data-bubble-renderer', 'webgl2')
  const initialDiameter = Number(await canvas.getAttribute('data-diameter'))
  await send(380, 'circle', 'pucker')
  await expect(diagnostics).toContainText('Valid growth 50 ms')
  await expect.poll(async () => Number(await canvas.getAttribute('data-diameter'))).toBeGreaterThan(initialDiameter)
  const beforeLoss = await bubbles.textContent()

  await send(430, 'circle', 'missing')
  await expect(diagnostics).toContainText('Gesture BLOWING')
  await expect(diagnostics).toContainText('Mouth —')
  await expect(bubbles).toHaveText(beforeLoss!)
  await send(480, 'circle', 'pucker')
  await expect(diagnostics).toContainText('Mouth held 180 ms')
  await expect(diagnostics).toContainText('Valid growth 50 ms')
  await send(530, 'circle', 'neutral')
  await send(630, 'circle', 'neutral')
  await expect(diagnostics).toContainText('Gesture RELEASING')
  await expect(bubbles).toContainText('Film yes   Growth —   Floating 1')
  const { x, y } = hand('point', { offset: nearOffset })[8]
  await canvas.click({ position: { x: (1 - x) * 640, y: y * 360 } })
  await expect(bubbles).toContainText('Floating 2')
  await send(815, 'point', 'neutral')
  await expect(diagnostics).toContainText('Gesture IDLE')
  await expect(diagnostics).toContainText('Index only yes')
  await expect(bubbles).toContainText('Floating 1')
  await expect(bubbles).toContainText(/Last hit \d+,\d+/)
  await expect(canvas).toHaveAttribute('data-pop-drawn', 'true')
})

test('draws and pops bubbles when debug is disabled', async ({ page }) => {
  const send = await startTracking(page, '/')
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  await send(0, 'circle', 'neutral')
  await send(75, 'circle', 'neutral')
  await send(150, 'circle', 'neutral')
  await expect(canvas).toHaveAttribute('data-film-drawn', 'true')
  await send(200, 'circle', 'pucker')
  await send(265, 'circle', 'pucker')
  await send(330, 'circle', 'pucker')
  await expect(canvas).toHaveAttribute('data-bubble-drawn', 'true')
  await send(395, 'circle', 'neutral')
  await send(495, 'circle', 'neutral')
  const { x, y } = hand('point', { offset: nearOffset })[8]
  await canvas.click({ position: { x: (1 - x) * 640, y: y * 360 } })
  await send(680, 'point', 'neutral')
  await expect(canvas).toHaveAttribute('data-pop-drawn', 'true')
  await expect(page.getByLabel('Bubble interaction')).toHaveCount(0)
  await expect(page.getByLabel('Webcam diagnostics')).toHaveCount(0)
})

test('starts in either order near the lips, repeats with a held ring and shares the click material', async ({ page }) => {
  const send = await startTracking(page, '/?debug=true', true)
  const diagnostics = page.getByLabel('Gesture tracking')
  const bubbles = page.getByLabel('Bubble interaction')
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  await page.evaluate(() => { Math.random = () => 0.8 })
  await canvas.click({ position: { x: 120, y: 225 } })
  await expect(canvas).toHaveAttribute('data-texture-width', '384')
  await expect(canvas).toHaveAttribute('data-smoothing', 'high')
  await expect(canvas).toHaveAttribute('width', '1280')
  const clickSprite = (await canvas.getAttribute('data-sprite'))!
  const clickFilter = (await canvas.getAttribute('data-filter'))!
  const clickDiameter = Number(await canvas.getAttribute('data-diameter'))
  expect(clickFilter).toBe('none')

  await send(0, 'missing', 'pucker')
  await send(130, 'missing', 'pucker')
  await send(200, 'circle', 'pucker', 0.35)
  await send(350, 'circle', 'pucker', 0.35)
  await expect(diagnostics).toContainText('Gesture READY')
  await expect(diagnostics).toContainText('Near no')
  await expect(bubbles).toContainText('Film yes   Growth —   Floating 1')
  await send(410, 'circle', 'pucker', 0.49)
  await send(480, 'circle', 'pucker', nearOffset)
  await expect(diagnostics).toContainText('Gesture BLOWING')
  await expect(diagnostics).toContainText('Valid growth 0 ms')
  await expect(bubbles).toContainText(/Growth [\d.]+ px/)
  const initial = Number(await canvas.getAttribute('data-diameter'))
  const finish = 480 + ((clickDiameter - initial) / 2.1) / 17 * 1000
  for (let t = 600; t < finish; t += 120) await send(t, 'circle', 'pucker')
  await send(finish, 'circle', 'pucker')
  await expect.poll(async () => Number(await canvas.getAttribute('data-diameter'))).toBeCloseTo(clickDiameter, 4)
  await expect(canvas).toHaveAttribute('data-sprite', clickSprite)
  await expect(canvas).toHaveAttribute('data-filter', clickFilter)

  await send(finish + 65, 'circle', 'neutral')
  await send(finish + 165, 'circle', 'neutral')
  await expect(bubbles).toContainText('Film yes   Growth —   Floating 2')
  await expect(canvas).toHaveAttribute('data-sprite', clickSprite)
  await expect.poll(async () => Number(await canvas.getAttribute('data-diameter'))).toBeCloseTo(clickDiameter, 4)
  await send(finish + 345, 'circle', 'neutral')
  await expect(diagnostics).toContainText('Gesture READY')
  await send(finish + 410, 'circle', 'pucker')
  await send(finish + 540, 'circle', 'pucker')
  await expect(diagnostics).toContainText('Gesture BLOWING')
  await expect(bubbles).toContainText('Floating 2')
})

test('draws the first face-front circle when face tracking is absent and keeps it on recovery', async ({ page }) => {
  const send = await startTracking(page, '/?debug=true')
  const diagnostics = page.getByLabel('Gesture tracking')
  const performance = page.getByLabel('Performance and tracking')
  const bubbles = page.getByLabel('Bubble interaction')
  const canvas = page.getByRole('button', { name: 'Make a bubble' })

  await send(0, edgeOnCircle(), 'missing')
  await send(75, edgeOnCircle(), 'missing')
  await send(150, edgeOnCircle(), 'missing')
  await expect(performance).toContainText('Hands 1   Faces 0')
  await expect(diagnostics).toContainText('Circle yes')
  await expect(diagnostics).toContainText('Film hand 1')
  await expect(bubbles).toContainText('Film yes   Growth —   Floating 0')
  await expect(bubbles).toContainText('Film outline narrow')
  await expect(bubbles).toContainText(/Anchor \d+,\d+/)
  await expect(canvas).toHaveAttribute('data-film-drawn', 'true')

  await send(215, edgeOnCircle(), 'neutral')
  await expect(performance).toContainText('Hands 1   Faces 1')
  await expect(bubbles).toContainText('Film yes   Growth —   Floating 0')
  await send(285, 'circle', 'neutral', 0.48)
  await send(350, 'circle', 'neutral', 0.35)
  await expect(bubbles).toContainText('Film outline ring')
  await send(490, 'open', 'neutral', 0.35)
  await expect(diagnostics).toContainText('Circle no')
  await expect(bubbles).toContainText('Film no   Growth —   Floating 0')
})

test('records decisions and appearance, marks by button and keyboard and exports without creating UI bubbles', async ({ page }) => {
  const send = await startTracking(page, '/?debug=true', true)
  const panel = page.getByLabel('Webcam diagnostics')
  const bubbles = page.getByLabel('Bubble interaction')
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  await panel.getByRole('button', { name: 'Start recording' }).focus()
  await page.keyboard.press('Enter')
  await panel.getByRole('button', { name: 'Mark (M)' }).click()
  await page.keyboard.press('m')
  await expect(panel.getByRole('status')).toContainText('2 / 12 markers')

  await send(0, 'open', 'neutral')
  await send(75, 'circle', 'neutral')
  await send(150, 'circle', 'neutral')
  await send(225, 'circle', 'neutral')
  await send(300, 'circle', 'neutral')
  await expect(panel.getByText('Film visible', { exact: false })).toBeVisible()
  await expect(panel.getByText('Mouth shape rejected', { exact: false })).toBeVisible()
  await expect(bubbles).toContainText('Floating 0')
  await expect(panel.getByText('Inference samples paused')).toBeVisible()
  await send(375, 'circle', 'pucker')
  await send(450, 'circle', 'pucker')
  await send(525, 'circle', 'pucker')
  await expect(bubbles).toContainText(/Growth [\d.]+ px/)
  await expect(canvas).toHaveAttribute('data-texture-width', '384')
  await panel.getByLabel('Bubble quality').selectOption('fixed')
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await expect.poll(() => canvas.getAttribute('data-filter')).toBe('none')
  await panel.getByLabel('Bubble quality').selectOption('sharp')
  await send(600, 'circle', 'missing')
  await send(675, 'open', 'neutral')
  await send(745, 'open', 'neutral')
  await expect(bubbles).toContainText('Floating 1')
  await page.getByRole('button', { name: 'Use WebGL2' }).click()
  await expect(page.getByLabel('Bubble renderer')).toContainText('WebGL2 · procedural')

  await panel.getByRole('button', { name: 'Stop recording' }).click()
  await page.getByRole('button', { name: 'Stop camera' }).click()
  const event = page.waitForEvent('download')
  await panel.getByRole('button', { name: 'Download JSON' }).click()
  const file = await event
  expect(file.suggestedFilename()).toBe('bubble-jpg-diagnostics.json')
  const path = await file.path()
  expect(path).not.toBeNull()
  const json = await readFile(path!, 'utf8')
  const log = JSON.parse(json) as { markers: object[]; events: DiagnosticEvent[] }
  expect(log.markers).toHaveLength(2)
  expect(log.events).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'circle', data: expect.objectContaining({ result: false, failures: expect.any(Array) }) }),
    expect.objectContaining({ type: 'mouth', data: expect.objectContaining({ result: true, score: 0.8 }) }),
    expect.objectContaining({ type: 'sample', data: expect.objectContaining({ intervalMs: 75, faceChange: 'lost' }) }),
    expect.objectContaining({ type: 'tracking', data: expect.objectContaining({ action: 'stalled', gapMs: expect.any(Number) }) }),
    expect.objectContaining({ type: 'tracking', data: expect.objectContaining({ action: 'resumed', gapMs: expect.any(Number) }) }),
    expect.objectContaining({ type: 'proximity', data: expect.objectContaining({ source: 'cached', distance: null }) }),
    expect.objectContaining({ type: 'transition', data: expect.objectContaining({ to: 'BLOWING', reason: 'growth_conditions_met' }) }),
    expect.objectContaining({ type: 'appearance', data: expect.objectContaining({ mode: 'fixed', material: 0, focus: 0.5, textureWidth: 384 }) }),
    expect.objectContaining({ type: 'appearance', data: expect.objectContaining({ mode: 'sharp', appliedBlurPx: 0 }) }),
    expect.objectContaining({ type: 'appearance', data: expect.objectContaining({ id: 1, path: 'webgl2-procedural', textureWidth: null }) }),
  ]))
  const actions = log.events.filter(({ type }) => type === 'bubble').map(({ data }) => data)
  expect(actions).toEqual([
    expect.objectContaining({ id: 1, action: 'created', source: 'gesture' }),
    expect.objectContaining({ id: 1, action: 'released', source: 'gesture' }),
  ])
  expect(json).not.toMatch(/"(landmarks|hands|faces|x|y|z|image|video|srcObject)"\s*:/)
  await panel.getByRole('button', { name: 'Reset log' }).click()
  await expect(panel.getByRole('button', { name: 'Download JSON' })).toBeDisabled()
})

test('switches renderers without restarting the scene or changing the floating bubbles', async ({ page }) => {
  await startTracking(page, '/?debug=true')
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  const bubbleHud = page.getByLabel('Bubble interaction')
  await canvas.click({ position: { x: 320, y: 185 } })
  await expect(bubbleHud).toContainText('Floating 1')
  await expect(page.getByLabel('Bubble renderer')).toContainText('WebGL2 · procedural')
  await expect(canvas).toHaveAttribute('data-bubble-renderer', 'webgl2')
  const layer = await canvas.getAttribute('data-sprite')
  await page.getByRole('button', { name: 'Use Canvas 2D' }).click()
  await expect(page.getByLabel('Bubble renderer')).toHaveText('Canvas 2D')
  await expect(canvas).toHaveAttribute('data-bubble-renderer', 'canvas2d')
  const cached = await canvas.getAttribute('data-sprite')
  await page.getByRole('button', { name: 'Use WebGL2' }).click()
  await expect(canvas).toHaveAttribute('data-bubble-renderer', 'webgl2')
  await expect(canvas).toHaveAttribute('data-sprite', layer!)
  await page.getByRole('button', { name: 'Use Canvas 2D' }).click()
  await expect(canvas).toHaveAttribute('data-bubble-renderer', 'canvas2d')
  await expect(canvas).toHaveAttribute('data-sprite', cached!)
  await expect(bubbleHud).toContainText('Floating 1')
})

test('falls back to Canvas 2D when WebGL2 is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
      apply(target, receiver, args) {
        return args[0] === 'webgl2' ? null : Reflect.apply(target, receiver, args)
      },
    })
  })
  await startTracking(page, '/?debug=true')
  await expect(page.getByLabel('Bubble renderer')).toHaveText('WebGL2 unavailable · Canvas 2D active')
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  await canvas.click({ position: { x: 320, y: 185 } })
  await expect(canvas).toHaveAttribute('data-bubble-renderer', 'canvas2d')
  await expect(page.getByLabel('Bubble interaction')).toContainText('Floating 1')
})

test('keeps the camera and current bubble through real WebGL context loss and restoration', async ({ page }) => {
  await startTracking(page, '/?debug=true')
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  const video = page.locator('video')
  const renderer = page.getByLabel('Bubble renderer')
  const field = page.getByLabel('Bubble interaction')
  const stream = await video.evaluateHandle((element: HTMLVideoElement) => element.srcObject)
  await canvas.click({ position: { x: 320, y: 185 } })
  await expect(canvas).toHaveAttribute('data-bubble-renderer', 'webgl2')
  const layer = await canvas.getAttribute('data-sprite')
  const diameter = Number(await canvas.getAttribute('data-diameter'))

  await page.evaluate(() => { window.dispatchEvent(new Event('test-lose-bubble-context')) })
  await expect(renderer).toHaveText('WebGL2 context lost · Canvas 2D active')
  await expect(canvas).toHaveAttribute('data-bubble-renderer', 'canvas2d')
  await expect(field).toContainText('Floating 1')
  expect(Number(await canvas.getAttribute('data-diameter'))).toBeCloseTo(diameter, 4)

  await page.setViewportSize({ width: 560, height: 390 })
  await expect(canvas).toHaveAttribute('width', '1120')
  await expect(canvas).toHaveAttribute('height', '780')
  await page.evaluate(() => { window.dispatchEvent(new Event('test-restore-bubble-context')) })
  await expect(renderer).toContainText('WebGL2 · procedural')
  await expect(canvas).toHaveAttribute('data-bubble-renderer', 'webgl2')
  await expect(canvas).toHaveAttribute('data-sprite', layer!)
  await expect(field).toContainText('Floating 1')
  expect(Number(await canvas.getAttribute('data-diameter'))).toBe(diameter)
  expect(await video.evaluate((element: HTMLVideoElement, original) => element.srcObject === original, stream)).toBe(true)
})

test('uses Canvas 2D when WebGL2 shader compilation fails', async ({ page }) => {
  await page.addInitScript(() => {
    WebGL2RenderingContext.prototype.getShaderParameter = () => false
  })
  await startTracking(page, '/?debug=true')
  await expect(page.getByLabel('Bubble renderer')).toHaveText('WebGL2 unavailable · Canvas 2D active')
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  await canvas.click({ position: { x: 320, y: 185 } })
  await expect(canvas).toHaveAttribute('data-bubble-renderer', 'canvas2d')
})

test('draws debug landmarks exclusively on the aligned overlay', async ({ page }) => {
  const send = await startTracking(page, '/?debug=true')
  await send(0, 'open', 'neutral')
  await expect(page.getByLabel('Performance and tracking')).toContainText('Hands 1   Faces 1')
  const dimensions = await page.evaluate(() => {
    return ['canvas[role="button"]', 'canvas[data-debug-layer]'].map((selector) => {
      const canvas = document.querySelector<HTMLCanvasElement>(selector)!
      const bounds = canvas.getBoundingClientRect()
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      let coloredLandmarks = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] && data[i] === 170 && data[i + 1] === 255 && data[i + 2] === 222) coloredLandmarks++
      }
      return { backing: [canvas.width, canvas.height], rect: [bounds.x, bounds.y, bounds.width, bounds.height], coloredLandmarks }
    })
  })
  expect(dimensions[0].backing).toEqual([1280, 720])
  expect(dimensions[1].backing).toEqual(dimensions[0].backing)
  expect(dimensions[1].rect).toEqual(dimensions[0].rect)
  expect(dimensions[0].coloredLandmarks).toBe(0)
  expect(dimensions[1].coloredLandmarks).toBeGreaterThan(0)
})
