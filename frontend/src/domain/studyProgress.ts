import type { Exam } from './exam'
import type { QuizAnswer } from './quiz'

export type StudyMode = 'practice' | 'exam'
export type StudySource = 'pending' | 'review' | 'all' | 'search'
export type BatchSize = number | 'all'

export type ActiveSession = {
  questionIds: number[]
  currentIndex: number
  answers: QuizAnswer[]
  selectedOptions: string[]
  selectedOptionsByQuestion: Record<number, string[]>
  placementsByQuestion: Record<number, Record<string, string>>
  solutionRevealed: boolean
  mode: StudyMode
  shuffleOptions: boolean
  shuffleSeed: string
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
  boxLevels: Record<number, number>
  correctStreaks: Record<number, number>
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
    boxLevels: {},
    correctStreaks: {},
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
  const boxLevels = { ...local.boxLevels, ...transferred.boxLevels }
  const correctStreaks = { ...local.correctStreaks, ...transferred.correctStreaks }
  for (const id of masteredIds) {
    boxLevels[id] = 3
    correctStreaks[id] = 2
  }
  for (const id of failedIds) {
    if (boxLevels[id] !== 3) boxLevels[id] = 1
    if (boxLevels[id] === 1) correctStreaks[id] = 0
  }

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
    boxLevels,
    correctStreaks,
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
  searchQuery = '',
): number[] {
  const seenIds = new Set([
    ...progress.seenIds,
    ...progress.masteredIds,
    ...progress.failedIds,
    ...progress.flaggedIds,
  ])
  const reviewIds = new Set([
    ...progress.failedIds,
    ...progress.flaggedIds,
    ...Object.entries(progress.boxLevels)
      .filter(([, level]) => level === 1 || level === 2)
      .map(([id]) => Number(id)),
  ])
  const eligible = exam.questions
    .filter((question) => {
      if (source === 'pending') return !seenIds.has(question.id)
      if (source === 'review') return reviewIds.has(question.id)
      if (source === 'search') {
        return searchQuery.trim().length > 0 && questionMatchesSearch(question, searchQuery)
      }
      if (source === 'all') return true
      return true
    })
    .filter((question) => {
      if (source === 'search') return true
      return searchQuery.trim().length === 0 || questionMatchesSearch(question, searchQuery)
    })
    .map((question, index) => ({ id: question.id, index }))
    .sort((left, right) => {
      if (source !== 'review') return left.index - right.index
      const priority = (id: number) => {
        const level = progress.boxLevels[id] ?? 0
        return level === 1 ? 0 : level === 2 ? 1 : 2
      }
      return priority(left.id) - priority(right.id) || left.index - right.index
    })
    .map(({ id }) => id)

  return size === 'all'
    ? eligible
    : eligible.slice(0, Math.max(0, Math.floor(size)))
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
}

export function questionMatchesSearch(
  question: Exam['questions'][number],
  query: string,
): boolean {
  const searchableText = [
    question.prompt,
    ...question.options.map((option) => option.text),
    question.explanation ?? '',
  ].join(' ')
  const normalizedQuery = normalizeSearchText(query)
  return normalizedQuery.length > 0 &&
    normalizeSearchText(searchableText).includes(normalizedQuery)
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
  const previousLevel = progress.boxLevels[answer.questionId] ?? 0
  const streak = answer.correct
    ? Math.min(2, (progress.correctStreaks[answer.questionId] ?? 0) + 1)
    : 0
  const level = answer.correct ? Math.min(3, streak + 1) : 1
  const boxLevels = { ...progress.boxLevels, [answer.questionId]: level }
  const correctStreaks = { ...progress.correctStreaks, [answer.questionId]: streak }
  const masteredIds = level === 3
    ? [...new Set([...progress.masteredIds, answer.questionId])]
    : progress.masteredIds.filter((id) => id !== answer.questionId)
  const failedIds = answer.correct
    ? progress.failedIds.filter((id) => id !== answer.questionId)
    : [...new Set([...progress.failedIds, answer.questionId])]

  if (!answer.correct && previousLevel === 3) {
    boxLevels[answer.questionId] = 1
  }

  return {
    ...progress,
    seenIds: [...new Set([...progress.seenIds, answer.questionId])],
    masteredIds,
    failedIds,
    boxLevels,
    correctStreaks,
  }
}

