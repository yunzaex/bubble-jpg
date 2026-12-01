export function localDate(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('/')
}

// CSS-pixel layout, independent of camera crop and backing DPR.
export function dateStampLayout(width: number, height: number) {
  const narrow = width <= 600
  const small = width <= 420
  return { fontSize: small ? 16 : narrow ? 19 : 24,
    x: width - (narrow ? 12 : 24), y: height - (small ? 80 : narrow ? 22 : 34) }
}

export function drawDateStamp(context: CanvasRenderingContext2D, width: number, height: number, date = new Date()) {
  const { fontSize, x, y } = dateStampLayout(width, height)
  context.save()
  context.font = `500 ${fontSize}px Rokkitt`
  context.textAlign = 'right'
  context.textBaseline = 'bottom'
  context.fillStyle = '#E6A34A'
  context.shadowColor = '#101113'
  context.shadowBlur = 3
  context.shadowOffsetY = 1
  // Draw explicitly spaced glyphs, including browsers without Canvas letterSpacing.
  const text = localDate(date)
  const spacing = fontSize * 0.02
  let right = x
  for (let i = text.length - 1; i >= 0; i--) {
    context.fillText(text[i], right, y)
    right -= context.measureText(text[i]).width + spacing
  }
  context.restore()
}
