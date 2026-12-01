import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { filterControls, filterPresets } from '../../src/features/filters/filterPresets'
import type { FilterId, FilterParameters } from '../../src/features/filters/filterPresets'

async function startCamera(page: Page) {
  await page.route('https://storage.googleapis.com/mediapipe-models/**', (route) => route.abort())
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const source = document.createElement('canvas')
      source.width = 640
      source.height = 360
      const ctx = source.getContext('2d')!
      ctx.fillStyle = '#795d46'
      ctx.fillRect(0, 0, 640, 180)
      ctx.fillStyle = '#446578'
      ctx.fillRect(0, 180, 640, 180)
      ctx.fillStyle = '#707070'
      ctx.fillRect(0, 155, 640, 50)
      return source.captureStream(30)
    }
  })
  await page.goto('/?debug=true&filterLab=true')
  await page.getByRole('button', { name: 'Enable camera' }).click()
}

test.use({ viewport: { width: 760, height: 520 }, deviceScaleFactor: 2 })

test('applies all four presets, compares Original without resetting the scene, and downloads lab settings', async ({ page }) => {
  await startCamera(page)
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  const field = page.getByLabel('Bubble interaction')
  const performance = page.getByLabel('Performance and tracking')
  const preset = page.getByLabel('Preset')
  const slider = (label: string) => page.getByRole('slider', { name: label, exact: true })
  const grain = slider('Grain')
  async function expectPresetValues(id: FilterId) {
    for (const key of Object.keys(filterControls) as (keyof FilterParameters)[]) {
      await expect(slider(filterControls[key].label)).toHaveValue(String(filterPresets[id].values[key]))
    }
  }
  const video = page.locator('video')
  const stream = await video.evaluateHandle((element: HTMLVideoElement) => element.srcObject)
  const sample = () => canvas.evaluate((element: HTMLCanvasElement) => {
    const ctx = element.getContext('2d')!
    const position = element.width - 80
    return [150, element.height - 150, Math.floor(element.height / 2)].map((y) => [...ctx.getImageData(position, y, 1, 1).data].slice(0, 3))
  })
  await expect(performance).toContainText('Filter night-flash · GPU')
  await expectPresetValues('night-flash')
  const colors = [await sample()]
  await page.evaluate(() => { Math.random = () => 0.5 })
  await canvas.click({ position: { x: 475, y: 180 } })
  await expect(field).toContainText('Floating 1')
  for (const id of ['daydream', 'faded-memory', 'original'] as const) {
    await preset.selectOption(id)
    await expectPresetValues(id)
    await expect(performance).toContainText(`Filter ${id} · ${id === 'original' ? 'Bypass' : 'GPU'}`)
    colors.push(await sample())
  }
  expect(new Set(colors.map((value) => JSON.stringify(value))).size).toBe(4)
  const original = [[121, 93, 70], [68, 101, 120], [112, 112, 112]]
  for (const [row, values] of colors[3].entries()) {
    for (const [channel, value] of values.entries()) expect(Math.abs(value - original[row][channel])).toBeLessThanOrEqual(2)
  }
  expect(colors[0][2][2]).toBeGreaterThan(colors[0][2][0])
  expect(colors[1][2][0]).toBe(colors[1][2][2])
  expect(colors[2][2][2]).toBeGreaterThan(colors[2][2][0])
  await expect(grain).toBeDisabled()

  await preset.selectOption('daydream')
  await page.getByRole('button', { name: 'Disable grain' }).click()
  await expect(grain).toHaveValue('0')
  await preset.selectOption('faded-memory')
  await expect(grain).toHaveValue('0.75')
  await preset.selectOption('daydream')
  await expect(grain).toHaveValue('0.7')
  await page.getByRole('button', { name: 'Disable grain' }).click()
  await slider('Exposure (EV)').press('End')
  await page.getByRole('button', { name: 'Compare Original' }).click()
  await expect(performance).toContainText('Filter original · Bypass')
  await expect.poll(sample).toEqual(colors[3])
  await page.getByRole('button', { name: 'Show current filter' }).click()
  await expect(performance).toContainText('Filter daydream · GPU')
  expect(await sample()).not.toEqual(colors[1])
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download filter JSON' }).click()
  const file = await (await download).createReadStream()
  expect(file).not.toBeNull()
  const chunks: Buffer[] = []
  for await (const chunk of file!) chunks.push(chunk)
  expect(JSON.parse(Buffer.concat(chunks).toString())).toMatchObject({ preset: 'daydream', values: { exposure: 0.75, grain: 0 } })
  await page.getByRole('button', { name: 'Reset preset' }).click()
  await expectPresetValues('daydream')
  await expect(field).toContainText('Floating 1')
  expect(await video.evaluate((element: HTMLVideoElement, originalStream) => element.srcObject === originalStream, stream)).toBe(true)

  await page.getByRole('button', { name: 'Use Canvas 2D' }).click()
  await expect(page.getByLabel('Bubble renderer')).toHaveText('Canvas 2D')
  await expect(performance).toContainText('Filter daydream · GPU')
  await expect.poll(sample).toEqual(colors[1])
  await expect(field).toContainText('Floating 1')
})

test('grades on the GPU even if the WebGL2 bubble renderer is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
      apply(target, receiver, args) {
        return args[0] === 'webgl2' ? null : Reflect.apply(target, receiver, args)
      },
    })
  })
  await startCamera(page)
  await expect(page.getByLabel('Bubble renderer')).toContainText('Canvas 2D active')
  await expect(page.getByLabel('Performance and tracking')).toContainText('Filter night-flash · GPU')
  await page.getByRole('button', { name: 'Make a bubble' }).click({ position: { x: 500, y: 190 } })
  await expect(page.getByLabel('Bubble interaction')).toContainText('Floating 1')
})

test('retains a Canvas grading approximation when GPU contexts are unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
      apply(target, receiver, args) {
        return args[0] === 'webgl2' || args[0] === 'webgl' ? null : Reflect.apply(target, receiver, args)
      },
    })
  })
  await startCamera(page)
  const hud = page.getByLabel('Performance and tracking')
  await expect(hud).toContainText('Filter night-flash · Canvas 2D approximation')
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  const sample = () => canvas.evaluate((c: HTMLCanvasElement) => [...c.getContext('2d')!.getImageData(400, 150, 1, 1).data])
  const night = await sample()
  await page.getByRole('button', { name: 'Compare Original' }).click()
  await expect(hud).toContainText('Filter original · Bypass')
  expect(await sample()).not.toEqual(night)
})
