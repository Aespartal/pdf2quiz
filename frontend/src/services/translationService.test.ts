import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Question } from '../domain/question'

const mocks = vi.hoisted(() => ({
  pipeline: vi.fn(),
  translate: vi.fn(),
}))

vi.mock('@huggingface/transformers', () => ({
  pipeline: mocks.pipeline,
}))

import { translateQuestion } from './translationService'

const question: Question = {
  id: 1,
  number: '1',
  type: 'single',
  prompt: 'Which command lists files?',
  options: [
    { id: 'A', text: 'dir' },
    { id: 'B', text: 'format disk' },
  ],
  correct_answers: ['A'],
  explanation: 'Use the command prompt.',
  images: [],
}

describe('question translation', () => {
  beforeEach(() => {
    mocks.pipeline.mockImplementation(async () => mocks.translate)
    mocks.translate.mockResolvedValue([
      { translation_text: '¿Qué comando enumera los archivos?' },
      { translation_text: 'dir' },
      { translation_text: 'formatear disco' },
      { translation_text: 'Usa el símbolo del sistema.' },
    ])
  })

  it('translates display text and reuses the result without changing answer data', async () => {
    const progress = vi.fn()
    const translated = await translateQuestion('sample.pdf', question, progress)
    const repeated = await translateQuestion('sample.pdf', question, progress)

    expect(translated).toEqual({
      prompt: '¿Qué comando enumera los archivos?',
      optionTexts: ['dir', 'formatear disco'],
      explanation: 'Usa el símbolo del sistema.',
    })
    expect(repeated).toBe(translated)
    expect(mocks.pipeline).toHaveBeenCalledTimes(1)
    expect(mocks.pipeline).toHaveBeenCalledWith(
      'translation',
      'Xenova/opus-mt-en-es',
      expect.objectContaining({ dtype: 'q8' }),
    )
    expect(question.correct_answers).toEqual(['A'])
    expect(question.options.map((option) => option.id)).toEqual(['A', 'B'])
  })

  it('reports incomplete model output and allows retrying', async () => {
    const incompleteQuestion = { ...question, id: 2 }
    mocks.translate
      .mockResolvedValueOnce([{ translation_text: 'Traducción incompleta' }])
      .mockResolvedValueOnce([
        { translation_text: '¿Qué comando enumera los archivos?' },
        { translation_text: 'dir' },
        { translation_text: 'formatear disco' },
        { translation_text: 'Usa el símbolo del sistema.' },
      ])

    await expect(
      translateQuestion('sample.pdf', incompleteQuestion, vi.fn()),
    ).rejects.toThrow('El modelo devolvió una traducción incompleta.')
    await expect(
      translateQuestion('sample.pdf', incompleteQuestion, vi.fn()),
    ).resolves.toMatchObject({ prompt: '¿Qué comando enumera los archivos?' })
  })

  it('translates visual-question explanations when there are no options', async () => {
    const visualQuestion: Question = {
      ...question,
      id: 3,
      type: 'hotspot',
      options: [],
    }
    mocks.translate.mockResolvedValueOnce([
      { translation_text: 'Selecciona el área correcta.' },
      { translation_text: 'Selecciona el botón de guardar.' },
    ])

    await expect(
      translateQuestion('sample.pdf', visualQuestion, vi.fn()),
    ).resolves.toEqual({
      prompt: 'Selecciona el área correcta.',
      optionTexts: [],
      explanation: 'Selecciona el botón de guardar.',
    })
  })
})
