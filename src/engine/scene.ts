import { coverFrame, mirrorLandmark } from '../features/camera/coordinates'
import { BubbleInteraction } from '../features/bubbles/bubbleInteraction'
import type { Point } from '../features/camera/coordinates'
import type { GestureSnapshot } from '../features/gestures/gestureTracker'
import { gestureConfig } from '../features/gestures/gestureConfig'
import type { LandmarkFrame } from '../features/tracking/landmarkers'
import type { BubbleSource, DiagnosticEvents } from '../features/diagnostics/diagnosticEvents'
import type { DiagnosticSession } from '../features/diagnostics/diagnosticSession'
import { createFilterSettings } from '../features/filters/filterPresets'
import type { FilterSettings } from '../features/filters/filterPresets'
import { drawBubblePops, drawSoapFilm } from './bubbleFeedback'
import { CanvasBubbleRenderer } from './bubbleRenderer'
import { WebGLBubbleRenderer } from './webglBubbleRenderer'
import { Postprocess } from './postprocess'
import { drawDateStamp } from './dateStamp'

export type RendererStatus = 'canvas2d' | 'loading' | 'webgl2' | 'unavailable' | 'context-lost' | 'render-failed'

function drawLandmarks(
  context: CanvasRenderingContext2D,
  frame: ReturnType<typeof coverFrame>,
  landmarks: LandmarkFrame,
) {
  for (const { groups, color, radius } of [
    { groups: landmarks.faces, color: '#fff9b9', radius: 1.1 },
    { groups: landmarks.hands, color: '#aaffde', radius: 2.6 },
  ]) {
    context.fillStyle = color
    context.beginPath()
    for (const points of groups) {
      for (const point of points) {
        const { x, y } = mirrorLandmark(point, frame)
        context.moveTo(x + radius, y)
        context.arc(x, y, radius, 0, Math.PI * 2)
      }
    }
    context.fill()
  }
}

function formatGesture(gesture: GestureSnapshot) {
  const yesNo = (value: boolean) => value ? 'yes' : 'no'
  const { mouth } = gesture
  return [
    `Gesture ${gesture.state}   Mouth held ${Math.round(gesture.mouthHeldMs)} ms`,
    `Near ${gesture.near === undefined ? '—' : yesNo(gesture.near)}   Distance ${gesture.distance?.toFixed(2) ?? '—'}   Valid growth ${Math.round(gesture.effectiveGrowthMs)} ms`,
    `Film hand ${gesture.filmHandId === undefined ? '—' : gesture.filmHandId + 1}`,
    mouth
      ? `Mouth ${yesNo(mouth.rounded)}   H/W ${mouth.ratio.toFixed(2)}   Pucker ${mouth.pucker.toFixed(2)}   Funnel ${mouth.funnel.toFixed(2)}`
      : 'Mouth —',
    ...(gesture.hands.length ? gesture.hands.map((hand) => [
      `Hand ${hand.id + 1}${hand.id === gesture.handId ? '*' : ''}   Circle ${yesNo(hand.circle)}   Index only ${yesNo(hand.indexOnly)}`,
      `Tip ${hand.tipDistance.toFixed(2)}   Gap ${hand.circleGap.toFixed(2)}   Index PIP/DIP ${Math.round(hand.indexPip)}°/${Math.round(hand.indexDip)}°`,
      `Fold ${Math.round(hand.foldedAngle)}°   Thumb ${hand.thumbDistance.toFixed(2)}`,
    ].join('\n')) : ['Circle —   Index only —']),
  ]
}

function formatPoint(point?: Point) {
  return point ? `${Math.round(point.x)},${Math.round(point.y)}` : '—'
}

function drawDebugPoint(context: CanvasRenderingContext2D, point: Point | undefined, color: string) {
  if (!point) return
  context.strokeStyle = color
  context.lineWidth = 1.5
  context.beginPath()
  context.arc(point.x, point.y, 6, 0, 2 * Math.PI)
  context.stroke()
}

