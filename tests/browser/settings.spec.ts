import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { DEFAULT_SETTINGS, SETTINGS_KEY } from '../../src/features/settings/settings'
import { coverFrame, mirrorLandmark } from '../../src/features/camera/coordinates'
import { face, frame, hand } from '../fixtures/gestures'

async function setup(page: Page, debug = false) {
  await page.addInitScript(() => {
    const fillText = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = new Proxy(fillText, {
      apply(target, receiver: CanvasRenderingContext2D, args) {
        if (receiver.font.includes('Rokkitt')) {
          const root = document.documentElement
          root.dataset.stampGlyphs = ((root.dataset.stampGlyphs || '') + args[0]).slice(-10)
        }
        return Reflect.apply(target, receiver, args)
      },
    })
    let requests = 0
    navigator.mediaDevices.getUserMedia = async () => {
      document.documentElement.dataset.cameraStarts = String(++requests)
      const source = document.createElement('canvas')
      source.width = 640
      source.height = 360
      const context = source.getContext('2d')!
      const stream = source.captureStream(30)
      function draw() {
        context.fillStyle = '#355776'
        context.fillRect(0, 0, 320, 360)
        context.fillStyle = '#e5ded3'
        context.fillRect(320, 0, 320, 360)
      }
      draw()
      requestAnimationFrame(draw)
      return stream
    }
  })
  await page.route('**/src/features/tracking/landmarkers.ts', (route) => route.fulfill({
    contentType: 'text/javascript', body: `
      export async function loadLandmarkers(signal) {
        signal.throwIfAborted()
        const root = document.documentElement
        root.dataset.modelStarts = String(Number(root.dataset.modelStarts || 0) + 1)
        return { hand: { close() {} }, face: { close() {} } }
      }
      export function runTracking(_video, _models, callback) {
        const receive = (event) => callback(event.detail)
        window.addEventListener('test-settings-frame', receive)
        return () => window.removeEventListener('test-settings-frame', receive)
      }
    `,
  }))
  await page.goto(debug ? '/?debug=true' : '/')
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-model-starts', '1')
}

const panel = (page: Page) => page.getByRole('dialog', { name: 'settings', exact: true })
async function open(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(panel(page)).toBeVisible()
}
async function stored(page: Page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SETTINGS_KEY)
}
async function frames(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
}

