import { describe, expect, it } from 'vitest'
import type { Exam } from './exam'
import {
  createActiveSession,
  createEmptyExamProgress,
  getRemainingSeconds,
  getResumableSession,
  markQuestionSeen,
  mergeTransferredProgress,
  recordProgressAnswer,
  selectDailyQuestionIds,
  toggleQuestionFlag,
  validateActiveSession,
} from './studyProgress'

const exam: Exam = {
  title: 'Sample Exam',
  source_file: 'sample.pdf',
  total_questions: 5,
  questions: Array.from({ length: 5 }, (_, index) => ({
    id: index + 1,
    number: String(index + 1),
    type: 'single',
    prompt: `Question ${index + 1}`,
    options: [{ id: 'A', text: 'Option A' }],
    correct_answers: ['A'],
    explanation: null,
    images: [],
  })),
}

describe('daily study planning', () => {
  it('selects only unseen questions and caps the batch size', () => {
    const progress = {
      ...createEmptyExamProgress(exam.source_file),
      seenIds: [1],
      failedIds: [2],
      masteredIds: [3],
      flaggedIds: [4],
    }

    expect(selectDailyQuestionIds(exam, progress, 'pending', 10)).toEqual([5])
  })

  it('merges failed and flagged questions in exam order for review', () => {
    const progress = {
      ...createEmptyExamProgress(exam.source_file),
      failedIds: [3, 5],
      flaggedIds: [2, 3],
    }

    expect(selectDailyQuestionIds(exam, progress, 'review', 'all')).toEqual([2, 3, 5])
  })

  it('returns all exam questions regardless of progress for a global session', () => {
    const progress = {
      ...createEmptyExamProgress(exam.source_file),
      masteredIds: [1, 2, 3, 4, 5],
    }

    expect(selectDailyQuestionIds(exam, progress, 'all', 20)).toEqual([1, 2, 3, 4, 5])
  })

  it('supports a custom question count', () => {
    expect(
      selectDailyQuestionIds(exam, createEmptyExamProgress(exam.source_file), 'all', 2),
    ).toEqual([1, 2])
  })
})

describe('exam progress transitions', () => {
  it('merges transferred history and keeps the transferred active session', () => {
    const local = {
      ...createEmptyExamProgress(exam.source_file, '2026-11-30T09:10:00.000Z'),
      seenIds: [1, 2],
      masteredIds: [1],
      failedIds: [2],
      flaggedIds: [2],
    }
    const transferred = {
      ...createEmptyExamProgress(exam.source_file, '2026-11-30T09:00:00.000Z'),
      seenIds: [2, 3],
      masteredIds: [2],
      failedIds: [3],
      activeSession: createActiveSession([3, 4], 'practice', null, '2026-11-30T09:00:00.000Z'),
    }

    const merged = mergeTransferredProgress(local, transferred)

    expect(merged.seenIds).toEqual([1, 2, 3, 4])
    expect(merged.masteredIds).toEqual([1, 2])
    expect(merged.failedIds).toEqual([3])
    expect(merged.flaggedIds).toEqual([2])
    expect(merged.activeSession).toEqual(transferred.activeSession)
    expect(merged.updatedAt).toBe(local.updatedAt)
  })

  it('moves a failed question to mastered after a correct review', () => {
    const failed = {
      ...createEmptyExamProgress(exam.source_file),
      failedIds: [2],
    }
    const updated = recordProgressAnswer(failed, {
      questionId: 2,
      questionNumber: '2',
      correct: true,
    })

    expect(updated.failedIds).toEqual([])
    expect(updated.masteredIds).toEqual([2])
    expect(updated.seenIds).toContain(2)
  })

  it('toggles flags without changing other progress', () => {
    const progress = markQuestionSeen(createEmptyExamProgress(exam.source_file), 3)
    const flagged = toggleQuestionFlag(progress, 3)

    expect(flagged.flaggedIds).toEqual([3])
    expect(toggleQuestionFlag(flagged, 3).flaggedIds).toEqual([])
    expect(flagged.seenIds).toEqual([3])
  })
})

describe('active session restoration', () => {
  it('restores a valid active session including current selections', () => {
    const session = {
      ...createActiveSession([2, 4], 'practice', null, '2026-11-30T09:00:00.000Z'),
      currentIndex: 1,
      selectedOptions: ['A'],
      answers: [{ questionId: 2, questionNumber: '2', correct: false }],
    }

    const progress = { ...createEmptyExamProgress(exam.source_file), activeSession: session }

    expect(validateActiveSession(session, exam)).toEqual(session)
    expect(getResumableSession(progress, exam)).toEqual(session)
  })

  it('rejects sessions that reference questions outside the loaded exam', () => {
    const session = createActiveSession([1, 6], 'practice', null, '2026-11-30T09:00:00.000Z')
    const progress = { ...createEmptyExamProgress(exam.source_file), activeSession: session }

    expect(validateActiveSession(session, exam)).toBeNull()
    expect(getResumableSession(progress, exam)).toBeNull()
  })

  it('keeps exam mode and restores remaining time from its deadline', () => {
    const deadlineAt = '2026-11-30T10:00:00.000Z'
    const session = createActiveSession(
      [1, 2],
      'exam',
      3600,
      '2026-11-30T09:00:00.000Z',
      deadlineAt,
    )

    expect(validateActiveSession(session, exam)?.mode).toBe('exam')
    expect(getRemainingSeconds(session, Date.parse('2026-11-30T09:59:30.000Z'))).toBe(30)
    expect(getRemainingSeconds(session, Date.parse(deadlineAt))).toBe(0)
  })

  it('rejects invalid timer deadlines', () => {
    expect(validateActiveSession(createActiveSession([1], 'exam', 60), exam)).toBeNull()

    const session = {
      ...createActiveSession([1], 'exam', 60),
      deadlineAt: 'not-a-date',
    }

    expect(validateActiveSession(session, exam)).toBeNull()
  })
})
