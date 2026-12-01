export type Point = { x: number; y: number }

export function polygonGeometry(points: readonly Point[]) {
  let twiceArea = 0
  let x = 0
  let y = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    const cross = a.x * b.y - b.x * a.y
    twiceArea += cross
    x += (a.x + b.x) * cross
    y += (a.y + b.y) * cross
  }
  if (Math.abs(twiceArea) < 1e-8) return undefined
  return { center: { x: x / (3 * twiceArea), y: y / (3 * twiceArea) }, area: Math.abs(twiceArea) / 2 }
}

export function coverFrame(sourceWidth: number, sourceHeight: number, width: number, height: number, mirrored = true) {
  const scale = Math.max(width / sourceWidth, height / sourceHeight)
  const frameWidth = sourceWidth * scale
  const frameHeight = sourceHeight * scale

  return {
    mirrored,
    x: (width - frameWidth) / 2,
    y: (height - frameHeight) / 2,
    width: frameWidth,
    height: frameHeight,
  }
}

export function mirrorLandmark(point: Point, frame: ReturnType<typeof coverFrame>) {
  return {
    x: frame.x + (frame.mirrored ? 1 - point.x : point.x) * frame.width,
    y: frame.y + point.y * frame.height,
  }
}
