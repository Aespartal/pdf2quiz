import { describe, expect, it } from 'vitest'
import {
  normalizeCachedExamTitle,
  validateExam,
} from './exam'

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
  it('normalizes a cached acronym title without changing a custom title', () => {
    expect(normalizeCachedExamTitle({
      ...validExam,
      title: 'Gh 300',
      source_file: 'GH-300.pdf',
    })).toBe('GH-300')
    expect(normalizeCachedExamTitle({
      ...validExam,
      title: 'Mi examen personalizado',
      source_file: 'GH-300.pdf',
    })).toBe('Mi examen personalizado')
  })
  it('accepts a valid exam and supplies model defaults', () => {
    const result = validateExam(validExam)

    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.exam.schemaVersion).toBe(1)
      expect(result.exam.questions[0].type).toBe('single')
      expect(result.exam.questions[0].explanation).toBeNull()
      expect(result.exam.questions[0].images).toEqual([])
    }
  })

  it('rejects inconsistent totals and duplicate question identifiers', () => {
    const duplicateQuestion = validExam.questions[0]
    const result = validateExam({
      ...validExam,
      total_questions: 2,
      questions: [duplicateQuestion, duplicateQuestion],
    })

    expect(result.valid).toBe(false)
    if (!result.valid) {
      expect(result.errors).toContain('Pregunta 2: el id 1 está duplicado.')
      expect(result.errors).toContain('Pregunta 2: el número 1 está duplicado.')
    }
  })

  it('rejects an unsupported future schema version', () => {
    const result = validateExam({
      ...validExam,
      schemaVersion: 2,
    })

    expect(result.valid).toBe(false)
    if (!result.valid) {
      expect(result.errors).toContain('schemaVersion no es compatible. Se admite la versión 1.')
    }
  })

  it('rejects duplicate option IDs and correct answers', () => {
    const result = validateExam({
      ...validExam,
      questions: [{
        ...validExam.questions[0],
        options: [
          { id: 'A', text: 'First answer' },
          { id: 'A', text: 'Duplicate ID' },
        ],
        correct_answers: ['A', 'A'],
      }],
    })

    expect(result.valid).toBe(false)
    if (!result.valid) {
      expect(result.errors).toContain('Pregunta 1: el id de opción A está duplicado.')
      expect(result.errors).toContain('Pregunta 1: correct_answers contiene respuestas duplicadas.')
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

  it('accepts a text-based drag-and-drop interaction', () => {
    const interaction = {
      kind: 'match',
      items: [
        { id: 'item-a', text: 'copilot --resume' },
        { id: 'item-b', text: 'copilot --continue' },
      ],
      targets: [
        { id: 'target-a', label: 'List previous sessions' },
        { id: 'target-b', label: 'Resume the latest session' },
      ],
      correct_placements: {
        'target-a': 'item-a',
        'target-b': 'item-b',
      },
    }
    const result = validateExam({
      ...validExam,
      questions: [{
        ...validExam.questions[0],
        type: 'drag-drop',
        options: [],
        correct_answers: [],
        explanation: 'Use each command for its matching requirement.',
        interaction,
      }],
    })

    expect(result.valid).toBe(true)
    if (result.valid) expect(result.exam.questions[0].interaction).toEqual(interaction)
  })

  it('allows matching an item to more than one target', () => {
    const result = validateExam({
      ...validExam,
      questions: [{
        ...validExam.questions[0],
        type: 'drag-drop',
        options: [],
        correct_answers: [],
        explanation: 'The same item can satisfy both requirements.',
        interaction: {
          kind: 'match',
          items: [{ id: 'item-a', text: 'Shared command' }, { id: 'item-b', text: 'Other command' }],
          targets: [{ id: 'target-a', label: 'First requirement' }, { id: 'target-b', label: 'Second requirement' }],
          correct_placements: { 'target-a': 'item-a', 'target-b': 'item-a' },
        },
      }],
    })

    expect(result.valid).toBe(true)
  })

  it.each([
    {
      ...validExam.questions[0],
      type: 'drag-drop',
      options: [],
      correct_answers: [],
      explanation: 'Order the steps.',
      interaction: {
        kind: 'order',
        items: [{ id: 'a', text: 'First' }, { id: 'b', text: 'Second' }],
        targets: [{ id: 'one', label: '1' }, { id: 'two', label: '2' }],
        correct_placements: { one: 'a', two: 'a' },
      },
    },
    {
      ...validExam.questions[0],
      type: 'drag-drop',
      options: [],
      correct_answers: [],
      explanation: 'Match the requirements.',
      interaction: {
        kind: 'match',
        items: [{ id: 'a', text: 'First' }, { id: 'a', text: 'Duplicate' }],
        targets: [{ id: 'one', label: '1' }, { id: 'two', label: '2' }],
        correct_placements: { one: 'a', two: 'a' },
      },
    },
  ])('rejects invalid interactive placements', (question) => {
    const result = validateExam({ ...validExam, questions: [question] })

    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.errors).toContain('Pregunta 1: interaction no es válida.')
  })

  it('rejects interactive data on non-drag-drop questions', () => {
    const result = validateExam({
      ...validExam,
      questions: [{
        ...validExam.questions[0],
        interaction: {
          kind: 'order',
          items: [{ id: 'a', text: 'First' }, { id: 'b', text: 'Second' }],
          targets: [{ id: 'one', label: '1' }, { id: 'two', label: '2' }],
          correct_placements: { one: 'a', two: 'b' },
        },
      }],
    })

    expect(result.valid).toBe(false)
    if (!result.valid) {
      expect(result.errors).toContain(
        'Pregunta 1: interaction solo se permite en preguntas drag-drop.',
      )
    }
  })
})
