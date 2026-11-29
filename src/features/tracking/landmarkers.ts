import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
} from '@mediapipe/tasks-vision'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import simdLoader from '@vision-wasm/vision_wasm_internal.js?url'
import simdBinary from '@vision-wasm/vision_wasm_internal.wasm?url'
import scalarLoader from '@vision-wasm/vision_wasm_nosimd_internal.js?url'
import scalarBinary from '@vision-wasm/vision_wasm_nosimd_internal.wasm?url'

const MODEL_ROOT = 'https://storage.googleapis.com/mediapipe-models'
const INTERVAL_MS = 1000 / 15

export interface LandmarkFrame {
  hands: NormalizedLandmark[][]
  faces: NormalizedLandmark[][]
  handedness: (string | undefined)[]
  mouthScores?: { pucker: number; funnel: number }
  timestamp: number
  aspectRatio: number
  milliseconds: number
}

export async function loadLandmarkers(signal: AbortSignal) {
  const simd = await FilesetResolver.isSimdSupported()
  signal.throwIfAborted()
  const files = {
    wasmLoaderPath: simd ? simdLoader : scalarLoader,
    wasmBinaryPath: simd ? simdBinary : scalarBinary,
  }

  // The task factories themselves do not accept an AbortSignal.
  const hand = await HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: `${MODEL_ROOT}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 2,
  })

  let face: FaceLandmarker
  try {
    signal.throwIfAborted()
    face = await FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: `${MODEL_ROOT}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
    })
  } catch (error) {
    hand.close()
    throw error
  }

  if (signal.aborted) {
    hand.close()
    face.close()
    signal.throwIfAborted()
  }

  return { hand, face }
}

export function runTracking(
  video: HTMLVideoElement,
  { hand, face }: Awaited<ReturnType<typeof loadLandmarkers>>,
  onFrame: (frame: LandmarkFrame) => void,
  onError: (error: unknown) => void,
) {
  const snapshot = document.createElement('canvas')
  const context = snapshot.getContext('2d')!
  const hasVideoCallback = typeof video.requestVideoFrameCallback === 'function'
  let callback = 0
  let lastRun = -Infinity
  let lastVideoTime = -1

  function schedule() {
    callback = hasVideoCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick)
  }

  function tick(now: number) {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.currentTime !== lastVideoTime
      && now - lastRun >= INTERVAL_MS - 2) {
      lastRun = now
      lastVideoTime = video.currentTime
      try {
        const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight))
        const width = Math.max(1, Math.round(video.videoWidth * scale))
        const height = Math.max(1, Math.round(video.videoHeight * scale))
        if (snapshot.width !== width || snapshot.height !== height) {
          snapshot.width = width
          snapshot.height = height
        }
        const start = performance.now()
        context.drawImage(video, 0, 0, width, height)
        const hands = hand.detectForVideo(snapshot, now)
        const faces = face.detectForVideo(snapshot, now)
        const milliseconds = performance.now() - start
        const blendshapes = faces.faceBlendshapes[0]?.categories
        const pucker = blendshapes?.find((category) => category.categoryName === 'mouthPucker')?.score
        const funnel = blendshapes?.find((category) => category.categoryName === 'mouthFunnel')?.score
        onFrame({
          hands: hands.landmarks,
          faces: faces.faceLandmarks,
          handedness: hands.handedness.map((categories) => categories[0]?.categoryName),
          mouthScores: pucker !== undefined && funnel !== undefined ? { pucker, funnel } : undefined,
          timestamp: now,
          aspectRatio: width / height,
          milliseconds,
        })
      } catch (error) {
        onError(error)
        return
      }
    }
    schedule()
  }

  schedule()
  return () => {
    if (hasVideoCallback) video.cancelVideoFrameCallback(callback)
    else cancelAnimationFrame(callback)
  }
}
