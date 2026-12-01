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

    const drawImage = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = new Proxy(drawImage, {
      apply(target, receiver: CanvasRenderingContext2D, args) {
        const result = Reflect.apply(target, receiver, args)
        if (args[0] instanceof HTMLVideoElement && receiver.getTransform().a < 0) {
          const canvas = receiver.canvas
          document.documentElement.dataset.rawMirror = [
            receiver.getImageData(20, 200, 1, 1).data[2],
            receiver.getImageData(canvas.width - 20, 200, 1, 1).data[0],
          ].join(',')
        }
        return result
      },
    })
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
  await expect(page.locator('html')).toHaveAttribute('data-raw-mirror', '255,255')
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => {
    const context = element.getContext('2d')!
    const left = context.getImageData(20, 200, 1, 1).data
    const right = context.getImageData(element.width - 20, 200, 1, 1).data
    return left[2] > 200 && left[0] < 50 && right[0] > 200 && right[2] < 50
  })).toBe(true)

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

  // Exercise the future export surfaces directly without implementing export UI or recording.
  const output = await canvas.evaluate(async (element: HTMLCanvasElement) => {
    const sample = document.createElement('canvas')
    sample.width = element.width
    sample.height = element.height
    const context = sample.getContext('2d')!
    const composition = (source: CanvasImageSource) => {
      context.drawImage(source, 0, 0)
      const left = [...context.getImageData(20, 200, 1, 1).data].slice(0, 3)
      const right = [...context.getImageData(sample.width - 20, 200, 1, 1).data].slice(0, 3)
      const { data } = context.getImageData(55, 245, 145, 150)
      let bubblePixels = 0
      for (let i = 0; i < data.length; i += 4) if (data[i] > 30 && data[i + 1] > 30) bubblePixels++
      return { left, right, bubblePixels }
    }
    const screen = composition(element)
    const blob = await new Promise<Blob>((resolve, reject) => element.toBlob((result) => {
      if (result) resolve(result)
      else reject(new Error('JPEG encoding failed'))
    }, 'image/jpeg', 0.95))
    const image = await createImageBitmap(blob)
    const jpeg = composition(image)
    image.close()

    const stream = element.captureStream(30)
    const video = document.createElement('video')
    video.muted = true
    video.srcObject = stream
    try {
      await video.play()
      await new Promise<void>((resolve) => video.requestVideoFrameCallback(() => resolve()))
      return { jpeg, frame: composition(video), screen, mime: blob.type }
    } finally {
      for (const track of stream.getTracks()) track.stop()
      video.srcObject = null
    }
  })
  expect(output.mime).toBe('image/jpeg')
  for (const frame of [output.jpeg, output.frame]) {
    expect(frame.left[2]).toBeGreaterThan(200)
    expect(frame.right[0]).toBeGreaterThan(200)
    expect(frame.bubblePixels).toBeGreaterThan(20)
    for (const side of ['left', 'right'] as const) {
      frame[side].forEach((value, channel) => expect(Math.abs(value - output.screen[side][channel])).toBeLessThanOrEqual(10))
    }
  }

  await page.getByRole('button', { name: 'Stop camera' }).click()
  await expect(canvas).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event('check-track')))
  await expect(page.locator('html')).toHaveAttribute('data-track', 'ended')
})
