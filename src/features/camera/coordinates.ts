export function coverFrame(sourceWidth: number, sourceHeight: number, width: number, height: number) {
  const scale = Math.max(width / sourceWidth, height / sourceHeight)
  const frameWidth = sourceWidth * scale
  const frameHeight = sourceHeight * scale

  return {
    x: (width - frameWidth) / 2,
    y: (height - frameHeight) / 2,
    width: frameWidth,
    height: frameHeight,
  }
}

export function mirrorLandmark(point: { x: number; y: number }, frame: ReturnType<typeof coverFrame>) {
  return {
    x: frame.x + (1 - point.x) * frame.width,
    y: frame.y + point.y * frame.height,
  }
}
