import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

async function mockCamera(page: Page, firstError?: 'NotAllowedError' | 'NotFoundError') {
  await page.addInitScript((failure) => {
    let attempts = 0
    navigator.mediaDevices.getUserMedia = async (options) => {
      if (options?.audio !== false) throw new Error('Camera must request video only')
      attempts++
      if (attempts === 1 && failure) {
        await new Promise<void>((resolve) => {
          document.documentElement.dataset.permissionPending = 'true'
          window.addEventListener('test-permission-result', () => resolve(), { once: true })
        })
        throw new DOMException('Test camera error', failure)
      }
      const canvas = document.createElement('canvas')
      canvas.width = 1280
      canvas.height = 720
      const context = canvas.getContext('2d')!
      context.fillStyle = '#9cabb8'
      context.fillRect(0, 0, canvas.width, canvas.height)
      return canvas.captureStream(30)
    }
  }, firstError)
}

async function mockTracking(page: Page, delayedFailure = false) {
  await page.route('**/src/features/tracking/landmarkers.ts', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `
      let attempts = 0
      export async function loadLandmarkers(signal) {
        if (${delayedFailure} && !signal.aborted && ++attempts === 1) {
          await new Promise((resolve) => {
            document.documentElement.dataset.modelPending = 'true'
            window.addEventListener('test-model-result', resolve, { once: true })
          })
          throw new Error('Test model download error')
        }
        return { hand: { close() {} }, face: { close() {} } }
      }
      export function runTracking() { return () => {} }
    `,
  }))
}

test('shows the landing, permission prompt, denial and a successful retry without developer controls', async ({ page }) => {
  await mockCamera(page, 'NotAllowedError')
  await mockTracking(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'bubble.jpg' })).toBeVisible()
  await expect(page.getByText('your camera stays on your device.')).toBeVisible()
  const creator = page.getByRole('link', { name: 'yunzaex on GitHub (opens in a new tab)' })
  await expect(creator).toHaveAttribute('href', 'https://github.com/yunzaex')
  await expect(creator).toHaveAttribute('target', '_blank')
  await expect(creator).toHaveAttribute('rel', 'noopener noreferrer')
  for (const label of ['make a circle', 'blow a bubble', 'pop it']) {
    await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible()
  }
  await expect(page.getByText('then let it float')).toBeVisible()
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await expect(page.getByRole('status')).toContainText('allow camera access')
  await expect(page.getByRole('button', { name: 'Enable camera' })).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-permission-pending', 'true')
  await page.evaluate(() => window.dispatchEvent(new Event('test-permission-result')))
  await expect(page.getByRole('alert')).toContainText('camera access is off')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('button', { name: 'Stop camera' })).toBeVisible()
  await expect(page.getByLabel('Current filter')).toHaveText('Night Flash')
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeEnabled()
  for (const label of ['Take a photo', 'Record video']) {
    await expect(page.getByRole('button', { name: label })).toBeEnabled()
  }
  await expect(page.getByRole('link', { name: 'yunzaex on GitHub (opens in a new tab)' })).toHaveCount(0)
  await expect(page.getByLabel('Performance and tracking')).toHaveCount(0)
  await expect(page.getByText('Filter Lab', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Renderer lab', { exact: true })).toHaveCount(0)
})

test('shows a device-specific error and recovers without a reload', async ({ page }) => {
  await mockCamera(page, 'NotFoundError')
  await mockTracking(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-permission-pending', 'true')
  await page.evaluate(() => window.dispatchEvent(new Event('test-permission-result')))
  await expect(page.getByRole('alert')).toContainText('no camera found')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('button', { name: 'Stop camera' })).toBeVisible()
})

