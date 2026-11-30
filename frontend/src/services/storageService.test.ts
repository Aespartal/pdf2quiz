import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exam } from '../domain/exam'
import { createEmptyExamProgress } from '../domain/studyProgress'
import {
  readExamProgress,
  resetExamProgress,
  saveExamProgress,
} from './storageService'

const exam: Exam = {
  title: 'Sample Exam',
  source_file: 'sample.pdf',
  total_questions: 2,
  questions: [
    {
      id: 11,
      number: '1',
      type: 'single',
      prompt: 'Question one',
      options: [{ id: 'A', text: 'Option A' }],
      correct_answers: ['A'],
      explanation: null,
      images: [],
    },
    {
      id: 27,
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

function createMemoryStorage() {
  const entries = new Map<string, string>()
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
    clear: () => entries.clear(),
    key: (index: number) => [...entries.keys()][index] ?? null,
    get length() {
      return entries.size
    },
  }
}

describe('exam progress storage', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('migrates the existing failed-question history by source and question number', () => {
    localStorage.setItem('pdf2quiz.failedQuestions', JSON.stringify([
      {
        sourceFile: 'sample.pdf',
        questionNumber: '2',
        prompt: 'Question two',
        explanation: null,
        recordedAt: '2026-11-30T09:00:00.000Z',
      },
      {
        sourceFile: 'other.pdf',
        questionNumber: '1',
        prompt: 'Other question',
        explanation: null,
        recordedAt: '2026-11-30T09:00:00.000Z',
      },
    ]))

    expect(readExamProgress(exam)).toMatchObject({
      sourceFile: exam.source_file,
      seenIds: [27],
      failedIds: [27],
      masteredIds: [],
    })
    expect(localStorage.getItem('pdf2quiz.failedQuestions')).not.toBeNull()
  })

  it('does not re-import legacy failures after an intentional progress reset', () => {
    localStorage.setItem('pdf2quiz.failedQuestions', JSON.stringify([{
      sourceFile: 'sample.pdf',
      questionNumber: '1',
      prompt: 'Question one',
      explanation: null,
      recordedAt: '2026-11-30T09:00:00.000Z',
    }]))
    readExamProgress(exam)

    expect(resetExamProgress(exam).failedIds).toEqual([])
    expect(readExamProgress(exam).failedIds).toEqual([])
  })

  it('round-trips validated per-exam progress', () => {
    const progress = {
      ...createEmptyExamProgress(exam.source_file, '2026-11-30T09:00:00.000Z'),
      seenIds: [11],
      masteredIds: [11],
      boxLevels: { 11: 3 },
      correctStreaks: { 11: 2 },
    }

    saveExamProgress(exam, progress)

    expect(readExamProgress(exam)).toEqual(progress)
  })

  it('upgrades saved progress without levels from existing mastery and failure states', () => {
    localStorage.setItem('pdf2quiz.examProgress.v1', JSON.stringify({
      version: 1,
      exams: {
        'sample.pdf': {
          sourceFile: exam.source_file,
          seenIds: [11, 27],
          masteredIds: [11],
          failedIds: [27],
          flaggedIds: [],
          activeSession: null,
          updatedAt: '2026-11-30T09:00:00.000Z',
        },
      },
      legacyImported: ['sample.pdf'],
    }))

    expect(readExamProgress(exam)).toMatchObject({
      boxLevels: { 11: 3, 27: 1 },
      correctStreaks: { 11: 2, 27: 0 },
    })
  })
})
