import type { Exam } from './exam'
import type { QuizAnswer } from './quiz'

export type StudyMode = 'practice' | 'exam'
export type StudySource = 'pending' | 'review' | 'all'
export type BatchSize = number | 'all'

export type ActiveSession = {
  questionIds: number[]
  currentIndex: number
  answers: QuizAnswer[]
  selectedOptions: string[]
  solutionRevealed: boolean
  mode: StudyMode
  secondsLeft: number | null
  deadlineAt: string | null
  updatedAt: string
}

export type ExamProgress = {
  sourceFile: string
  seenIds: number[]
  masteredIds: number[]
  failedIds: number[]
  flaggedIds: number[]
  activeSession: ActiveSession | null
  updatedAt: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function createEmptyExamProgress(
  sourceFile: string,
  updatedAt = new Date().toISOString(),
): ExamProgress {
  return {
    sourceFile,
    seenIds: [],
    masteredIds: [],
    failedIds: [],
    flaggedIds: [],
    activeSession: null,
    updatedAt,
  }
}

export function mergeTransferredProgress(
  local: ExamProgress,
  transferred: ExamProgress,
): ExamProgress {
  if (local.sourceFile !== transferred.sourceFile) {
    throw new Error('El progreso transferido pertenece a otro examen.')
  }

  const masteredIds = [...new Set([...local.masteredIds, ...transferred.masteredIds])]
  const mastered = new Set(masteredIds)
  const failedIds = [...new Set([...local.failedIds, ...transferred.failedIds])]
    .filter((id) => !mastered.has(id))

  return {
    sourceFile: transferred.sourceFile,
    seenIds: [...new Set([
      ...local.seenIds,
      ...transferred.seenIds,
      ...masteredIds,
      ...failedIds,
      ...local.flaggedIds,
      ...transferred.flaggedIds,
      ...(transferred.activeSession?.questionIds ?? []),
    ])],
    masteredIds,
    failedIds,
    flaggedIds: [...new Set([...local.flaggedIds, ...transferred.flaggedIds])],
    activeSession: transferred.activeSession,
    updatedAt: Date.parse(local.updatedAt) > Date.parse(transferred.updatedAt)
      ? local.updatedAt
      : transferred.updatedAt,
  }
}

export function selectDailyQuestionIds(
  exam: Exam,
  progress: ExamProgress,
  source: StudySource,
  size: BatchSize,
): number[] {
  const seenIds = new Set([
    ...progress.seenIds,
    ...progress.masteredIds,
    ...progress.failedIds,
    ...progress.flaggedIds,
  ])
  const reviewIds = new Set([...progress.failedIds, ...progress.flaggedIds])
  const eligible = exam.questions
    .filter((question) => {
      if (source === 'pending') return !seenIds.has(question.id)
      if (source === 'review') return reviewIds.has(question.id)
      return true
    })
    .map((question) => question.id)

  return size === 'all'
    ? eligible
    : eligible.slice(0, Math.max(0, Math.floor(size)))
}

export function markQuestionSeen(progress: ExamProgress, questionId: number): ExamProgress {
  if (progress.seenIds.includes(questionId)) return progress
  return { ...progress, seenIds: [...progress.seenIds, questionId] }
}

export function toggleQuestionFlag(progress: ExamProgress, questionId: number): ExamProgress {
  const flaggedIds = progress.flaggedIds.includes(questionId)
    ? progress.flaggedIds.filter((id) => id !== questionId)
    : [...progress.flaggedIds, questionId]
  return { ...progress, flaggedIds }
}

export function recordProgressAnswer(
  progress: ExamProgress,
  answer: QuizAnswer,
): ExamProgress {
  const masteredIds = answer.correct
    ? [...new Set([...progress.masteredIds, answer.questionId])]
    : progress.masteredIds.filter((id) => id !== answer.questionId)
  const failedIds = answer.correct
    ? progress.failedIds.filter((id) => id !== answer.questionId)
    : [...new Set([...progress.failedIds, answer.questionId])]

  return {
    ...progress,
    seenIds: [...new Set([...progress.seenIds, answer.questionId])],
    masteredIds,
    failedIds,
  }
}

export function createActiveSession(
  questionIds: number[],
  mode: StudyMode = 'practice',
  secondsLeft: number | null = null,
  updatedAt = new Date().toISOString(),
  deadlineAt: string | null = null,
): ActiveSession {
  return {
    questionIds: [...questionIds],
    currentIndex: 0,
    answers: [],
    selectedOptions: [],
    solutionRevealed: false,
    mode,
    secondsLeft,
    deadlineAt,
    updatedAt,
  }
}

export function getRemainingSeconds(
  session: Pick<ActiveSession, 'deadlineAt' | 'secondsLeft'>,
  now: number,
): number | null {
  if (!session.deadlineAt) return session.secondsLeft
  return Math.max(0, Math.ceil((Date.parse(session.deadlineAt) - now) / 1000))
}

export function validateActiveSession(value: unknown, exam: Exam): ActiveSession | null {
  if (!isRecord(value)) return null

  const {
    questionIds,
    currentIndex,
    answers,
    selectedOptions,
    solutionRevealed,
    mode,
    secondsLeft,
    deadlineAt,
    updatedAt,
  } = value
  if (
    !Array.isArray(questionIds) ||
    questionIds.length === 0 ||
    questionIds.some((id) => typeof id !== 'number' || !Number.isInteger(id))
  ) {
    return null
  }

  const ids = questionIds as number[]
  const uniqueIds = new Set(ids)
  if (uniqueIds.size !== ids.length) return null

  const questionsById = new Map(exam.questions.map((question) => [question.id, question]))
  if (ids.some((id) => !questionsById.has(id))) return null
  if (
    typeof currentIndex !== 'number' ||
    !Number.isInteger(currentIndex) ||
    currentIndex < 0 ||
    currentIndex >= ids.length
  ) {
    return null
  }
  if (!Array.isArray(answers) || !Array.isArray(selectedOptions)) return null
  if (selectedOptions.some((option) => typeof option !== 'string')) return null
  if (typeof solutionRevealed !== 'boolean') return null
  if (mode !== 'practice' && mode !== 'exam') return null
  if (
    deadlineAt !== undefined &&
    deadlineAt !== null &&
    (typeof deadlineAt !== 'string' || !Number.isFinite(Date.parse(deadlineAt)))
  ) {
    return null
  }
  if (mode === 'practice' && deadlineAt != null) return null
  if (mode === 'exam' && (secondsLeft === null) !== (deadlineAt == null)) return null
  if (secondsLeft !== null && (
    typeof secondsLeft !== 'number' || !Number.isInteger(secondsLeft) || secondsLeft < 0
  )) {
    return null
  }
  if (typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt))) return null

  const validatedAnswers: QuizAnswer[] = []
  const answeredIds = new Set<number>()
  for (const answer of answers) {
    if (!isRecord(answer)) return null
    const question = typeof answer.questionId === 'number'
      ? questionsById.get(answer.questionId)
      : undefined
    if (
      typeof answer.questionId !== 'number' ||
      typeof answer.questionNumber !== 'string' ||
      typeof answer.correct !== 'boolean' ||
      !question ||
      question.number !== answer.questionNumber ||
      !uniqueIds.has(answer.questionId) ||
      answeredIds.has(answer.questionId)
    ) {
      return null
    }
    answeredIds.add(answer.questionId)
    validatedAnswers.push({
      questionId: answer.questionId,
      questionNumber: answer.questionNumber,
      correct: answer.correct,
    })
  }

  const currentQuestion = questionsById.get(ids[currentIndex])
  if (
    !currentQuestion ||
    selectedOptions.some((optionId) => !currentQuestion.options.some((option) => option.id === optionId))
  ) {
    return null
  }

  return {
    questionIds: [...ids],
    currentIndex,
    answers: validatedAnswers,
    selectedOptions: [...selectedOptions] as string[],
    solutionRevealed,
    mode,
    secondsLeft,
    deadlineAt: typeof deadlineAt === 'string' ? deadlineAt : null,
    updatedAt,
  }
}

export function getResumableSession(progress: ExamProgress, exam: Exam): ActiveSession | null {
  if (!progress.activeSession) return null
  return validateActiveSession(progress.activeSession, exam)
}
