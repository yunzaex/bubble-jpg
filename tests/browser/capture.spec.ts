import { expect, test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const artifacts = resolve('artifacts/phase3-c')

test('downloads decodable JPEG and playable recording from the composited canvas', async ({ page }) => {
  mkdirSync(artifacts, { recursive: true })
  await page.setViewportSize({ width: 640, height: 480 })
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#355776'; ctx.fillRect(0, 0, 320, 480)
      ctx.fillStyle = '#e5ded3'; ctx.fillRect(320, 0, 320, 480)
      return canvas.captureStream(30)
    }
  })
  await page.route('**/src/features/tracking/landmarkers.ts', (route) => route.fulfill({ contentType: 'text/javascript', body: `export async function loadLandmarkers(){return {hand:{close(){}},face:{close(){}}}}; export function runTracking(){return ()=>{}}` }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Enable camera' }).click()
  const canvas = page.getByRole('button', { name: 'Make a bubble' })
  await expect(canvas).toBeVisible()
  await page.evaluate(() => document.fonts.load('500 24px Rokkitt', '0123456789/'))
  await canvas.click({ position: { x: 320, y: 220 } })
  const photoEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Take a photo' }).click()
  const photo = await photoEvent
  expect(photo.suggestedFilename()).toMatch(/^bubble-jpg_\d{8}_\d{6}\.jpg$/)
  await photo.saveAs(`${artifacts}/sample.jpg`)
  const image = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)], { type: 'image/jpeg' }))
    const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')!; ctx.drawImage(bitmap, 0, 0)
    return { width: bitmap.width, height: bitmap.height, left: [...ctx.getImageData(60, 150, 1, 1).data].slice(0, 3), right: [...ctx.getImageData(580, 150, 1, 1).data].slice(0, 3) }
  }, [...await (await import('node:fs/promises')).readFile(`${artifacts}/sample.jpg`)])
  expect(image.width).toBe(640); expect(image.height).toBe(480)
  expect(image.left[0]).toBeGreaterThan(image.right[0] + 30)
  await page.getByRole('button', { name: 'Record video' }).click()
  await expect(page.getByLabel('Recording', { exact: true })).toContainText('REC 00:00')
  await page.screenshot({ path: `${artifacts}/recording.png` })
  await page.waitForTimeout(1800)
  const recordingEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Stop recording' }).click()
  const recording = await recordingEvent
  expect(recording.suggestedFilename()).toMatch(/^bubble-jpg_\d{8}_\d{6}\.(webm|mp4)$/)
  const extension = recording.suggestedFilename().split('.').pop()!
  const videoPath = `${artifacts}/sample.${extension}`
  await recording.saveAs(videoPath)
  const data = [...await (await import('node:fs/promises')).readFile(videoPath)]
  const decoded = await page.evaluate(async ({ data, extension }) => {
    const blob = new Blob([new Uint8Array(data)], { type: `video/${extension}` })
    const url = URL.createObjectURL(blob); const video = document.createElement('video'); video.muted = true; video.src = url
    try {
      await video.play()
      await new Promise<void>((resolve) => video.requestVideoFrameCallback(() => resolve()))
      const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight
      const ctx = canvas.getContext('2d')!; ctx.drawImage(video, 0, 0)
      const left = ctx.getImageData(60, 150, 1, 1).data[0], right = ctx.getImageData(580, 150, 1, 1).data[0]
      await new Promise<void>((resolve, reject) => { video.onended = () => resolve(); video.onerror = () => reject(new Error('decode failed')); setTimeout(() => reject(new Error('playback timeout')), 10000) })
      return { width: video.videoWidth, height: video.videoHeight, time: video.currentTime, left, right }
    } finally { URL.revokeObjectURL(url) }
  }, { data, extension })
  expect(decoded.width).toBe(640); expect(decoded.height).toBe(480); expect(decoded.time).toBeGreaterThan(1)
  expect(decoded.left).toBeGreaterThan(decoded.right + 30)
})

test('unsupported recording leaves photo and camera usable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'MediaRecorder', { value: undefined })
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 240
      canvas.getContext('2d')!.fillRect(0, 0, 320, 240)
      return canvas.captureStream(30)
    }
  })
  await page.route('**/src/features/tracking/landmarkers.ts', (route) => route.fulfill({ contentType: 'text/javascript', body: `export async function loadLandmarkers(){return {hand:{close(){}},face:{close(){}}}}; export function runTracking(){return ()=>{}}` }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await page.getByRole('button', { name: 'Record video' }).click()
  await expect(page.getByRole('status')).toContainText('not supported')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Take a photo' }).click()
  expect((await download).suggestedFilename()).toMatch(/\.jpg$/)
  await expect(page.getByRole('button', { name: 'Stop camera' })).toBeVisible()
})
