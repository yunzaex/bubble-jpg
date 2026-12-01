import { expect, test } from '@playwright/test'

for (const dpr of [1, 2, 3]) test.describe(`camera Canvas at DPR ${dpr}`, () => {
  test.use({ viewport: { width: 400, height: 640 }, deviceScaleFactor: dpr })

  test('matches the display pixel grid for the composite and click sprite', async ({ page }) => {
    await page.route('https://storage.googleapis.com/mediapipe-models/**', (route) => route.abort())
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const source = document.createElement('canvas')
        source.width = 640
        source.height = 360
        const context = source.getContext('2d')!
        context.fillRect(0, 0, 640, 360)
        return source.captureStream(30)
      }
    })
    await page.goto('/?debug=true')
    await page.getByRole('button', { name: 'Enable camera' }).click()
    const canvas = page.getByRole('button', { name: 'Make a bubble' })
    await expect(page.getByLabel('Performance and tracking')).toContainText(`Canvas ${400 * dpr}×${640 * dpr}   CSS 400×640   DPR ${dpr.toFixed(2)}/${dpr.toFixed(2)}`)
    await expect(canvas).toHaveAttribute('width', String(400 * dpr))
    await expect(canvas).toHaveAttribute('height', String(640 * dpr))
    const overlay = page.locator('canvas[data-debug-layer]')
    await expect(overlay).toHaveAttribute('width', String(400 * dpr))
    await expect(overlay).toHaveAttribute('height', String(640 * dpr))
    expect(await overlay.boundingBox()).toEqual(await canvas.boundingBox())
    await expect(canvas).toHaveCSS('width', '400px')
    await canvas.click({ position: { x: 140, y: 320 } })
    await expect(page.getByLabel('Bubble interaction')).toContainText('Floating 1')
    await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => {
      const scale = element.width / 400
      const { data } = element.getContext('2d')!.getImageData(60 * scale, 240 * scale, 160 * scale, 160 * scale)
      let litPixels = 0
      for (let i = 0; i < data.length; i += 4) if (data[i] > 25) litPixels++
      return litPixels
    })).toBeGreaterThan(20)
  })
})

test('keeps one texture tier through growth and captures finer detail at DPR 2', async ({ page }, testInfo) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const rendererPath = '/src/engine/bubbleRenderer.ts'
    const materialPath = '/src/engine/bubbleMaterial.ts'
    const physicsPath = '/src/features/bubbles/bubblePhysics.ts'
    const sessionPath = '/src/features/diagnostics/diagnosticSession.ts'
    const { CanvasBubbleRenderer } = await import(rendererPath) as typeof import('../../src/engine/bubbleRenderer')
    const { createBubbleMaterial } = await import(materialPath) as typeof import('../../src/engine/bubbleMaterial')
    const { createBubble, bubbleBlur } = await import(physicsPath) as typeof import('../../src/features/bubbles/bubblePhysics')
    const { DiagnosticSession } = await import(sessionPath) as typeof import('../../src/features/diagnostics/diagnosticSession')

    const diagnostics = new DiagnosticSession()
    const renderer = new CanvasBubbleRenderer(diagnostics)
    const bubble = { ...createBubble(96, 96, { radius: 24, rotation: 0 }), material: 3, phase: 0, focus: 0.8 }
    diagnostics.start()
    function canvas(dpr: number, background = '#17191b') {
      const element = document.createElement('canvas')
      element.width = element.height = 192 * dpr
      const context = element.getContext('2d', { willReadFrequently: true })!
      context.scale(dpr, dpr)
      context.fillStyle = background
      context.fillRect(0, 0, 192, 192)
      return { context, pixels: () => context.getImageData(0, 0, element.width, element.height).data }
    }
    for (const dpr of [1, 1.5, 2, 3]) {
      const { context } = canvas(dpr)
      for (const radius of [24, 50, 80]) {
        bubble.radius = radius
        bubble.blur = bubbleBlur(radius, bubble.focus)
        renderer.draw(context, [bubble])
      }
    }
    const drawn = diagnostics.exportLog().events.flatMap((event) => event.type === 'appearance'
      ? [{ dpr: event.data.pixelRatio, size: event.data.textureWidth, blur: event.data.appliedBlurPx }]
      : [])

    const reference = createBubbleMaterial(bubble.material, 768)
    const comparisons = [24, 80].flatMap((radius) => {
      bubble.radius = radius
      const diameter = radius * 2.1
      return ['#17191b', '#d3ccbf'].map((background) => {
        const target = canvas(2, background)
        target.context.imageSmoothingQuality = 'high'
        target.context.drawImage(reference, 96 - diameter / 2, 96 - diameter / 2, diameter, diameter)
        const expected = target.pixels()
        function error(mode: 'sharp' | 'original', blur: number) {
          diagnostics.setQuality(mode)
          bubble.blur = blur
          const rendered = canvas(2, background)
          renderer.draw(rendered.context, [bubble])
          const pixels = rendered.pixels()
          let difference = 0
          for (let i = 0; i < pixels.length; i++) difference += Math.abs(pixels[i] - expected[i])
          return difference / pixels.length
        }
        return {
          radius, background,
          adaptive: error('sharp', bubbleBlur(radius, bubble.focus)),
          oldSharp: error('original', 0),
          oldBlur: error('original', bubbleBlur(radius, bubble.focus)),
        }
      })
    })
    const fallbackCanvas = canvas(2)
    Object.defineProperty(fallbackCanvas.context, 'filter', { value: undefined })
    diagnostics.setQuality('original')
    renderer.draw(fallbackCanvas.context, [bubble])
    diagnostics.setQuality('sharp')
    renderer.draw(fallbackCanvas.context, [bubble])
    const fallback = diagnostics.exportLog().events.flatMap((event) => event.type === 'appearance'
      ? [{ path: event.data.path, size: event.data.textureWidth }]
      : []).slice(-2)

    return { drawn, comparisons, fallback }
  })
  expect(result.drawn).toEqual([
    { dpr: 1, size: 256, blur: 0 },
    { dpr: 1.5, size: 256, blur: 0 },
    { dpr: 2, size: 384, blur: 0 },
    { dpr: 3, size: 512, blur: 0 },
  ])
  for (const sample of result.comparisons) {
    if (sample.radius === 80) {
      expect(sample.adaptive).toBeLessThan(sample.oldSharp)
      expect(sample.oldSharp).toBeLessThan(sample.oldBlur)
    } else {
      expect(sample.adaptive).toBeLessThanOrEqual(sample.oldSharp + 0.005)
      expect(sample.oldSharp).toBe(sample.oldBlur)
    }
  }
  expect(result.fallback).toEqual([{ path: 'soft-sprite', size: 96 }, { path: 'sprite', size: 384 }])
  await testInfo.attach('pixel-comparison', { body: JSON.stringify(result, null, 2), contentType: 'application/json' })
  console.log('Bubble pixel comparison:', JSON.stringify(result))
})

