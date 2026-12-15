import { describe, expect, it } from 'vitest'
import { parseExamText, titleFromFileName } from './examTextParser'

describe('parseExamText', () => {
  it('preserves short alphanumeric codes when formatting titles', () => {
    expect(titleFromFileName('GH-300.pdf')).toBe('GH-300')
  })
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
      expect(result.diagnostics).toContainEqual(expect.objectContaining({
        severity: 'error',
        code: 'NO_QUESTION_MARKERS',
      }))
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

  it('converts explicitly numbered steps into a text ordering interaction', () => {
    const result = parseExamText([
      'QUESTION 153',
      'Drag and Drop Question',
      'Which four actions should you perform in sequence?',
      'Answer:',
      'Explanation:',
      'Step 1: Run copilot',
      'Starts the interactive session.',
      'Step 2: Confirm folder trust',
      'Allows project files to be accessed.',
      'Step 3: Run /login',
      'Starts authentication.',
      'Step 4: Sign in using the browser',
      'Completes authentication.',
    ].join('\n'), 'exam.pdf')

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.exam.questions[0]).toMatchObject({
        type: 'drag-drop',
        interaction: {
          kind: 'order',
          items: [
            { id: 'item-1', text: 'Run copilot' },
            { id: 'item-2', text: 'Confirm folder trust' },
            { id: 'item-3', text: 'Run /login' },
            { id: 'item-4', text: 'Sign in using the browser' },
          ],
          correct_placements: {
            'position-1': 'item-1',
            'position-2': 'item-2',
            'position-3': 'item-3',
            'position-4': 'item-4',
          },
        },
        images: [],
      })
      expect(result.warnings).toEqual([])
    }
  })

  it('converts complete Box answers into a requirement-matching interaction', () => {
    const result = parseExamText([
      'QUESTION 156',
      'Drag and Drop Question',
      'A new session must meet the following requirements:',
      '- List previously saved',
      'interactive sessions',
      '- Resume the most recent session',
      'Which command should you run for each requirement?',
      'Answer:',
      'Explanation:',
      'Box 1: copilot --resume',
      'Lists and resumes a selected recent session.',
      'Box 2: copilot --continue',
      'Resumes the most recently ended session.',
    ].join('\n'), 'exam.pdf')

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.exam.questions[0].interaction).toMatchObject({
        kind: 'match',
        targets: [
          { id: 'target-1', label: 'List previously saved interactive sessions' },
          { id: 'target-2', label: 'Resume the most recent session' },
        ],
        items: [
          { id: 'item-1', text: 'copilot --resume' },
          { id: 'item-2', text: 'copilot --continue' },
        ],
        correct_placements: {
          'target-1': 'item-1',
          'target-2': 'item-2',
        },
      })
    }
  })

  it('keeps an ambiguous visual drag-and-drop question and reports why', () => {
    const result = parseExamText([
      'QUESTION 172',
      'Drag and Drop Question',
      'What should you configure for each requirement?',
      '- Exclude a folder',
      '- Disable repository indexing',
      '- Enable assistance',
      'Answer:',
      'Explanation:',
      'Box 1: Content Exclusion',
      'Box 2: Disable indexing',
    ].join('\n'), 'exam.pdf')

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.exam.questions[0].interaction).toBeUndefined()
      expect(result.warnings).toContain(
        'Pregunta 172: no se pudo convertir a interacción textual; se conserva como pregunta visual.',
      )
    }
  })
})