test('retries gesture detection and opens the guide without restarting the camera or creating a bubble', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 640 })
  await mockCamera(page)
  await mockTracking(page, true)
  await page.goto('/?debug=true')
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await expect(page.getByRole('heading', { name: 'getting things ready...' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-model-pending', 'true')
  const video = page.locator('video')
  const stream = await video.evaluateHandle((element: HTMLVideoElement) => element.srcObject)
  await page.evaluate(() => window.dispatchEvent(new Event('test-model-result')))
  await expect(page.getByRole('alert')).toContainText("something didn't load")
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  const field = page.getByLabel('Bubble interaction')
  await canvas.click({ position: { x: 470, y: 280 } })
  await expect(field).toContainText('Floating 1')
  await page.getByRole('button', { name: 'Retry tracking' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'getting things ready...' })).toHaveCount(0)

  const trigger = page.getByRole('button', { name: 'Gesture guide' })
  const guide = page.getByRole('dialog', { name: 'how to play' })
  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await expect(guide).toBeVisible()
  await expect(guide.getByRole('listitem')).toHaveCount(4)
  await expect(guide.getByRole('button', { name: 'Close guide' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(guide).toHaveCount(0)
  await expect(trigger).toBeFocused()

  await trigger.click()
  await page.mouse.click(480, 320)
  await expect(guide).toHaveCount(0)
  await expect(field).toContainText('Floating 1')
  await trigger.click()
  await trigger.click()
  await expect(guide).toHaveCount(0)
  await trigger.click()
  await guide.getByRole('button', { name: 'Close guide' }).click()
  await expect(guide).toHaveCount(0)
  for (const label of ['Take a photo', 'Record video']) {
    const control = page.getByRole('button', { name: label })
    await expect(control).toBeEnabled()
    const bounds = await control.boundingBox()
    expect(bounds).not.toBeNull()
    await page.mouse.click(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2)
    if (label === 'Record video') {
      await expect(page.getByRole('button', { name: 'Stop recording' })).toBeVisible()
      await page.getByRole('button', { name: 'Stop recording' }).click()
    }
  }
  await expect(field).toContainText('Floating 1')
  expect(await video.evaluate((element: HTMLVideoElement, original) => element.srcObject === original, stream)).toBe(true)
})

test('camera shortcuts, fullscreen, manual controls visibility and idle hide work', async ({ page }) => {
  await mockCamera(page)
  await mockTracking(page)
  await page.addInitScript(() => {
    const stage = HTMLElement.prototype as HTMLElement & { requestFullscreen?: () => Promise<void> }
    stage.requestFullscreen = async function () {
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: this })
      document.dispatchEvent(new Event('fullscreenchange'))
    }
    document.exitFullscreen = async () => {
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
      document.dispatchEvent(new Event('fullscreenchange'))
    }
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await expect(page.getByRole('button', { name: 'Stop camera' })).toBeVisible()
  await page.keyboard.press('f')
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible()
  await page.keyboard.press('f')
  await expect(page.getByRole('button', { name: 'Enter fullscreen' })).toBeVisible()
  await page.getByRole('button', { name: 'Make a bubble' }).focus()
  const [photo] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Space')])
  expect(photo.suggestedFilename()).toMatch(/^bubble-jpg_.*\.jpg$/)
  // The scene button stays focused after the photo shortcut; global shortcuts intentionally ignore focused buttons.
  await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus() })
  await page.keyboard.press('r')
  await expect(page.getByRole('button', { name: 'Stop recording' })).toBeVisible()
  await page.keyboard.press('r')
  await expect(page.getByRole('button', { name: 'Record video' })).toBeVisible()
  await page.keyboard.press('g')
  await expect(page.getByRole('dialog', { name: 'how to play' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'how to play' })).toContainText('Space photo · R record · F fullscreen')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Make a bubble' }).focus()
  await page.keyboard.press('s')
  await expect(page.getByRole('dialog', { name: 'settings' })).toBeVisible()
  const sound = page.getByRole('switch', { name: /Sound effects/ })
  await sound.uncheck()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('bubble-jpg-settings-v1'))).toContain('"soundEnabled":false')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Make a bubble' }).focus()
  await page.keyboard.press('h')
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeHidden()
  await page.keyboard.press('h')
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible()
  await page.waitForTimeout(3200)
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeHidden()
  await page.mouse.move(20, 20)
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible()
})
