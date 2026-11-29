import { expect, test } from '@playwright/test'
import { face, frame, hand } from '../fixtures/gestures'

test('shows the Phase 1-A gesture cycle and measurements in the development HUD', async ({ page }) => {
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
  })

  await page.goto('/?debug=true')
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await expect(page.getByRole('button', { name: 'Stop camera' })).toBeVisible()
  await expect(page.getByText('Loading hand and face tracking…')).toHaveCount(0)
  const diagnostics = page.getByLabel('Gesture tracking')
  const send = (timestamp: number, pose: Parameters<typeof hand>[0], expression: 'neutral' | 'pucker' | 'missing') => {
    const sample = frame(timestamp, {
      hands: [hand(pose)],
      handedness: ['Left'],
      faces: expression === 'missing' ? [] : [face(expression === 'pucker' ? 0.22 : 0.02)],
      mouthScores: expression === 'missing' ? undefined : {
        pucker: expression === 'pucker' ? 0.80 : 0.04, funnel: 0.06,
      },
    })
    return page.evaluate((detail) => window.dispatchEvent(new CustomEvent('test-landmark-frame', { detail })), sample)
  }

  await send(0, 'circle', 'neutral')
  await expect(diagnostics).toBeVisible()
  await expect(diagnostics).toContainText('Gesture IDLE')
  await expect(diagnostics).toContainText('Circle yes')
  await expect(diagnostics).toContainText(/Tip [\d.]+\s+Gap [\d.]+\s+Index PIP\/DIP/)
  await send(75, 'circle', 'neutral')
  await send(150, 'circle', 'neutral')
  await expect(diagnostics).toContainText('Gesture READY')

  await send(200, 'circle', 'pucker')
  await send(265, 'circle', 'pucker')
  await send(330, 'circle', 'pucker')
  await expect(diagnostics).toContainText('Gesture BLOWING')
  await expect(diagnostics).toContainText('Mouth held 130 ms')
  await expect(diagnostics).toContainText(/Mouth yes\s+H\/W [\d.]+\s+Pucker 0\.80\s+Funnel 0\.06/)

  await send(400, 'circle', 'missing')
  await expect(diagnostics).toContainText('Gesture BLOWING')
  await expect(diagnostics).toContainText('Mouth —')
  await send(470, 'circle', 'pucker')
  await expect(diagnostics).toContainText('Mouth held 130 ms')
  await send(530, 'circle', 'neutral')
  await expect(diagnostics).toContainText('Gesture RELEASING')
  await send(720, 'point', 'neutral')
  await expect(diagnostics).toContainText('Gesture IDLE')
  await expect(diagnostics).toContainText('Index only yes')
})
