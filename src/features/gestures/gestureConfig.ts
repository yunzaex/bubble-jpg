// Starting values for webcam calibration, not measured acceptance limits.
export const gestureConfig = {
  circleHoldMs: 150,
  mouthHoldMs: 120,
  mouthReleaseMs: 90,
  trackingGraceMs: 200,
  releaseMs: 180,
  neutralMouthMs: 100,
  smoothingMs: 55,
  maxWristDistance: 0.20,
  handednessMismatchPenalty: 0.06,
  proximity: { enter: 0.42, exit: 0.57 },
  circle: {
    enter: { maxTipDistance: 0.22, minGap: 0.18, minIndexAngle: 65, maxIndexAngle: 158 },
    exit: { maxTipDistance: 0.29, minGap: 0.13, minIndexAngle: 55, maxIndexAngle: 167 },
  },
  indexOnly: {
    enter: { minIndexAngle: 155, maxFoldedAngle: 130, maxThumbDistance: 0.76 },
    exit: { minIndexAngle: 145, maxFoldedAngle: 142, maxThumbDistance: 0.92 },
  },
  mouth: {
    enter: { minRatio: 0.045, maxRatio: 0.50, minScore: 0.48 },
    exit: { minRatio: 0.025, maxRatio: 0.62, minScore: 0.35 },
    funnelWeight: 0.85,
  },
}
