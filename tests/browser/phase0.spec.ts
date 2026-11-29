import { expect, test } from '@playwright/test'

test('shows a recoverable permission error', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('Test permission denial', 'NotAllowedError')
    }
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await expect(page.getByRole('alert')).toContainText('Camera permission was denied')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeEnabled()
})

test('mirrors the cover preview, keeps bubbles available after model failure, and stops the stream', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 640 })
  await page.route('https://storage.googleapis.com/mediapipe-models/**', (route) => route.abort())
  await page.addInitScript(() => {
    const source = document.createElement('canvas')
    source.width = 640
    source.height = 360
    const context = source.getContext('2d')!
    context.fillStyle = '#ff0000'
    context.fillRect(0, 0, 320, 360)
    context.fillStyle = '#0000ff'
    context.fillRect(320, 0, 320, 360)

    const stream = source.captureStream(30)
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (constraints?.audio !== false) throw new Error('Camera must request video only')
      return stream
    }
    window.addEventListener('check-track', () => {
      document.documentElement.dataset.track = stream.getVideoTracks()[0].readyState
    })
  })

  await page.goto('/')
  const modelRequest = page.waitForRequest(/\/hand_landmarker\.task$/)
  await page.getByRole('button', { name: 'Enable camera' }).click()
  const canvas = page.locator('canvas[role="button"]')
  await expect(canvas).toBeVisible()
  await expect(canvas).toHaveCSS('height', '640px')
  await expect(canvas).toHaveCSS('width', '400px')
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => {
    const context = element.getContext('2d')!
    return [
      context.getImageData(20, 200, 1, 1).data[2],
      context.getImageData(element.width - 20, 200, 1, 1).data[0],
    ]
  })).toEqual([255, 255])

  await modelRequest
  await expect(page.getByRole('button', { name: 'Retry tracking' })).toBeEnabled()
  await expect(page.getByLabel('Performance and tracking')).toHaveCount(0)
  await canvas.click({ position: { x: 128, y: 320 } })
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => {
    const ratio = element.width / element.clientWidth
    const { data } = element.getContext('2d')!.getImageData(60 * ratio, 250 * ratio, 135 * ratio, 140 * ratio)
    let changedPixels = 0
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] > 30 && data[index + 1] > 30) changedPixels++
    }
    return changedPixels
  })).toBeGreaterThan(20)

  await page.getByRole('button', { name: 'Stop camera' }).click()
  await expect(canvas).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event('check-track')))
  await expect(page.locator('html')).toHaveAttribute('data-track', 'ended')
})
