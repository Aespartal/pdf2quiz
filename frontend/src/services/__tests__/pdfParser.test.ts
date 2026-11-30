import { describe, expect, it } from 'vitest'
import { parseExamText } from '../examTextParser'

describe('parseExamText visual questions', () => {
  it('parses an anonymized hotspot block with an image answer area', () => {
    const result = parseExamText(
      [
        'QUESTION 152',
        'Hotspot Question',
        'Choose the suitable settings for the described task.',
        'Answer Area',
        'Visual selector values',
        'Answer:',
        'Explanation:',
        'The solution is determined by the selected visual settings.',
      ].join('\n'),
      'sample-exam.pdf',
      1,
    )

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.stats).toMatchObject({ detectedBlocks: 1, parsedQuestions: 1, skippedBlocks: 0 })
      expect(result.exam.questions[0]).toMatchObject({
        number: '152',
        type: 'hotspot',
        prompt: 'Choose the suitable settings for the described task.',
        options: [],
        correct_answers: [],
        explanation: 'The solution is determined by the selected visual settings.',
        images: [],
      })
    }
  })

  it('parses a drag-and-drop block and excludes answer-area text from the prompt', () => {
    const result = parseExamText(
      [
        'QUESTION 172',
        'Drag and Drop Question',
        'Arrange the anonymized items to satisfy the requirement.',
        'Answer Area:',
        'Unstructured visual labels',
        'Answer:',
        'Explanation: The required arrangement is described in this explanation.',
      ].join('\n'),
      'sample-exam.pdf',
      1,
    )

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.stats.skippedBlocks).toBe(0)
      expect(result.exam.questions[0]).toMatchObject({
        number: '172',
        type: 'drag-drop',
        prompt: 'Arrange the anonymized items to satisfy the requirement.',
        options: [],
        correct_answers: [],
        explanation: 'The required arrangement is described in this explanation.',
      })
    }
  })
})
