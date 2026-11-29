import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { gestureConfig } from '../gestures/gestureConfig'
import type { LandmarkFrame } from './landmarkers'

type Points = NormalizedLandmark[]
type Sample = { points: Points; seenAt: number }
type HandSample = Sample & { id: number; side?: string }

function smoothPoints(points: Points, before: Sample | undefined, now: number): Points {
  if (!before || before.points.length !== points.length) return points
  const weight = 1 - Math.exp(-(now - before.seenAt) / gestureConfig.smoothingMs)
  return points.map((point, index) => {
    const previous = before.points[index]
    return {
      ...point,
      x: previous.x + (point.x - previous.x) * weight,
      y: previous.y + (point.y - previous.y) * weight,
      z: previous.z + (point.z - previous.z) * weight,
    }
  })
}

export class LandmarkSmoother {
  private hands: HandSample[] = []
  private face?: Sample
  private nextHandId = 0

  update(frame: LandmarkFrame) {
    const { timestamp: now, aspectRatio } = frame
    const grace = gestureConfig.trackingGraceMs
    const previous = this.hands.filter((hand) => now - hand.seenAt <= grace)
    if (this.face && now - this.face.seenAt > grace) this.face = undefined

    const detections = frame.hands.flatMap((points, index) => points[0] ? [{
      points, side: frame.handedness[index],
    }] : [])
    const matches = detections.flatMap(({ points, side }, index) =>
      previous.flatMap((hand) => {
        const wrist = points[0]
        const lastWrist = hand.points[0]
        const distance = Math.hypot(wrist.x - lastWrist.x, (wrist.y - lastWrist.y) / aspectRatio)
        if (distance > gestureConfig.maxWristDistance) return []
        const sidePenalty = side && hand.side && side !== hand.side ? gestureConfig.handednessMismatchPenalty : 0
        return [{ index, hand, cost: distance + sidePenalty }]
      }),
    ).sort((a, b) => a.cost - b.cost)

    const assigned = new Map<number, HandSample>()
    const used = new Set<number>()
    for (const { index, hand } of matches) {
      if (assigned.has(index) || used.has(hand.id)) continue
      assigned.set(index, hand)
      used.add(hand.id)
    }

    const hands = detections.map(({ points, side }, index) => {
      const hand = assigned.get(index)
      return {
        id: hand?.id ?? this.nextHandId++,
        points: smoothPoints(points, hand, now),
        side,
        seenAt: now,
      }
    })
    this.hands = [...hands, ...previous.filter((hand) => !used.has(hand.id))]
    const face = frame.faces[0] ? smoothPoints(frame.faces[0], this.face, now) : undefined
    if (face) this.face = { points: face, seenAt: now }

    // Cached samples are for reassociation only. Missing detections stay missing.
    return { hands, face }
  }
}
