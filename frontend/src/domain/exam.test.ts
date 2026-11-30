import { describe, expect, it } from 'vitest'
import { validateExam } from './exam'

const validExam = {
  title: 'Sample Exam',
  source_file: 'sample.pdf',
  total_questions: 1,
  questions: [
    {
      id: 1,
      number: '1',
      prompt: 'Choose a correct option.',
      options: [
        { id: 'A', text: 'First answer' },
        { id: 'B', text: 'Second answer' },
      ],
      correct_answers: ['A'],
    },
  ],
}

describe('validateExam', () => {
  it('accepts a valid exam and supplies model defaults', () => {
    const result = validateExam(validExam)

    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.exam.questions[0].type).toBe('single')
      expect(result.exam.questions[0].explanation).toBeNull()
      expect(result.exam.questions[0].images).toEqual([])
    }
  })

  it('rejects answers that do not reference an option', () => {
    const result = validateExam({
      ...validExam,
      questions: [{ ...validExam.questions[0], correct_answers: ['C'] }],
    })

    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.errors).toContain(
      'Pregunta 1: una respuesta correcta no coincide con ninguna opción.',
    )
  })

  it('normalizes questions with multiple correct answers', () => {
    const result = validateExam({
      ...validExam,
      questions: [
        {
          ...validExam.questions[0],
          correct_answers: ['A', 'B'],
        },
      ],
    })

    expect(result.valid).toBe(true)
    if (result.valid) expect(result.exam.questions[0].type).toBe('multiple')
  })

  it.each(['hotspot', 'drag-drop'] as const)(
    'accepts %s questions without options or answer IDs',
    (type) => {
      const result = validateExam({
        ...validExam,
        questions: [{
          ...validExam.questions[0],
          type,
          prompt: 'A visual task with an answer area.',
          options: [],
          correct_answers: [],
          explanation: 'The solution is described here.',
          images: ['/exam-assets/q1_1.png'],
        }],
      })

      expect(result.valid).toBe(true)
      if (result.valid) {
        expect(result.exam.questions[0]).toMatchObject({
          type,
          options: [],
          correct_answers: [],
          images: ['/exam-assets/q1_1.png'],
        })
      }
    },
  )

  it('requires an explanation for visual questions', () => {
    const result = validateExam({
      ...validExam,
      questions: [{
        ...validExam.questions[0],
        type: 'hotspot',
        options: [],
        correct_answers: [],
        explanation: ' ',
      }],
    })

    expect(result.valid).toBe(false)
    if (!result.valid) {
      expect(result.errors).toContain(
        'Pregunta 1: las preguntas visuales necesitan una explicación no vacía.',
      )
    }
  })

  it('defaults omitted visual arrays and images to empty lists', () => {
    const result = validateExam({
      ...validExam,
      questions: [{
        id: 1,
        number: '1',
        type: 'drag-drop',
        prompt: 'Arrange the visual items.',
        explanation: 'The expected arrangement is described here.',
      }],
    })

    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.exam.questions[0]).toMatchObject({
        type: 'drag-drop',
        options: [],
        correct_answers: [],
        images: [],
      })
    }
  })
})
