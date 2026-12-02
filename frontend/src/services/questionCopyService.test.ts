import { describe, expect, it } from 'vitest'
import type { Question } from '../domain/question'
import {
  createQuestionCopyText,
  createQuestionSolutionCopyText,
  isQuestionSolutionVisible,
  type DisplayOption,
} from './questionCopyService'

const question: Question = {
  id: 1,
  number: '1',
  type: 'multiple',
  prompt: 'Choose the correct command.',
  options: [
    { id: 'A', text: 'list files' },
    { id: 'B', text: 'delete files' },
  ],
  correct_answers: ['A'],
  explanation: 'The first command lists files.',
  images: [],
}

describe('question copy text', () => {
  it('only enables solution copy when the solution is actually visible', () => {
    expect(isQuestionSolutionVisible(question, false, true)).toBe(true)
    expect(isQuestionSolutionVisible(question, true, true)).toBe(false)
    expect(isQuestionSolutionVisible(question, false, false)).toBe(false)
    expect(isQuestionSolutionVisible({
      ...question,
      type: 'hotspot',
      options: [],
      correct_answers: [],
    }, true, true)).toBe(true)
  })

  it('copies visible translated text and labels correct answers in shuffled display order', () => {
    const shuffledOptions: DisplayOption[] = [
      { id: 'B', label: 'A', text: 'borrar archivos' },
      { id: 'A', label: 'B', text: 'listar archivos' },
    ]
    const copiedQuestion = createQuestionCopyText(
      question,
      'Elige el comando correcto.',
      shuffledOptions,
    )
    const copiedSolution = createQuestionSolutionCopyText(
      question,
      shuffledOptions,
      'El primer comando enumera archivos.',
    )

    expect(copiedQuestion).toContain('Elige el comando correcto.')
    expect(copiedQuestion).toContain('A. borrar archivos\nB. listar archivos')
    expect(copiedQuestion).not.toContain('Respuesta correcta')
    expect(copiedSolution).toContain('Respuesta correcta:\nB. listar archivos')
    expect(copiedSolution).toContain('Por qué:\nEl primer comando enumera archivos.')
  })

  it('copies interaction items separately from their revealed correct placements', () => {
    const interactionQuestion: Question = {
      ...question,
      type: 'drag-drop',
      options: [],
      correct_answers: [],
      interaction: {
        kind: 'order',
        items: [
          { id: 'item-1', text: 'Start the service' },
          { id: 'item-2', text: 'Check the logs' },
        ],
        targets: [
          { id: 'position-1', label: '1' },
          { id: 'position-2', label: '2' },
        ],
        correct_placements: {
          'position-1': 'item-1',
          'position-2': 'item-2',
        },
      },
    }

    const copiedQuestion = createQuestionCopyText(interactionQuestion, question.prompt, [])
    const copiedSolution = createQuestionSolutionCopyText(
      interactionQuestion,
      [],
      'Start before checking logs.',
    )

    expect(copiedQuestion).toContain('Elementos disponibles:\n- Start the service\n- Check the logs')
    expect(copiedQuestion).not.toContain('Respuesta correcta')
    expect(copiedSolution).toContain('Respuesta correcta:\n1: Start the service\n2: Check the logs')
    expect(copiedSolution).toContain('Por qué:\nStart before checking logs.')
  })
})
