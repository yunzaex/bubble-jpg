import { expect, test } from '@playwright/test'

test.use({ deviceScaleFactor: 2 })

test('renders both materials at DPR 2 and lets the same bubble grow in both panels', async ({ page }) => {
  await page.goto('/?debug=true&renderLab=true')
  await expect(page.getByRole('heading', { name: 'Bubble renderer lab' })).toBeVisible()
  await expect(page.getByText('WebGL2 procedural', { exact: true })).toBeVisible()
  const panels = [page.getByLabel('Canvas 2D comparison'), page.getByLabel('WebGL2 comparison')]
  for (const panel of panels) {
    await expect(panel).toHaveAttribute('height', '424')
    await expect.poll(() => panel.evaluate((element: HTMLCanvasElement) => {
      const context = element.getContext('2d')!
      const { data } = context.getImageData(0, 0, element.width, element.height)
      let changedPixels = 0
      for (let i = 0; i < data.length; i += 4) {
        if (Math.abs(data[i] - 24) > 5 || Math.abs(data[i + 1] - 26) > 5 || Math.abs(data[i + 2] - 27) > 5) {
          changedPixels++
        }
      }
      return changedPixels
    })).toBeGreaterThan(10_000)
  }
  const slider = page.getByRole('slider', { name: 'Radius', exact: true })
  await slider.press('Home')
  await expect(page.getByLabel('Lab radius')).toContainText('10.0 CSS px')
  await slider.press('End')
  await page.getByLabel('Loop growth').check()
  await expect(page.getByLabel('Lab radius')).toContainText(/(?:1[1-9]|2[0-9])\.\d CSS px/)
})

test('does not enable the comparison page without the debug parameter', async ({ page }) => {
  await page.goto('/?renderLab=true')
  await expect(page.getByRole('button', { name: 'Enable camera' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Bubble renderer lab' })).toHaveCount(0)
})