export function startScene(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  debug?: { performance: HTMLOutputElement; gesture: HTMLOutputElement; bubbles: HTMLOutputElement; layer: HTMLCanvasElement },
  diagnostics?: DiagnosticSession,
  onRendererStatus?: (status: RendererStatus) => void,
  onPop?: () => void,
) {
  const output = canvas.getContext('2d', { alpha: false })
  if (!output) throw new Error('Canvas 2D is unavailable')
  const overlay = debug?.layer.getContext('2d')
  let staging: CanvasRenderingContext2D | null | undefined
  let postprocess: Postprocess | undefined
  let filter = createFilterSettings()
  let mirrorCamera = true
  let showDateStamp = true
  let dateFontReady = false
  // Never render a temporary fallback font into a future capture.
  void document.fonts.load('500 24px Rokkitt', '0123456789/').then((fonts) => {
    dateFontReady = fonts.length > 0
  }).catch(() => { /* Keep the frame usable if the font cannot load. */ })
  let filterPath = 'Waiting for input'
  const bubbles = new BubbleInteraction(undefined, diagnostics, onPop)
  const renderer = new CanvasBubbleRenderer(diagnostics)
  let webgl: WebGLBubbleRenderer | undefined
  let preferWebGL = true
  let attemptedWebGL = false
  let rendererStatus: RendererStatus = 'loading'
  let raf = 0
  let lastFrame = performance.now()
  let periodStart = lastFrame
  let renderFrames = 0
  let trackingFrames = 0
  let trackingTime = 0
  let latest: LandmarkFrame | undefined
  let filmEpoch = -1
  let rendererEpoch = -1
  let lastSamplePublishedAt: number | undefined
  let sampleStalled = false

  function reportRenderer(status: RendererStatus, reason: DiagnosticEvents['renderer']['reason']) {
    if (rendererStatus === status) return
    rendererStatus = status
    onRendererStatus?.(status)
    diagnostics?.report('renderer', { mode: status === 'webgl2' ? 'webgl2' : 'canvas2d', reason })
  }

  function initializeWebGL() {
    attemptedWebGL = true
    try {
      webgl = new WebGLBubbleRenderer(diagnostics)
    } catch (error) {
      console.warn('WebGL2 bubble renderer could not start', error)
    }
  }

  function render(now: number) {
    if (!output) return
    if (diagnostics && lastSamplePublishedAt !== undefined && !sampleStalled
      && now - lastSamplePublishedAt > gestureConfig.trackingGraceMs) {
      sampleStalled = true
      diagnostics.report('tracking', { action: 'stalled', gapMs: now - lastSamplePublishedAt })
    }
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) {
      raf = requestAnimationFrame(render)
      return
    }
    // A lower backing DPR makes the compositor enlarge the entire camera and bubble image.
    const displayDpr = window.devicePixelRatio || 1
    const ratio = Math.min(displayDpr, 3)
    const pixelWidth = Math.max(1, Math.round(width * ratio))
    const pixelHeight = Math.max(1, Math.round(height * ratio))
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    const seconds = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000))
    lastFrame = now

    const sx = pixelWidth / width
    const sy = pixelHeight / height
    if (overlay) {
      if (overlay.canvas.width !== pixelWidth) overlay.canvas.width = pixelWidth
      if (overlay.canvas.height !== pixelHeight) overlay.canvas.height = pixelHeight
      overlay.resetTransform()
      overlay.clearRect(0, 0, pixelWidth, pixelHeight)
      overlay.setTransform(sx, 0, 0, sy, 0, 0)
    }
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth && video.videoHeight) {
      if (filter.preset !== 'original' && staging === undefined) {
        staging = document.createElement('canvas').getContext('2d', { alpha: false })
      }
      const context = filter.preset === 'original' ? output : staging ?? output
      if (context.canvas.width !== pixelWidth) context.canvas.width = pixelWidth
      if (context.canvas.height !== pixelHeight) context.canvas.height = pixelHeight
      context.setTransform(sx, 0, 0, sy, 0, 0)
      const frame = coverFrame(video.videoWidth, video.videoHeight, width, height, mirrorCamera)
      context.save()
      if (mirrorCamera) {
        context.translate(width, 0)
        context.scale(-1, 1)
      }
      context.drawImage(video, frame.x, frame.y, frame.width, frame.height)
      context.restore()
      const floating = bubbles.update(seconds, width, height)
      const { anchor, film, bubble, startRadius, filmSource } = bubbles.attached(frame)
      if (preferWebGL && !attemptedWebGL) initializeWebGL()
      const drawnWithWebGL = preferWebGL && webgl?.composite(context, width, height, floating, bubble)
      if (drawnWithWebGL) {
        reportRenderer('webgl2', rendererStatus === 'context-lost' ? 'restored' : 'selected')
      } else {
        const state = webgl?.state ?? 'unavailable'
        const fallback = state === 'ready' ? 'render-failed' : state
        if (preferWebGL) reportRenderer(fallback, fallback)
        else reportRenderer('canvas2d', 'selected')
        renderer.draw(context, floating)
        if (bubble) renderer.draw(context, [bubble])
      }
      if (film) drawSoapFilm(context, film)
      if (diagnostics) {
        const reason = film ? 'film_drawn' : bubble ? 'growing_bubble_visible'
          : filmSource !== 'missing' ? 'film_projection_missing'
          : diagnostics.gesture?.filmHandId != null ? 'film_ring_missing'
          : diagnostics.gesture?.filmReason ?? 'awaiting_tracking'
        const outline = film ? film.narrowProjection ? 'narrow' : 'ring' : null
        const observation = sampleStalled && filmSource === 'current' ? 'cached' : filmSource
        if (filmEpoch !== diagnostics.recordingEpoch || diagnostics.film?.reason !== reason
          || diagnostics.film.source !== observation || diagnostics.film.outline !== outline) {
          diagnostics.report('film', { reason, drawn: Boolean(film), source: observation, outline })
          filmEpoch = diagnostics.recordingEpoch
        }
      }
      drawBubblePops(context, bubbles.popEffects)
      if (context !== output) {
        postprocess ??= new Postprocess()
        filterPath = postprocess.draw(context.canvas, output, filter.values, sx, sy)
      } else {
        filterPath = filter.preset === 'original' ? 'Bypass' : 'Bypass (composition unavailable)'
      }
      // The stamp belongs to the output, after all grading and grain.
      if (showDateStamp && dateFontReady) {
        output.setTransform(sx, 0, 0, sy, 0, 0)
        drawDateStamp(output, width, height)
      }
      if (overlay) {
        if (latest) drawLandmarks(overlay, frame, latest)
        drawDebugPoint(overlay, anchor, '#aaffde')
        drawDebugPoint(overlay, bubbles.lastHit, '#ffb683')
      }
      if (debug) {
        const radius = bubble ? `${bubble.radius.toFixed(1)} px` : '—'
        const text = [
          `Film ${film ? 'yes' : 'no'}   Growth ${radius}   Floating ${floating.length}`,
          `Film outline ${film ? (film.narrowProjection ? 'narrow' : 'ring') : '—'}`,
          `Initial radius ${startRadius?.toFixed(1) ?? '—'}`,
          `Anchor ${formatPoint(anchor)}   Last hit ${formatPoint(bubbles.lastHit)}`,
        ].join('\n')
        if (debug.bubbles.textContent !== text) debug.bubbles.textContent = text
      }
    }

    if (debug) {
      if (diagnostics?.recording && rendererEpoch !== diagnostics.recordingEpoch) {
        rendererEpoch = diagnostics.recordingEpoch
        diagnostics.report('renderer', { mode: rendererStatus === 'webgl2' ? 'webgl2' : 'canvas2d', reason: 'active' })
      }
      renderFrames++
      const elapsed = (now - periodStart) / 1000
      if (elapsed >= 0.5) {
        const handCount = latest?.hands.length ?? 0
        const faceCount = latest?.faces.length ?? 0
        const duration = trackingFrames ? (trackingTime / trackingFrames).toFixed(1) + ' ms' : '—'
        debug.performance.textContent = [
          `Render ${Math.round(renderFrames / elapsed)} FPS   Tracking ${(trackingFrames / elapsed).toFixed(1)} FPS`,
          `Hands ${handCount}   Faces ${faceCount}   Pair ${duration}`,
          `Canvas ${pixelWidth}×${pixelHeight}   CSS ${width}×${height}   DPR ${ratio.toFixed(2)}/${displayDpr.toFixed(2)}`,
          `Filter ${filter.preset} · ${filterPath}`,
        ].join('\n')
        renderFrames = trackingFrames = trackingTime = 0
        periodStart = now
      }
    }

    raf = requestAnimationFrame(render)
  }

  raf = requestAnimationFrame(render)
  return {
    setPresentation(settings: { mirrorCamera: boolean; showDateStamp: boolean }) {
      mirrorCamera = settings.mirrorCamera
      showDateStamp = settings.showDateStamp
    },
    setFilter(settings: FilterSettings) {
      filter = settings
    },
    setWebGLPreferred(enabled: boolean) {
      if (!import.meta.env.DEV || !debug) return
      preferWebGL = enabled
      if (enabled && (!webgl || webgl.state === 'unavailable')) {
        webgl?.dispose()
        webgl = undefined
        attemptedWebGL = false
      }
    },
    spawn(x: number, y: number, source?: BubbleSource) {
      bubbles.spawn(x, y, source)
    },
    setTracking(frame?: LandmarkFrame, currentGesture?: GestureSnapshot) {
      latest = frame
      if (diagnostics) {
        const now = performance.now()
        if (frame && sampleStalled && lastSamplePublishedAt !== undefined) {
          diagnostics.report('tracking', { action: 'resumed', gapMs: now - lastSamplePublishedAt })
        }
        lastSamplePublishedAt = frame ? now : undefined
        sampleStalled = false
      }
      if (!frame || !currentGesture) bubbles.clearTracking()
      else if (video.videoWidth && video.videoHeight && canvas.clientWidth && canvas.clientHeight) {
        const cover = coverFrame(video.videoWidth, video.videoHeight, canvas.clientWidth, canvas.clientHeight, mirrorCamera)
        bubbles.track(currentGesture, cover, frame.timestamp)
      }
      if (!debug) return
      const text = currentGesture ? formatGesture(currentGesture).join('\n') : ''
      if (debug.gesture.textContent !== text) debug.gesture.textContent = text
      if (frame) {
        trackingFrames++
        trackingTime += frame.milliseconds
      }
    },
    stop() {
      cancelAnimationFrame(raf)
      webgl?.dispose()
      postprocess?.dispose()
      output.resetTransform()
      output.clearRect(0, 0, canvas.width, canvas.height)
      if (overlay) {
        overlay.resetTransform()
        overlay.clearRect(0, 0, overlay.canvas.width, overlay.canvas.height)
      }
      if (debug) debug.performance.textContent = debug.gesture.textContent = debug.bubbles.textContent = ''
    },
  }
}
