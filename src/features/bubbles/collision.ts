import type { Point } from '../camera/coordinates'

export function segmentCircleHit(start: Point, end: Point, circle: Point & { radius: number }): Point | undefined {
  const x = start.x - circle.x
  const y = start.y - circle.y
  const outside = x * x + y * y - circle.radius ** 2
  if (outside <= 0) return start

  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  const projection = x * dx + y * dy
  const discriminant = projection ** 2 - lengthSquared * outside
  if (lengthSquared === 0 || discriminant < 0) return undefined

  const position = (-projection - Math.sqrt(discriminant)) / lengthSquared
  if (position < 0 || position > 1) return undefined
  return { x: start.x + dx * position, y: start.y + dy * position }
}
