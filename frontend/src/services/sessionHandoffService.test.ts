import { describe, expect, it } from 'vitest'
import type { Exam } from '../domain/exam'
import { createActiveSession, createEmptyExamProgress } from '../domain/studyProgress'
import {
  createSessionHandoffUrl,
  decodeSessionHandoff,
  handoffMatchesExam,
  validateHandoffProgress,
} from './sessionHandoffService'

const exam: Exam = {
  title: 'Sample Exam',
  source_file: 'sample.pdf',
  total_questions: 2,
  questions: [
    {
      id: 1,
      number: '1',
      type: 'single',
      prompt: 'Question one',
      options: [{ id: 'A', text: 'Option A' }],
      correct_answers: ['A'],
      explanation: 'Explanation one',
      images: [],
    },
    {
      id: 2,
      number: '2',
      type: 'single',
      prompt: 'Question two',
      options: [{ id: 'A', text: 'Option A' }],
      correct_answers: ['A'],
      explanation: null,
      images: [],
    },
  ],
}

const progress = {
  ...createEmptyExamProgress(exam.source_file, '2026-11-30T09:00:00.000Z'),
  seenIds: [1],
  activeSession: createActiveSession([1, 2], 'practice', null, '2026-11-30T09:00:00.000Z'),
}

describe('local session handoff', () => {
  it('compresses the session into a URL fragment and restores its validated progress', async () => {
    const url = await createSessionHandoffUrl(exam, progress, './', 'https://example.test/pdf2quiz/')
    const encoded = new URL(url).hash.slice(1).replace(/^handoff=/, '')
    const handoff = await decodeSessionHandoff(encoded)

    expect(new URL(url).pathname).toBe('/pdf2quiz/')
    expect(handoff.progress).toEqual(progress)
    await expect(handoffMatchesExam(handoff, exam)).resolves.toBe(true)
    expect(validateHandoffProgress(handoff.progress, exam)).toMatchObject({
      sourceFile: exam.source_file,
      activeSession: progress.activeSession,
    })
  })

  it('rejects a different exam and a malformed QR payload', async () => {
    const url = await createSessionHandoffUrl(exam, progress, './', 'https://example.test/pdf2quiz/')
    const encoded = new URL(url).hash.slice(1).replace(/^handoff=/, '')
    const handoff = await decodeSessionHandoff(encoded)
    const otherExam = { ...exam, title: 'Different exam' }

    await expect(handoffMatchesExam(handoff, otherExam)).resolves.toBe(false)
    await expect(decodeSessionHandoff('not-a-valid-qr')).rejects.toThrow()
  })

  it('includes interactive question structure in the exam fingerprint', async () => {
    const interactiveExam: Exam = {
      ...exam,
      questions: [
        {
          ...exam.questions[0],
          type: 'drag-drop',
          options: [],
          correct_answers: [],
          explanation: 'Order the steps.',
          interaction: {
            kind: 'order',
            items: [{ id: 'a', text: 'First' }, { id: 'b', text: 'Second' }],
            targets: [{ id: 'one', label: '1' }, { id: 'two', label: '2' }],
            correct_placements: { one: 'a', two: 'b' },
          },
        },
        exam.questions[1],
      ],
    }
    const interactiveProgress = {
      ...createEmptyExamProgress(interactiveExam.source_file, '2026-11-30T09:00:00.000Z'),
      activeSession: {
        ...createActiveSession([1, 2], 'practice', null, '2026-11-30T09:00:00.000Z'),
        placementsByQuestion: { 1: { one: 'a' } },
      },
    }
    const url = await createSessionHandoffUrl(
      interactiveExam,
      interactiveProgress,
      './',
      'https://example.test/pdf2quiz/',
    )
    const encoded = new URL(url).hash.slice(1).replace(/^handoff=/, '')
    const handoff = await decodeSessionHandoff(encoded)

    await expect(handoffMatchesExam(handoff, interactiveExam)).resolves.toBe(true)
    await expect(handoffMatchesExam(handoff, {
      ...interactiveExam,
      questions: [
        {
          ...interactiveExam.questions[0],
          interaction: {
            ...interactiveExam.questions[0].interaction!,
            items: [
              { id: 'a', text: 'Changed step' },
              { id: 'b', text: 'Second' },
            ],
          },
        },
        interactiveExam.questions[1],
      ],
    })).resolves.toBe(false)
    expect(validateHandoffProgress(handoff.progress, interactiveExam).activeSession)
      .toMatchObject({ placementsByQuestion: { 1: { one: 'a' } } })
  })

  it('rejects a session without an active quiz', async () => {
    const noActiveSession = createEmptyExamProgress(exam.source_file)
    await expect(
      createSessionHandoffUrl(exam, noActiveSession, './', 'https://example.test/pdf2quiz/'),
    ).rejects.toThrow('No hay una sesión activa')
  })
})
