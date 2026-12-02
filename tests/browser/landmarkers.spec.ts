import { isAbsolute } from 'node:path'
import { env } from 'node:process'
import { expect, test } from '@playwright/test'

const fixture = env.E2E_CAMERA_FIXTURE
const debugLabel = 'Performance and tracking'

test.use({
  viewport: { width: 960, height: 600 },
  launchOptions: {
    args: fixture ? [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${fixture}`,
    ] : [],
  },
})

test.beforeEach(async ({ page }) => {
  test.skip(!fixture, 'Set E2E_CAMERA_FIXTURE to the Phase 0 Y4M file')
  expect(isAbsolute(fixture!)).toBe(true)
  test.setTimeout(60_000)
  await page.addInitScript(() => {
    const context = CanvasRenderingContext2D.prototype
    context.fill = new Proxy(context.fill, {
      apply(fill, receiver: CanvasRenderingContext2D, args) {
        const { canvas, fillStyle } = receiver
        if (canvas.matches('[data-debug-layer]')) {
          if (fillStyle === '#aaffde') canvas.dataset.debugHands = 'true'
          if (fillStyle === '#fff9b9') canvas.dataset.debugFaces = 'true'
        }
        return Reflect.apply(fill, receiver, args)
      },
    })

    let inferenceFrames = 0
    const compositors = new WeakSet<HTMLCanvasElement>()
    const webglCanvases = new WeakSet<HTMLCanvasElement>()
    const createContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = new Proxy(createContext, {
      apply(target, receiver: HTMLCanvasElement, args) {
        const result = Reflect.apply(target, receiver, args)
        if (args[0] === 'webgl2' && result) webglCanvases.add(receiver)
        return result
      },
    })
    context.drawImage = new Proxy(context.drawImage, {
      apply(drawImage, receiver: CanvasRenderingContext2D, args) {
        if (args[0] instanceof HTMLVideoElement) {
          if (receiver.getTransform().a < 0) compositors.add(receiver.canvas)
          else if (!receiver.canvas.isConnected) document.documentElement.dataset.inferenceFrames = String(++inferenceFrames)
        }
        if (compositors.has(receiver.canvas) && webglCanvases.has(args[0])) {
          document.querySelector<HTMLCanvasElement>('canvas[role="button"]')!.dataset.compositedWebgl = 'true'
        }
        return Reflect.apply(drawImage, receiver, args)
      },
    })
  })
})

test('detects two hands and a face together and restarts after releasing the camera', async ({ page }, testInfo) => {
  await page.goto('/?debug=true')
  const enable = page.getByRole('button', { name: 'Enable camera' })
  await enable.click()
  const debug = page.getByLabel(debugLabel)
  const detection = /Tracking (?!0\.0)\d+\.\d FPS\s+Hands 2\s+Faces 1\s+Pair \d+\.\d ms/
  await expect(debug).toHaveText(detection, { timeout: 25_000 })
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  const overlay = page.locator('canvas[data-debug-layer]')
  await expect(overlay).toHaveAttribute('data-debug-hands', 'true')
  await expect(overlay).toHaveAttribute('data-debug-faces', 'true')
  await expect(canvas).not.toHaveAttribute('data-debug-hands', 'true')
  await expect(canvas).not.toHaveAttribute('data-debug-faces', 'true')
  const samples = await debug.evaluate((element) => new Promise<string[]>((resolve) => {
    const measurements: string[] = []
    const observer = new MutationObserver(() => {
      measurements.push(element.textContent ?? '')
      if (measurements.length < 5) return
      observer.disconnect()
      resolve(measurements)
    })
    observer.observe(element, { childList: true })
  }), undefined, { timeout: 10_000 })
  await testInfo.attach('performance-samples', { body: JSON.stringify(samples, null, 2), contentType: 'application/json' })
  console.log('MediaPipe after first detection:', samples.map((sample) => sample.replace('\n', ' / ')).join(' | '))

  const track = await page.locator('video').evaluateHandle((video: HTMLVideoElement) => (
    (video.srcObject as MediaStream).getVideoTracks()[0]
  ))
  // The performance sampling can outlast the 3-second idle hide; real users reveal controls by moving the pointer.
  await page.mouse.move(20, 20)
  await page.getByRole('button', { name: 'Stop camera' }).click()
  await expect.poll(() => track.evaluate((cameraTrack) => cameraTrack.readyState)).toBe('ended')
  await enable.click()
  await expect(debug).toHaveText(detection, { timeout: 25_000 })
  await canvas.click({ position: { x: 140, y: 315 } })
  await expect(canvas).toHaveAttribute('data-composited-webgl', 'true')
})

for (const path of ['/', '/?debug=false']) {
  test(`extracts real landmarks without display at ${path}`, async ({ page }) => {
    // Observe results at the app's normal inference callback without adding a production hook.
    await page.route('**/src/features/tracking/landmarkers.ts', (route) => route.fulfill({
      contentType: 'text/javascript',
      body: `
        export { loadLandmarkers } from './landmarkers.ts?observe'
        import { runTracking as track } from './landmarkers.ts?observe'

        export function runTracking(video, models, onFrame, onError) {
          return track(video, models, (frame) => {
            onFrame(frame)
            const [left, right] = frame.hands
            const [face] = frame.faces
            if (left?.length === 21 && right?.length === 21 && face?.length === 478 &&
                [left[0], right[0], face[0]].every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)) &&
                Number.isFinite(frame.mouthScores?.pucker) && Number.isFinite(frame.mouthScores?.funnel)) {
              document.documentElement.dataset.receivedLandmarks = 'true'
            }
          }, onError)
        }
      `,
    }))
    await page.goto(path)
    await page.getByRole('button', { name: 'Enable camera' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-received-landmarks', 'true', { timeout: 25_000 })
    const canvas = page.getByRole('button', { name: 'Make a bubble' })
    await expect(page.getByLabel(debugLabel)).toHaveCount(0)
    await expect(page.getByLabel('Gesture tracking')).toHaveCount(0)
    await expect(canvas).not.toHaveAttribute('data-debug-hands', 'true')
    await expect(canvas).not.toHaveAttribute('data-debug-faces', 'true')
  })
}

test('does not display diagnostics in the production build with debug requested', async ({ page }) => {
  await page.goto('http://127.0.0.1:5176/?debug=true&renderLab=true')
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await expect.poll(async () => Number(await page.locator('html').getAttribute('data-inference-frames')), {
    timeout: 25_000,
  }).toBeGreaterThan(2)
  await expect(page.getByRole('button', { name: 'Retry tracking' })).toHaveCount(0)
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  await expect(page.getByLabel(debugLabel)).toHaveCount(0)
  await expect(page.getByLabel('Gesture tracking')).toHaveCount(0)
  await expect(page.getByLabel('Bubble interaction')).toHaveCount(0)
  await expect(page.getByLabel('Webcam diagnostics')).toHaveCount(0)
  await expect(page.getByLabel('Bubble renderer')).toHaveCount(0)
  await canvas.click({ position: { x: 140, y: 315 } })
  await expect(canvas).toHaveAttribute('data-composited-webgl', 'true')
  await expect(canvas).not.toHaveAttribute('data-debug-hands', 'true')
  await expect(canvas).not.toHaveAttribute('data-debug-faces', 'true')
})