test('settings apply immediately, contain focus, persist, reset and keep the same camera and bubbles', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 640 })
  await setup(page, true)
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  const hud = page.getByLabel('Performance and tracking')
  const bubbles = page.getByLabel('Bubble interaction')
  await canvas.click({ position: { x: 480, y: 300 } })
  await expect(bubbles).toContainText('Floating 1')
  const stream = await page.locator('video').evaluateHandle((v: HTMLVideoElement) => v.srcObject)
  await open(page)
  const dialog = panel(page)
  await expect(dialog.getByRole('button', { name: 'Close settings' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(dialog.getByRole('button', { name: 'Reset to default' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Close settings' })).toBeFocused()
  for (const [name, grain] of [['Night Flash', '0.45'], ['Daydream', '0.7'], ['Faded Memory', '0.75'], ['Original', '0']] as const) {
    await dialog.getByRole('button', { name, exact: true }).click()
    await expect(dialog.getByRole('slider', { name: 'Grain', exact: true })).toHaveValue(grain)
    await expect(page.getByLabel('Current filter')).toHaveText(name)
  }
  await expect(hud).toContainText('Filter original · Bypass')
  await expect(dialog.getByRole('slider')).toBeDisabled()
  await dialog.getByRole('button', { name: 'Daydream', exact: true }).click()
  await dialog.getByRole('slider').press('Home')
  await dialog.getByRole('slider').press('ArrowRight')
  await expect(dialog.getByRole('slider')).toHaveValue('0.01')
  await dialog.getByRole('switch', { name: 'Date stamp' }).uncheck()
  await dialog.getByRole('switch', { name: 'Mirror camera' }).uncheck()
  await expect(dialog.getByRole('switch', { name: /Sound effects/ })).toBeDisabled()
  const desired = { ...DEFAULT_SETTINGS, filter: 'daydream', grain: 0.01, showDateStamp: false, mirrorCamera: false }
  await expect.poll(() => stored(page)).toEqual(desired)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeFocused()
  await open(page)
  await page.mouse.click(800, 280)
  await expect(dialog).toHaveCount(0)
  await open(page)
  await dialog.getByRole('button', { name: 'Close settings' }).click()
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeFocused()
  await expect(bubbles).toContainText('Floating 1')
  await expect(page.locator('html')).toHaveAttribute('data-camera-starts', '1')
  await expect(page.locator('html')).toHaveAttribute('data-model-starts', '1')
  expect(await page.locator('video').evaluate((v: HTMLVideoElement, original) => v.srcObject === original, stream)).toBe(true)
  await page.getByRole('button', { name: 'Stop camera' }).click()
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await open(page)
  await expect(dialog.getByRole('slider')).toHaveValue('0.01')
  await expect(dialog.getByRole('switch', { name: 'Mirror camera' })).not.toBeChecked()
  await page.reload()
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await open(page)
  await expect(dialog.getByRole('slider')).toHaveValue('0.01')
  await expect(dialog.getByRole('switch', { name: 'Date stamp' })).not.toBeChecked()
  await dialog.getByRole('button', { name: 'Reset to default' }).click()
  await expect.poll(() => stored(page)).toEqual(DEFAULT_SETTINGS)
  await expect(dialog.getByRole('button', { name: 'Night Flash', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByRole('slider')).toHaveValue('0.45')
  await expect(dialog.getByRole('switch', { name: 'Date stamp' })).toBeChecked()
  await expect(dialog.getByRole('switch', { name: 'Mirror camera' })).toBeChecked()
})

test('lab experiments never enter storage and service actions replace the temporary preview', async ({ page }) => {
  await setup(page, true)
  await page.getByText('Filter Lab', { exact: true }).click()
  await page.getByRole('slider', { name: 'Exposure (EV)', exact: true }).press('End')
  await page.getByRole('button', { name: 'Compare Original' }).click()
  await expect(page.getByLabel('Current filter')).toHaveText('Original')
  await expect.poll(() => stored(page)).toEqual(DEFAULT_SETTINGS)
  await open(page)
  await panel(page).getByRole('button', { name: 'Night Flash', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('slider', { name: 'Exposure (EV)', exact: true })).toHaveValue('0.3')
  await expect(page.getByLabel('Current filter')).toHaveText('Night Flash')
  await expect.poll(() => stored(page)).toEqual(DEFAULT_SETTINGS)
})

for (const corrupt of ['{bad', JSON.stringify({ filter: 'unknown', grain: -5, mirrorCamera: 'false' }), JSON.stringify({ filter: 'daydream', grain: 'bad', showDateStamp: false })]) {
  test(`repairs saved data ${corrupt}`, async ({ page }) => {
    await page.addInitScript(({ key, corrupt }) => { localStorage.setItem(key, corrupt) }, { key: SETTINGS_KEY, corrupt })
    await setup(page)
    await open(page)
    const expected = corrupt.includes('daydream') ? { ...DEFAULT_SETTINGS, filter: 'daydream', grain: 0.7, showDateStamp: false }
      : { ...DEFAULT_SETTINGS, grain: corrupt.includes('unknown') ? 0 : 0.45 }
    await expect.poll(() => stored(page)).toEqual(expected)
    await expect(panel(page).getByRole('slider')).toHaveValue(String(expected.grain))
  })
}

test('works for a visit even when localStorage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Denied', 'SecurityError') } })
  })
  await setup(page)
  await open(page)
  await panel(page).getByRole('button', { name: 'Daydream', exact: true }).click()
  await expect(page.getByLabel('Current filter')).toHaveText('Daydream')
  await panel(page).getByRole('button', { name: 'Reset to default' }).click()
  await expect(page.getByLabel('Current filter')).toHaveText('Night Flash')
})

