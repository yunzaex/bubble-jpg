import type { LandmarkFrame } from '../tracking/landmarkers'
import { LandmarkSmoother } from '../tracking/landmarkSmoothing'
import { gestureConfig } from './gestureConfig'
import { detectHand, detectMouth, handPose, lipPose } from './gestureDetector'
import { GestureMachine } from './gestureMachine'

type HandDetection = NonNullable<ReturnType<typeof detectHand>>
type MouthDetection = NonNullable<ReturnType<typeof detectMouth>>

export class GestureTracker {
  private smoother = new LandmarkSmoother()
  private machine = new GestureMachine()
  private handHistory = new Map<number, { value: HandDetection; timestamp: number }>()
  private mouthHistory?: { value: MouthDetection; timestamp: number }

  update(frame: LandmarkFrame) {
    const { timestamp, aspectRatio } = frame
    const { hands, face } = this.smoother.update(frame)
    const grace = gestureConfig.trackingGraceMs

    for (const [id, previous] of this.handHistory) {
      if (timestamp - previous.timestamp > grace) this.handHistory.delete(id)
    }
    if (this.mouthHistory && timestamp - this.mouthHistory.timestamp > grace) this.mouthHistory = undefined

    const detections = hands.flatMap(({ id, points }) => {
      const pose = handPose(points)
      if (!pose) return []
      const value = detectHand(pose, aspectRatio, this.handHistory.get(id)?.value)
      if (!value) return []
      this.handHistory.set(id, { value, timestamp })
      return [{ id, ...value }]
    })
    const lips = face && lipPose(face)
    const mouth = lips && frame.mouthScores
      ? detectMouth(lips, aspectRatio, frame.mouthScores, this.mouthHistory?.value.rounded ?? false)
      : undefined
    if (mouth) this.mouthHistory = { value: mouth, timestamp }

    return {
      landmarks: { ...frame, hands: hands.map(({ points }) => points), faces: face ? [face] : [] },
      gesture: { ...this.machine.update(detections, mouth?.rounded, timestamp), hands: detections, mouth },
    }
  }
}

export type GestureSnapshot = ReturnType<GestureTracker['update']>['gesture']