export function createActiveSession(
  questionIds: number[],
  mode: StudyMode = 'practice',
  secondsLeft: number | null = null,
  updatedAt = new Date().toISOString(),
  deadlineAt: string | null = null,
  shuffleOptions = true,
  shuffleSeed = updatedAt,
): ActiveSession {
  return {
    questionIds: [...questionIds],
    currentIndex: 0,
    answers: [],
    selectedOptions: [],
    selectedOptionsByQuestion: {},
    placementsByQuestion: {},
    solutionRevealed: false,
    mode,
    shuffleOptions,
    shuffleSeed,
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
    shuffleSeed,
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
  if (shuffleSeed !== undefined && typeof shuffleSeed !== 'string') return null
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
    selectedOptions.some((optionId) => !currentQuestion.options.some((option) => option.id === optionId)) ||
    (value.shuffleOptions !== undefined && typeof value.shuffleOptions !== 'boolean')
  ) {
    return null
  }

  const selectedOptionsByQuestion: Record<number, string[]> = {}
  if (value.selectedOptionsByQuestion !== undefined) {
    if (!isRecord(value.selectedOptionsByQuestion)) return null
    for (const [rawId, selected] of Object.entries(value.selectedOptionsByQuestion)) {
      const id = Number(rawId)
      const question = questionsById.get(id)
      if (
        !question ||
        !uniqueIds.has(id) ||
        !Array.isArray(selected) ||
        selected.some((optionId) =>
          typeof optionId !== 'string' ||
          !question.options.some((option) => option.id === optionId)) ||
        new Set(selected).size !== selected.length
      ) {
        return null
      }
      selectedOptionsByQuestion[id] = [...selected] as string[]
    }
  }
  if (selectedOptions.length > 0) {
    selectedOptionsByQuestion[ids[currentIndex]] = [...selectedOptions] as string[]
  } else {
    delete selectedOptionsByQuestion[ids[currentIndex]]
  }

  const placementsByQuestion: Record<number, Record<string, string>> = {}
  if (value.placementsByQuestion !== undefined) {
    if (!isRecord(value.placementsByQuestion)) return null
    for (const [rawId, rawPlacements] of Object.entries(value.placementsByQuestion)) {
      const id = Number(rawId)
      const question = questionsById.get(id)
      if (!question?.interaction || !uniqueIds.has(id) || !isRecord(rawPlacements)) return null
      const targetIds = new Set(question.interaction.targets.map((target) => target.id))
      const itemIds = new Set(question.interaction.items.map((item) => item.id))
      const entries = Object.entries(rawPlacements)
      if (
        entries.some(([targetId, itemId]) =>
          !targetIds.has(targetId) ||
          typeof itemId !== 'string' ||
          !itemIds.has(itemId)) ||
        (question.interaction.kind === 'order' &&
          new Set(entries.map(([, itemId]) => itemId)).size !== entries.length)
      ) {
        return null
      }
      placementsByQuestion[id] = {}
      for (const [targetId, itemId] of entries) {
        if (typeof itemId !== 'string') return null
        placementsByQuestion[id][targetId] = itemId
      }
    }
  }

  return {
    questionIds: [...ids],
    currentIndex,
    answers: validatedAnswers,
    selectedOptions: [...selectedOptions] as string[],
    selectedOptionsByQuestion,
    placementsByQuestion,
    solutionRevealed,
    mode,
    shuffleOptions: typeof value.shuffleOptions === 'boolean' ? value.shuffleOptions : true,
    shuffleSeed: typeof shuffleSeed === 'string' ? shuffleSeed : updatedAt,
    secondsLeft,
    deadlineAt: typeof deadlineAt === 'string' ? deadlineAt : null,
    updatedAt,
  }
}

export function getResumableSession(progress: ExamProgress, exam: Exam): ActiveSession | null {
  if (!progress.activeSession) return null
  return validateActiveSession(progress.activeSession, exam)
}