for (const dpr of [1, 2, 3]) test.describe(`date and mirror DPR ${dpr}`, () => {
  test.use({ viewport: { width: 760, height: 520 }, deviceScaleFactor: dpr, timezoneId: 'Pacific/Honolulu' })
  test('composites local Rokkitt dates after filters in Canvas, JPEG and stream; resizes and mirrors only the camera', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-01T02:30:00Z'))
    await setup(page)
    const canvas = page.getByRole('button', { name: 'Make a bubble' })
    await page.evaluate(() => document.fonts.load('500 24px Rokkitt', '0123456789/'))
    const scan = () => canvas.evaluate((c: HTMLCanvasElement) => {
      const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      let amber = 0
      for (let i = 0; i < data.length; i += 4) if (data[i] === 230 && data[i + 1] === 163 && data[i + 2] === 74) amber++
      return amber
    })
    await expect.poll(scan).toBeGreaterThan(20)
    await expect.poll(async () => (await page.locator('html').getAttribute('data-stamp-glyphs'))?.split('').reverse().join('')).toBe('2026/11/30')
    await expect(page.locator('time')).toHaveCount(0)
    await expect(page.getByLabel('Performance and tracking')).toHaveCount(0)
    await open(page)
    const dialog = panel(page)
    await dialog.getByRole('button', { name: 'Original', exact: true }).click()
    await frames(page)
    const originalAmber = await scan()
    await dialog.getByRole('button', { name: 'Faded Memory', exact: true }).click()
    await dialog.getByRole('slider').press('End')
    await frames(page)
    expect(await scan()).toBe(originalAmber)
    const capture = await canvas.evaluate(async (c: HTMLCanvasElement) => {
      function amber(source: CanvasImageSource) {
        const copy = document.createElement('canvas')
        copy.width = c.width
        copy.height = c.height
        const ctx = copy.getContext('2d')!
        ctx.drawImage(source, 0, 0)
        const data = ctx.getImageData(0, 0, copy.width, copy.height).data
        let count = 0
        for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i] - 230) < 30 && Math.abs(data[i + 1] - 163) < 30 && Math.abs(data[i + 2] - 74) < 30) count++
        const left = [...ctx.getImageData(copy.width * 0.1, copy.height * 0.3, 1, 1).data].slice(0, 3)
        return { count, left }
      }
      const blob = await new Promise<Blob>((resolve) => c.toBlob((b) => resolve(b!), 'image/jpeg', 1))
      const bitmap = await createImageBitmap(blob)
      const jpeg = amber(bitmap)
      bitmap.close()
      const stream = c.captureStream(30)
      const video = document.createElement('video')
      video.muted = true
      video.srcObject = stream
      try {
        await video.play()
        await new Promise<void>((resolve) => video.requestVideoFrameCallback(() => resolve()))
        return { jpeg, stream: amber(video), type: blob.type }
      } finally {
        stream.getTracks().forEach((track) => track.stop())
        video.pause()
        video.srcObject = null
      }
    })
    expect(capture.type).toBe('image/jpeg')
    expect(capture.jpeg.count).toBeGreaterThan(20)
    expect(capture.stream.count).toBeGreaterThan(20)
    await dialog.getByRole('switch', { name: 'Date stamp' }).uncheck()
    await expect.poll(scan).toBe(0)
    await dialog.getByRole('button', { name: 'Original', exact: true }).click()
    function leftPixel() {
      return canvas.evaluate((c: HTMLCanvasElement) => [...c.getContext('2d')!.getImageData(c.width * 0.1, c.height * 0.3, 1, 1).data].slice(0, 3))
    }
    await expect.poll(async () => Math.max(...(await leftPixel()).map((v, i) => Math.abs(v - [229, 222, 211][i])))).toBeLessThanOrEqual(2)
    await dialog.getByRole('switch', { name: 'Mirror camera' }).uncheck()
    await expect.poll(async () => Math.max(...(await leftPixel()).map((v, i) => Math.abs(v - [53, 87, 118][i])))).toBeLessThanOrEqual(2)
    const unmirroredExport = await canvas.evaluate(async (c: HTMLCanvasElement) => {
      const blob = await new Promise<Blob>((resolve) => c.toBlob((b) => resolve(b!), 'image/jpeg', 1))
      const bitmap = await createImageBitmap(blob)
      const copy = document.createElement('canvas')
      copy.width = c.width
      copy.height = c.height
      const ctx = copy.getContext('2d')!
      const sample = (source: CanvasImageSource) => {
        ctx.drawImage(source, 0, 0)
        const data = ctx.getImageData(0, 0, copy.width, copy.height).data
        let amber = 0
        for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i] - 230) < 30 && Math.abs(data[i + 1] - 163) < 30 && Math.abs(data[i + 2] - 74) < 30) amber++
        return { amber, left: [...ctx.getImageData(copy.width * 0.1, copy.height * 0.3, 1, 1).data].slice(0, 3) }
      }
      const jpeg = sample(bitmap)
      bitmap.close()
      const stream = c.captureStream(30)
      const video = document.createElement('video')
      video.muted = true
      video.srcObject = stream
      try {
        await video.play()
        await new Promise<void>((resolve) => video.requestVideoFrameCallback(() => resolve()))
        return { jpeg, stream: sample(video) }
      } finally {
        stream.getTracks().forEach((t) => t.stop())
        video.pause()
        video.srcObject = null
      }
    })
    for (const output of Object.values(unmirroredExport)) {
      expect(output.amber).toBe(0)
      output.left.forEach((v, i) => expect(Math.abs(v - [53, 87, 118][i])).toBeLessThanOrEqual(3))
    }
    await dialog.getByRole('switch', { name: 'Date stamp' }).check()
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 320, height: 480 })
    await expect(canvas).toHaveAttribute('width', String(320 * dpr))
    await expect.poll(scan).toBeGreaterThan(10)
    await expect.poll(async () => Math.max(...(await leftPixel()).map((v, i) => Math.abs(v - [53, 87, 118][i])))).toBeLessThanOrEqual(2)
    await expect(page.locator('html')).toHaveAttribute('data-model-starts', '1')
  })
})

