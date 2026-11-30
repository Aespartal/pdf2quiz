export type PositionedTextItem = {
  str: string
  x: number
  y: number
  width: number
  fontSize: number
}

export type ReconstructedTextLine = {
  y: number
  text: string
}

export function reconstructPageLines(
  items: readonly PositionedTextItem[],
  tolerance = 3,
): ReconstructedTextLine[] {
  const ordered = [...items].sort((a, b) => b.y - a.y || a.x - b.x)
  const lines: { y: number; items: PositionedTextItem[] }[] = []

  for (const item of ordered) {
    const line = lines.find((candidate) => Math.abs(candidate.y - item.y) <= tolerance)
    if (line) line.items.push(item)
    else lines.push({ y: item.y, items: [item] })
  }

  return lines.map(({ y, items: lineItems }) => {
      const sorted = lineItems.sort((a, b) => a.x - b.x)
      const text = sorted.reduce((line, item, index) => {
        if (index === 0) return item.str
        const previous = sorted[index - 1]
        const gap = item.x - (previous.x + previous.width)
        const needsSpace =
          gap > Math.max(1, item.fontSize * 0.16) &&
          !line.endsWith(' ') &&
          !item.str.startsWith(' ')
        return `${line}${needsSpace ? ' ' : ''}${item.str}`
      }, '')
      return { y, text }
    })
}

export function reconstructPageText(items: readonly PositionedTextItem[], tolerance = 3): string {
  return reconstructPageLines(items, tolerance)
    .map(({ text }) => text)
    .join('\n')
}
