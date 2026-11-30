import { describe, expect, it } from 'vitest'
import { reconstructPageText, type PositionedTextItem } from './pdfTextLayout'

describe('reconstructPageText', () => {
  it('groups text within three points by Y and orders each line by X', () => {
    const items: PositionedTextItem[] = [
      { str: 'Second option', x: 28, y: 91.5, width: 70, fontSize: 10 },
      { str: 'A.', x: 8, y: 100, width: 10, fontSize: 10 },
      { str: 'First option', x: 22, y: 100, width: 62, fontSize: 10 },
      { str: 'B.', x: 8, y: 94, width: 10, fontSize: 10 },
      { str: 'Answer:', x: 8, y: 80, width: 38, fontSize: 10 },
      { str: 'A', x: 51, y: 80, width: 6, fontSize: 10 },
    ]

    expect(reconstructPageText(items)).toBe(
      'A. First option\nB. Second option\nAnswer: A',
    )
  })

  it('keeps lines separate when their baselines differ by more than the tolerance', () => {
    const items: PositionedTextItem[] = [
      { str: 'Option A', x: 8, y: 100, width: 50, fontSize: 10 },
      { str: 'Option B', x: 8, y: 96, width: 50, fontSize: 10 },
    ]

    expect(reconstructPageText(items)).toBe('Option A\nOption B')
  })
})
