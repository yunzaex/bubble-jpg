import { coverFrame, mirrorLandmark } from '../features/camera/coordinates'
import { BubbleField } from '../features/bubbles/bubblePhysics'
import type { GestureSnapshot } from '../features/gestures/gestureTracker'
import type { LandmarkFrame } from '../features/tracking/landmarkers'
import { CanvasBubbleRenderer } from './bubbleRenderer'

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

export function startScene(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  debug?: { performance: HTMLOutputElement; gesture: HTMLOutputElement },
) {
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('Canvas 2D is unavailable')
  const bubbles = new BubbleField()
  const renderer = new CanvasBubbleRenderer()
  let raf = 0
  let lastFrame = performance.now()
  let periodStart = lastFrame
  let renderFrames = 0
  let trackingFrames = 0
  let trackingTime = 0
  let latest: LandmarkFrame | undefined

  function render(now: number) {
    if (!context) return
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) {
      raf = requestAnimationFrame(render)
      return
    }
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const pixelWidth = Math.max(1, Math.round(width * ratio))
    const pixelHeight = Math.max(1, Math.round(height * ratio))
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    const seconds = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000))
    lastFrame = now

    context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0)
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth && video.videoHeight) {
      const frame = coverFrame(video.videoWidth, video.videoHeight, width, height)
      context.save()
      context.translate(width, 0)
      context.scale(-1, 1)
      context.drawImage(video, frame.x, frame.y, frame.width, frame.height)
      context.restore()
      renderer.draw(context, bubbles.update(seconds, width, height))
      if (debug && latest) drawLandmarks(context, frame, latest)
    }

    if (debug) {
      renderFrames++
      const elapsed = (now - periodStart) / 1000
      if (elapsed >= 0.5) {
        const handCount = latest?.hands.length ?? 0
        const faceCount = latest?.faces.length ?? 0
        const duration = trackingFrames ? (trackingTime / trackingFrames).toFixed(1) + ' ms' : '—'
        debug.performance.textContent = [
          `Render ${Math.round(renderFrames / elapsed)} FPS   Tracking ${(trackingFrames / elapsed).toFixed(1)} FPS`,
          `Hands ${handCount}   Faces ${faceCount}   Pair ${duration}`,
        ].join('\n')
        renderFrames = trackingFrames = trackingTime = 0
        periodStart = now
      }
    }

    raf = requestAnimationFrame(render)
  }

  raf = requestAnimationFrame(render)
  return {
    spawn(x: number, y: number) {
      bubbles.spawn(x, y)
    },
    setTracking(frame?: LandmarkFrame, currentGesture?: GestureSnapshot) {
      latest = frame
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
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, canvas.width, canvas.height)
      if (debug) debug.performance.textContent = debug.gesture.textContent = ''
    },
  }
}