test('reuses eight material canvases for a 40-bubble scene at DPR 2', async ({ page }, testInfo) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const rendererPath = '/src/engine/bubbleRenderer.ts'
    const physicsPath = '/src/features/bubbles/bubblePhysics.ts'
    const sessionPath = '/src/features/diagnostics/diagnosticSession.ts'
    const { CanvasBubbleRenderer } = await import(rendererPath) as typeof import('../../src/engine/bubbleRenderer')
    const { createBubble, bubbleBlur } = await import(physicsPath) as typeof import('../../src/features/bubbles/bubblePhysics')
    const { DiagnosticSession } = await import(sessionPath) as typeof import('../../src/features/diagnostics/diagnosticSession')
    const bubbles = Array.from({ length: 40 }, (_, index) => {
      const radius = 24 + (index * 11 % 57)
      return {
        ...createBubble(75 + (index % 8) * 115, 70 + Math.floor(index / 8) * 98, { radius, rotation: 0 }),
        material: index % 8, phase: 0, focus: 0.7, blur: bubbleBlur(radius, 0.7),
      }
    })

    let builds = 0
    const prototype = CanvasRenderingContext2D.prototype
    const original = prototype.putImageData
    prototype.putImageData = new Proxy(original, {
      apply(target, receiver, args) {
        if (args[0]?.width === 256 || args[0]?.width === 384) builds++
        return Reflect.apply(target, receiver, args)
      },
    })

    try {
      return (['original', 'sharp'] as const).map((mode) => {
        const before = builds
        const diagnostics = new DiagnosticSession()
        diagnostics.setQuality(mode)
        const renderer = new CanvasBubbleRenderer(diagnostics)
        const element = document.createElement('canvas')
        element.width = 1920
        element.height = 1080
        const context = element.getContext('2d')!
        context.scale(2, 2)
        function draw() {
          context.clearRect(0, 0, 960, 540)
          renderer.draw(context, bubbles)
          // Force raster completion so the warm sample includes the Canvas draw.
          context.getImageData(0, 0, 1, 1)
        }
        const start = performance.now()
        draw()
        const coldMs = performance.now() - start
        const coldBuilds = builds - before
        const times: number[] = []
        for (let i = 0; i < 24; i++) {
          const start = performance.now()
          draw()
          times.push(performance.now() - start)
        }
        times.sort((a, b) => a - b)
        return {
          mode, coldMs, coldBuilds, warmBuilds: builds - before - coldBuilds,
          warmMedianMs: (times[11] + times[12]) / 2, warmP95Ms: times[22],
        }
      })
    } finally {
      prototype.putImageData = original
    }
  })
  for (const resultForMode of result) {
    expect(resultForMode.coldBuilds).toBe(8)
    expect(resultForMode.warmBuilds).toBe(0)
  }
  await testInfo.attach('render-only-timing', { body: JSON.stringify(result, null, 2), contentType: 'application/json' })
  console.log('40-bubble render only:', JSON.stringify(result))
})
