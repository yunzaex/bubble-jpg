import { gestureConfig } from './gestureConfig'

interface Point { x: number; y: number; z: number }
type Finger = readonly [Point, Point, Point, Point]

export function handPose(points: readonly Point[]) {
  if (points.length < 21) return undefined
  const finger = (base: number): Finger => [points[base], points[base + 1], points[base + 2], points[base + 3]]
  return {
    wrist: points[0],
    thumb: finger(1),
    index: finger(5),
    middle: finger(9),
    ring: finger(13),
    pinky: finger(17),
  }
}

export function lipPose(points: readonly Point[]) {
  if (points.length < 292) return undefined
  return { corners: [points[61], points[291]] as const, upper: points[13], lower: points[14] }
}

type HandPose = NonNullable<ReturnType<typeof handPose>>
type LipPose = NonNullable<ReturnType<typeof lipPose>>

// MediaPipe normalizes x and y independently. Convert both to source-width units.
function vector(from: Point, to: Point, aspectRatio: number) {
  return [to.x - from.x, (to.y - from.y) / aspectRatio, to.z - from.z] as const
}

function angle(a: Point, joint: Point, b: Point, aspectRatio: number) {
  const u = vector(joint, a, aspectRatio)
  const v = vector(joint, b, aspectRatio)
  const scale = Math.hypot(...u) * Math.hypot(...v)
  if (scale === 0) return NaN
  const cosine = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / scale
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI
}

export function detectHand(pose: HandPose, aspectRatio: number, held?: { circle: boolean; indexOnly: boolean }) {
  const { wrist, thumb, index, middle, ring, pinky } = pose
  const length = (a: Point, b: Point) => Math.hypot(...vector(a, b, aspectRatio))
  const palm = Math.max(length(wrist, middle[0]), length(index[0], pinky[0]))
  if (!(palm > 0)) return undefined

  const pipAngle = (finger: Finger) => angle(finger[0], finger[1], finger[2], aspectRatio)
  const tipDistance = length(thumb[3], index[3]) / palm
  const circleGap = length(thumb[2], index[2]) / palm
  const indexPip = pipAngle(index)
  const indexDip = angle(index[1], index[2], index[3], aspectRatio)
  const foldedAngle = Math.max(pipAngle(middle), pipAngle(ring), pipAngle(pinky))
  const thumbDistance = length(thumb[3], index[0]) / palm
  const circleLimit = gestureConfig.circle[held?.circle ? 'exit' : 'enter']
  const indexLimit = gestureConfig.indexOnly[held?.indexOnly ? 'exit' : 'enter']

  const circle = tipDistance <= circleLimit.maxTipDistance && circleGap >= circleLimit.minGap
    && indexPip >= circleLimit.minIndexAngle && indexPip <= circleLimit.maxIndexAngle
  const indexOnly = !circle && Math.min(indexPip, indexDip) >= indexLimit.minIndexAngle
    && foldedAngle <= indexLimit.maxFoldedAngle && thumbDistance <= indexLimit.maxThumbDistance
  return { circle, indexOnly, tipDistance, circleGap, indexPip, indexDip, foldedAngle, thumbDistance }
}

export function detectMouth(
  { corners, upper, lower }: LipPose,
  aspectRatio: number,
  { pucker, funnel }: { pucker: number; funnel: number },
  held: boolean,
) {
  const [x, y] = vector(...corners, aspectRatio)
  const width = Math.hypot(x, y)
  if (!(width > 0)) return undefined
  const [openingX, openingY] = vector(upper, lower, aspectRatio)
  const ratio = Math.hypot(openingX, openingY) / width
  const score = Math.max(pucker, funnel * gestureConfig.mouth.funnelWeight)
  const limit = gestureConfig.mouth[held ? 'exit' : 'enter']
  const rounded = ratio >= limit.minRatio && ratio <= limit.maxRatio && score >= limit.minScore
  return { rounded, ratio, pucker, funnel, score }
}
