import { describe, expect, it } from 'vitest'
import { parseExamText } from './examTextParser'

describe('parseExamText', () => {
  it('parses options, multiple answers and explanation while removing page noise', () => {
    const text = [
      'Pass Leader practice test',
      'Page 1 of 1',
      'QUESTION 7:',
      'Which two options are correct?',
      'A. First option',
      'B) Second option',
      'Answer: A, B',
      'Explanation: Both options apply.',
      'More detail on the next line.',
      'https://example.test/exam',
    ].join('\n')

    const result = parseExamText(text, 'sample-exam.pdf', 1)

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.exam.title).toBe('Sample Exam')
      expect(result.exam.total_questions).toBe(1)
      expect(result.exam.questions[0]).toMatchObject({
        number: '7',
        type: 'multiple',
        prompt: 'Which two options are correct?',
        correct_answers: ['A', 'B'],
        explanation: 'Both options apply.\nMore detail on the next line.',
      })
      expect(result.stats).toEqual({
        pages: 1,
        detectedBlocks: 1,
        parsedQuestions: 1,
        skippedBlocks: 0,
      })
    }
  })

  it('reports an actionable error when there are no valid questions', () => {
    const result = parseExamText('This PDF contains no exam markers.', 'notes.pdf')

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.code).toBe('NO_QUESTIONS')
      expect(result.error.message).toContain('texto seleccionable')
    }
  })

  it('skips malformed question blocks and retains valid questions', () => {
    const result = parseExamText(
      [
        'QUESTION 1',
        'Incomplete block',
        'QUESTION 2',
        'A complete question',
        'A. First',
        'B. Second',
        'Answer: B',
      ].join('\n'),
      'exam.pdf',
    )

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.exam.total_questions).toBe(1)
      expect(result.exam.questions[0].number).toBe('2')
      expect(result.exam.questions[0].id).toBe(2)
      expect(result.stats.skippedBlocks).toBe(1)
    }
  })
})
