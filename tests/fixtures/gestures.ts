import type { LandmarkFrame } from '../../src/features/tracking/landmarkers'

type XY = readonly [number, number]
type Pose = 'circle' | 'pinch' | 'point' | 'open'

export function hand(pose: Pose, { offset = 0.35, scale = 1, aspect = 16 / 9, mirror = false } = {}) {
  const thumb: XY[] = pose === 'circle' || pose === 'pinch'
    ? [[-40, 72], [-67, 31], pose === 'circle' ? [-85, 7] : [-63, -27], [-72, -15]]
    : [[-38, 75], [-52, 63], [-48, 47], [-42, 32]]
  const index: XY[] = pose === 'circle' || pose === 'pinch'
    ? [[-25, 0], [-42, -28], [-61, -34], [-72, -15]]
    : [[-25, 0], [-25, -29], [-25, -53], [-25, -72]]
  const other = [0, 22, 43].flatMap((x): XY[] => pose === 'point'
    ? [[x, 0], [x, -25], [x + 15, -18], [x + 17, -4]]
    : [[x, 0], [x, -25], [x, -47], [x, -68]])
  return ([[0, 100], ...thumb, ...index, ...other] as XY[]).map(([x, y]) => ({
    x: offset + x / 640 * scale * (mirror ? -1 : 1),
    y: 0.45 + y / 640 * scale * aspect,
    z: 0,
    visibility: 1,
  }))
}

export function face(ratio: number) {
  const points = Array.from({ length: 478 }, () => ({ x: 0.55, y: 0.5, z: 0, visibility: 1 }))
  points[61].x = 0.5
  points[291].x = 0.6
  points[234].x = 0.38
  points[454].x = 0.72
  points[13].y -= ratio * 0.1 * (16 / 9) / 2
  points[14].y += ratio * 0.1 * (16 / 9) / 2
  return points
}

export function frame(timestamp: number, overrides: Partial<LandmarkFrame> = {}): LandmarkFrame {
  return {
    timestamp, hands: [], faces: [], handedness: [], aspectRatio: 16 / 9, milliseconds: 23,
    ...overrides,
  }
}

// Quarter-turn a known OK pose around the image's vertical axis. Its 3D angles
// and distances survive the rotation even though its projected ring is a line.
export function edgeOnCircle() {
  return hand('circle', { offset: 0.60 }).map((point) => ({ ...point, x: 0.55, z: point.x - 0.60 }))
}