test('uses the same mirrored coordinates for hand/face overlays, film and growing bubbles', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 })
  await setup(page, true)
  const send = async (timestamp: number, pucker: boolean) => {
    const sample = frame(timestamp, { hands: [hand('circle', { offset: 0.6 })], faces: [face(pucker ? 0.1 : 0.5)],
      mouthScores: { pucker: pucker ? 0.8 : 0, funnel: 0 }, handedness: ['Right'] })
    await page.evaluate((sample) => window.dispatchEvent(new CustomEvent('test-settings-frame', { detail: sample })), sample)
    await frames(page)
  }
  await send(0, false)
  await send(160, false)
  const bubbles = page.getByLabel('Bubble interaction')
  await expect(bubbles).toContainText('Film yes')
  const anchor = async () => (await bubbles.textContent())!.match(/Anchor (\d+),(\d+)/)!.slice(1).map(Number)
  const before = await anchor()
  async function overlayAt(mirrored: boolean) {
    const view = coverFrame(640, 360, 640, 360, mirrored)
    const points = [hand('circle', { offset: 0.6 })[4], face(0.5)[234]].map((p) => mirrorLandmark(p, view))
    return page.locator('canvas[data-debug-layer]').evaluate((c: HTMLCanvasElement, points) => points.map(({ x, y }) => {
      const ctx = c.getContext('2d')!
      return [...ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data].slice(0, 3)
    }), points)
  }
  for (const [actual, expected] of (await overlayAt(true)).map((value, i) => [value, [[170, 255, 222], [255, 249, 185]][i]])) {
    actual.forEach((v, i) => expect(Math.abs(v - expected[i])).toBeLessThanOrEqual(1))
  }
  await open(page)
  await panel(page).getByRole('switch', { name: 'Mirror camera' }).uncheck()
  await expect.poll(anchor).toEqual([640 - before[0], before[1]])
  for (const [actual, expected] of (await overlayAt(false)).map((value, i) => [value, [[170, 255, 222], [255, 249, 185]][i]])) {
    actual.forEach((v, i) => expect(Math.abs(v - expected[i])).toBeLessThanOrEqual(1))
  }
  await page.keyboard.press('Escape')
  await send(225, true)
  await send(355, true)
  await expect(page.getByLabel('Gesture tracking')).toContainText('Gesture BLOWING')
  const radius = (await bubbles.textContent())!.match(/Growth ([\d.]+) px/)![1]
  await open(page)
  await panel(page).getByRole('switch', { name: 'Mirror camera' }).check()
  await expect.poll(anchor).toEqual(before)
  await expect(bubbles).toContainText(`Growth ${radius} px`)
  await expect(page.getByLabel('Gesture tracking')).toContainText('Gesture BLOWING')
  await expect(page.locator('html')).toHaveAttribute('data-model-starts', '1')
})

