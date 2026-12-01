import { mirrorLandmark, polygonGeometry } from '../camera/coordinates'
import type { coverFrame, Point } from '../camera/coordinates'

export type CameraFrame = ReturnType<typeof coverFrame>

export function projectRing(ring: readonly Point[], frame: CameraFrame) {
  const geometry = polygonGeometry(ring)
  if (!geometry) return undefined
  return {
    ...mirrorLandmark(geometry.center, frame),
    radius: Math.sqrt(geometry.area * frame.width * frame.height / Math.PI),
    outline: ring.map((point) => mirrorLandmark(point, frame)),
  }
}

export type BubbleAnchor = NonNullable<ReturnType<typeof projectRing>>

export function projectSoapFilm(ring: readonly Point[], frame: CameraFrame) {
  const anchor = projectRing(ring, frame)
  const outline = anchor?.outline ?? ring.map((point) => mirrorLandmark(point, frame))
  let start = outline[0]
  let end = start
  let spanSquared = 0
  for (let i = 0; i < outline.length; i++) {
    for (let j = i + 1; j < outline.length; j++) {
      const distance = (outline[i].x - outline[j].x) ** 2 + (outline[i].y - outline[j].y) ** 2
      if (distance > spanSquared) {
        spanSquared = distance
        start = outline[i]
        end = outline[j]
      }
    }
  }
  if (!Number.isFinite(spanSquared) || spanSquared === 0) return undefined
  const major = Math.sqrt(spanSquared) / 2
  const minor = Math.min(major, 1.5)
  if (anchor && anchor.radius ** 2 / major >= minor) return { ...anchor, narrowProjection: false }

  // A valid 3D ring can have little or no signed area in the preview.
  // Keep a thin projected film without supplying a new growth/proximity anchor.
  const x = (start.x + end.x) / 2
  const y = (start.y + end.y) / 2
  const ux = (end.x - start.x) / (2 * major)
  const uy = (end.y - start.y) / (2 * major)
  return {
    x, y,
    radius: Math.sqrt(major * minor),
    outline: Array.from({ length: 16 }, (_, index) => {
      const angle = index * Math.PI / 8
      const along = Math.cos(angle) * major
      const across = Math.sin(angle) * minor
      return { x: x + ux * along - uy * across, y: y + uy * along + ux * across }
    }),
    narrowProjection: true,
  }
}
