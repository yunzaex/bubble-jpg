import type { LandmarkFrame } from '../tracking/landmarkers'
import { polygonGeometry } from '../camera/coordinates'
import { LandmarkSmoother } from '../tracking/landmarkSmoothing'
import { gestureConfig } from './gestureConfig'
import { detectHand, detectMouth, handPose, lipPose } from './gestureDetector'
import { GestureMachine } from './gestureMachine'
import type { DiagnosticSink } from '../diagnostics/diagnosticEvents'

type HandDetection = NonNullable<ReturnType<typeof detectHand>>
type MouthDetection = NonNullable<ReturnType<typeof detectMouth>>

export class GestureTracker {
  private smoother = new LandmarkSmoother()
  private machine: GestureMachine
  private handHistory = new Map<number, { value: HandDetection; timestamp: number }>()
  private mouthHistory?: { value: MouthDetection; timestamp: number }
  private previousTimestamp?: number
  private previousHandIds: number[] = []
  private maxHandId = -1
  private previousFace = false

  constructor(private diagnostics?: DiagnosticSink) {
    this.machine = new GestureMachine(diagnostics)
  }

  update(frame: LandmarkFrame) {
    const { timestamp, aspectRatio } = frame
    const { hands, face } = this.smoother.update(frame)
    const grace = gestureConfig.trackingGraceMs
    if (this.diagnostics) {
      const handIds = hands.map(({ id }) => id)
      const intervalMs = this.previousTimestamp === undefined ? null : timestamp - this.previousTimestamp
      const faceDetected = Boolean(face)
      this.diagnostics.report('sample', {
        intervalMs, inferenceMs: frame.milliseconds, handCount: frame.hands.length, faceDetected, handIds,
        newHandIds: handIds.filter((id) => id > this.maxHandId),
        recoveredHandIds: handIds.filter((id) => id <= this.maxHandId && !this.previousHandIds.includes(id)),
        lostHandIds: this.previousHandIds.filter((id) => !handIds.includes(id)),
        faceChange: faceDetected === this.previousFace ? 'unchanged' : faceDetected ? 'detected' : 'lost',
        gapBeyondGrace: intervalMs !== null && intervalMs > grace,
      })
      this.previousTimestamp = timestamp
      this.previousHandIds = handIds
      this.maxHandId = Math.max(this.maxHandId, ...handIds)
      this.previousFace = faceDetected
    }

    for (const [id, previous] of this.handHistory) {
      if (timestamp - previous.timestamp > grace) this.handHistory.delete(id)
    }
    if (this.mouthHistory && timestamp - this.mouthHistory.timestamp > grace) this.mouthHistory = undefined

    const lips = face && lipPose(face)
    const mouthCenter = lips && { x: (lips.upper.x + lips.lower.x) / 2, y: (lips.upper.y + lips.lower.y) / 2 }
    const leftCheek = face?.[234]
    const rightCheek = face?.[454]
    const faceWidth = leftCheek && rightCheek
      ? Math.hypot(leftCheek.x - rightCheek.x, (leftCheek.y - rightCheek.y) / aspectRatio)
      : 0
    const detections = hands.flatMap(({ id, points }) => {
      const pose = handPose(points)
      if (!pose) {
        this.diagnostics?.report('circle', { handId: id, result: null, failures: ['incomplete_hand'] })
        return []
      }
      const value = detectHand(pose, aspectRatio, this.handHistory.get(id)?.value, this.diagnostics, id)
      if (!value) return []
      this.handHistory.set(id, { value, timestamp })
      const { thumb, index } = pose
      const contact = { x: (thumb[3].x + index[3].x) / 2, y: (thumb[3].y + index[3].y) / 2 }
      const ring = value.circle ? [thumb[1], thumb[2], contact, index[2], index[1], index[0]] : undefined
      const center = ring && polygonGeometry(ring)?.center
      const distance = center && mouthCenter && faceWidth > 0
        ? Math.hypot(center.x - mouthCenter.x, (center.y - mouthCenter.y) / aspectRatio) / faceWidth
        : undefined
      return [{
        id, ...value,
        ring, distance,
        distanceUnavailable: this.diagnostics && distance === undefined
          ? !ring ? 'circle_rejected' : !center ? 'invalid_ring' : !mouthCenter ? 'missing_lips' : 'invalid_face_width'
          : undefined,
        indexTip: index[3],
      }]
    })
    const mouth = lips && frame.mouthScores
      ? detectMouth(lips, aspectRatio, frame.mouthScores, this.mouthHistory?.value.rounded ?? false, this.diagnostics)
      : undefined
    if (!lips || !frame.mouthScores) {
      this.diagnostics?.report('mouth', { result: null, failures: [!face ? 'face_missing' : !lips ? 'lips_missing' : 'scores_missing'] })
    }
    if (mouth) this.mouthHistory = { value: mouth, timestamp }

    return {
      landmarks: { ...frame, hands: hands.map(({ points }) => points), faces: face ? [face] : [] },
      gesture: { ...this.machine.update(detections, mouth?.rounded, timestamp), hands: detections, mouth },
    }
  }
}

export type GestureSnapshot = ReturnType<GestureTracker['update']>['gesture']