test('captures the compact panel on light/dark camera backgrounds and small windows', async ({ page }, info) => {
  await page.setViewportSize({ width: 960, height: 640 })
  await setup(page)
  await open(page)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: info.outputPath('settings-desktop.png'), animations: 'disabled' })
  for (const size of [{ width: 320, height: 480 }, { width: 568, height: 260 }]) {
    await page.setViewportSize(size)
    const bounds = (await panel(page).boundingBox())!
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.y).toBeGreaterThanOrEqual(0)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(size.width)
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(size.height)
    await panel(page).getByRole('button', { name: 'Reset to default' }).scrollIntoViewIfNeeded()
    await expect(panel(page).getByRole('button', { name: 'Reset to default' })).toBeInViewport()
    await page.screenshot({ path: info.outputPath(`settings-${size.width}.png`), animations: 'disabled' })
  }
})

for (const mirrored of [true, false]) test(`aligns index collision with the cropped camera, mirror ${mirrored}`, async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 640 })
  await setup(page, true)
  if (!mirrored) {
    await open(page)
    await panel(page).getByRole('switch', { name: 'Mirror camera' }).uncheck()
    await page.keyboard.press('Escape')
  }
  await page.locator('.diagnostic-panel > summary').click()
  const points = hand('point', { offset: 0.6 }).map((p) => ({ ...p, y: p.y + 0.15 }))
  const tip = mirrorLandmark(points[8], coverFrame(640, 360, 400, 640, mirrored))
  await page.getByRole('button', { name: 'Make a bubble' }).click({ position: tip })
  await expect(page.getByLabel('Bubble interaction')).toContainText('Floating 1')
  for (const timestamp of [0, 80, 160]) {
    const sample = frame(timestamp, { hands: [points], handedness: ['Right'] })
    await page.evaluate((sample) => window.dispatchEvent(new CustomEvent('test-settings-frame', { detail: sample })), sample)
    await frames(page)
  }
  await expect(page.getByLabel('Bubble interaction')).toContainText('Floating 0')
  await expect(page.getByLabel('Bubble interaction')).toContainText(/Last hit \d+,\d+/)
})

test('waits for the actual timestamp font without drawing a fallback face', async ({ page }) => {
  let release!: () => void
  const ready = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/rokkitt-latin-500-normal.woff2', async (route) => { await ready; await route.continue() })
  await setup(page)
  await frames(page)
  await expect(page.locator('html')).not.toHaveAttribute('data-stamp-glyphs')
  release()
  await expect(page.locator('html')).toHaveAttribute('data-stamp-glyphs', /[0-9/]{10}/)
  await expect(page.getByRole('button', { name: 'Stop camera' })).toBeVisible()
})

test('keeps date placement stable through a live DPR change without restarting tracking', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 520 })
  await setup(page)
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  const browser = await page.context().newCDPSession(page)
  const bounds: { x: number; y: number }[] = []
  try {
    for (const dpr of [1, 3, 2]) {
      await browser.send('Emulation.setDeviceMetricsOverride', { width: 760, height: 520, deviceScaleFactor: dpr, mobile: false })
      await expect(canvas).toHaveAttribute('width', String(760 * dpr))
      await expect.poll(() => canvas.evaluate((c: HTMLCanvasElement) => {
        const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
        return data.some((v, i) => i % 4 === 0 && v === 230 && data[i + 1] === 163 && data[i + 2] === 74)
      })).toBe(true)
      bounds.push(await canvas.evaluate((c: HTMLCanvasElement) => {
        const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
        let x = 0, y = 0
        for (let i = 0; i < data.length; i += 4) if (data[i] === 230 && data[i + 1] === 163 && data[i + 2] === 74) {
          x = Math.max(x, i / 4 % c.width)
          y = Math.max(y, Math.floor(i / 4 / c.width))
        }
        return { x: x / (c.width / 760), y: y / (c.height / 520) }
      }))
    }
    for (const point of bounds) {
      expect(point.x).toBeGreaterThan(730)
      expect(point.x).toBeLessThanOrEqual(736)
      expect(point.y).toBeGreaterThan(470)
      expect(point.y).toBeLessThanOrEqual(486)
      expect(Math.abs(point.x - bounds[0].x)).toBeLessThan(2)
      expect(Math.abs(point.y - bounds[0].y)).toBeLessThan(2)
    }
    await expect(page.locator('html')).toHaveAttribute('data-model-starts', '1')
    await expect(page.locator('html')).toHaveAttribute('data-camera-starts', '1')
  } finally { await browser.detach() }
})
