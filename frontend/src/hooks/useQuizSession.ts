import { useCallback, useMemo, useState } from 'react'
import type { Exam } from '../domain/exam'
import type { Question } from '../domain/question'
import { matchesInteractionSolution } from '../domain/question'
import type { QuizAnswer } from '../domain/quiz'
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
  type ActiveSession,
  type BatchSize,
  type ExamProgress,
  type StudyMode,
  type StudySource,
} from '../domain/studyProgress'
import {
  readExamProgress,
  resetExamProgress,
  saveExamProgress,
  validateExamProgress,
} from '../services/storageService'

type SessionState = {
  active: boolean
  finished: boolean
  questionIds: number[]
  questionIndex: number
  selectedOptions: string[]
  selectedOptionsByQuestion: Record<number, string[]>
  placementsByQuestion: Record<number, Record<string, string>>
  solutionRevealed: boolean
  answers: QuizAnswer[]
  mode: StudyMode
  shuffleOptions: boolean
  shuffleSeed: string
  secondsLeft: number | null
  deadlineAt: string | null
  updatedAt: string
}

type SessionModel = {
  loadedExam: Exam | null
  sourceFile: string | null
  ready: boolean
  canPersist: boolean
  progress: ExamProgress | null
  session: SessionState
  storageError: string | null
}

function createIdleSession(): SessionState {
  return {
    active: false,
    finished: false,
    questionIds: [],
    questionIndex: 0,
    selectedOptions: [],
    selectedOptionsByQuestion: {},
    placementsByQuestion: {},
    solutionRevealed: false,
    answers: [],
    mode: 'practice',
    shuffleOptions: true,
    shuffleSeed: '',
    secondsLeft: null,
    deadlineAt: null,
    updatedAt: new Date().toISOString(),
  }
}

function initializeSessionModel(exam: Exam | null): SessionModel {
  if (!exam) {
    return {
      loadedExam: null,
      sourceFile: null,
      ready: false,
      canPersist: false,
      progress: null,
      session: createIdleSession(),
      storageError: null,
    }
  }

  try {
    return {
      loadedExam: exam,
      sourceFile: exam.source_file,
      ready: true,
      canPersist: true,
      progress: readExamProgress(exam),
      session: createIdleSession(),
      storageError: null,
    }
  } catch (error) {
    return {
      loadedExam: exam,
      sourceFile: exam.source_file,
      ready: true,
      canPersist: false,
      progress: createEmptyExamProgress(exam.source_file),
      session: createIdleSession(),
      storageError: error instanceof Error ? error.message : 'No se pudo leer el progreso del examen.',
    }
  }
}

function toActiveSession(session: SessionState): ActiveSession {
  return {
    questionIds: session.questionIds,
    currentIndex: session.questionIndex,
    answers: session.answers,
    selectedOptions: session.selectedOptions,
    selectedOptionsByQuestion: session.selectedOptionsByQuestion,
    placementsByQuestion: session.placementsByQuestion,
    solutionRevealed: session.solutionRevealed,
    mode: session.mode,
    shuffleOptions: session.shuffleOptions,
    shuffleSeed: session.shuffleSeed,
    secondsLeft: session.secondsLeft,
    deadlineAt: session.deadlineAt,
    updatedAt: session.updatedAt,
  }
}

function fromActiveSession(activeSession: ActiveSession): SessionState {
  return {
    active: true,
    finished: false,
    questionIds: activeSession.questionIds,
    questionIndex: activeSession.currentIndex,
    selectedOptions: activeSession.selectedOptions,
    selectedOptionsByQuestion: activeSession.selectedOptionsByQuestion,
    placementsByQuestion: activeSession.placementsByQuestion,
    solutionRevealed: activeSession.solutionRevealed,
    answers: activeSession.answers,
    mode: activeSession.mode,
    shuffleOptions: activeSession.shuffleOptions,
    shuffleSeed: activeSession.shuffleSeed,
    secondsLeft: activeSession.secondsLeft,
    deadlineAt: activeSession.deadlineAt,
    updatedAt: activeSession.updatedAt,
  }
}

function answersMatch(selected: readonly string[], correct: readonly string[]): boolean {
  return selected.length === correct.length && correct.every((answer) => selected.includes(answer))
}

export function useQuizSession(exam: Exam | null) {
  const [model, setModel] = useState<SessionModel>(() => initializeSessionModel(exam))

  if (model.loadedExam !== exam) {
    setModel(initializeSessionModel(exam))
  }

  const commitModel = useCallback((nextModel: SessionModel) => {
    let committedModel = nextModel
    if (
      exam &&
      nextModel.canPersist &&
      nextModel.progress &&
      nextModel.sourceFile === exam.source_file
    ) {
      try {
        saveExamProgress(exam, nextModel.progress)
        if (nextModel.storageError) committedModel = { ...nextModel, storageError: null }
      } catch (error) {
        committedModel = {
          ...nextModel,
          storageError: error instanceof Error
            ? error.message
            : 'No se pudo guardar el progreso del examen.',
        }
      }
    }
    setModel(committedModel)
  }, [exam])

  const currentQuestion: Question | null = exam
    ? exam.questions.find((question) => question.id === model.session.questionIds[model.session.questionIndex]) ?? null
    : null
  const currentAnswer = currentQuestion
    ? model.session.answers.find((answer) => answer.questionId === currentQuestion.id) ?? null
    : null
  const currentPlacements = useMemo(
    () => currentQuestion
      ? model.session.placementsByQuestion[currentQuestion.id] ?? {}
      : {},
    [currentQuestion, model.session.placementsByQuestion],
  )
  const progress = model.sourceFile === exam?.source_file ? model.progress : null
  const isFlagged = Boolean(progress && currentQuestion && progress.flaggedIds.includes(currentQuestion.id))

  const startDailySession = useCallback((
    source: StudySource,
    size: BatchSize,
    mode: StudyMode = 'practice',
    timeLimitMinutes: number | null = null,
    searchQuery = '',
    shuffleOptions = true,
  ): number => {
    if (!exam || !model.ready || !model.progress) return 0
    const questionIds = selectDailyQuestionIds(exam, model.progress, source, size, searchQuery)
    if (questionIds.length === 0) return 0

    const now = new Date().toISOString()
    const secondsLeft = mode === 'exam' && timeLimitMinutes !== null
      ? Math.round(timeLimitMinutes * 60)
      : null
    const deadlineAt = secondsLeft === null
      ? null
      : new Date(Date.parse(now) + secondsLeft * 1000).toISOString()
    const session = fromActiveSession(
      createActiveSession(questionIds, mode, secondsLeft, now, deadlineAt, shuffleOptions),
    )
    const progress = {
      ...markQuestionSeen(model.progress, questionIds[0]),
      activeSession: toActiveSession(session),
      updatedAt: now,
    }
    commitModel({ ...model, progress, session })
    return questionIds.length
  }, [commitModel, exam, model])

  const resumeSession = useCallback((): boolean => {
    if (!exam || !model.progress?.activeSession || !model.canPersist) return false
    const activeSession = getResumableSession(model.progress, exam)
    if (!activeSession) {
      setModel({ ...model, storageError: 'La sesión guardada ya no coincide con las preguntas de este examen.' })
      return false
    }

    const now = new Date().toISOString()
    const session = { ...fromActiveSession(activeSession), updatedAt: now }
    const progress = {
      ...markQuestionSeen(model.progress, activeSession.questionIds[activeSession.currentIndex]),
      activeSession: toActiveSession(session),
      updatedAt: now,
    }
    commitModel({ ...model, progress, session })
    return true
  }, [commitModel, exam, model])

  const importHandoffProgress = useCallback((value: unknown): void => {
    if (!exam || !model.canPersist) {
      throw new Error('No se pudo preparar el examen para recibir la sesión.')
    }
    const transferred = validateExamProgress(value, exam)
    if (!transferred.activeSession) {
      throw new Error('El QR no incluye una sesión activa para reanudar.')
    }
    const local = readExamProgress(exam)
    const progress = mergeTransferredProgress(local, transferred)
    const activeSession = getResumableSession(progress, exam)
    if (!activeSession) {
      throw new Error('La sesión del QR no coincide con las preguntas de este examen.')
    }
    saveExamProgress(exam, progress)
    setModel({
      ...model,
      loadedExam: exam,
      sourceFile: exam.source_file,
      ready: true,
      canPersist: true,
      progress,
      session: fromActiveSession(activeSession),
      storageError: null,
    })
  }, [exam, model])

  const discardSession = useCallback(() => {
    if (!model.progress) return
    const now = new Date().toISOString()
    commitModel({
      ...model,
      progress: { ...model.progress, activeSession: null, updatedAt: now },
      session: { ...createIdleSession(), updatedAt: now },
    })
  }, [commitModel, model])

  const resetProgress = useCallback(() => {
    if (!exam) return
    try {
      const progress = resetExamProgress(exam)
      setModel({
        ...model,
        loadedExam: exam,
        sourceFile: exam.source_file,
        ready: true,
        canPersist: true,
        progress,
        session: createIdleSession(),
        storageError: null,
      })
    } catch (error) {
      setModel({
        ...model,
        storageError: error instanceof Error ? error.message : 'No se pudo reiniciar el progreso.',
      })
    }
  }, [exam, model])

  const selectOption = useCallback((optionId: string) => {
    if (
      !currentQuestion ||
      !model.session.active ||
      currentQuestion.type === 'hotspot' ||
      currentQuestion.type === 'drag-drop'
    ) {
      return
    }
    if (model.session.answers.some((answer) => answer.questionId === currentQuestion.id)) return

    const selectedOptions = currentQuestion.type === 'single'
      ? [optionId]
      : model.session.selectedOptions.includes(optionId)
        ? model.session.selectedOptions.filter((selected) => selected !== optionId)
        : [...model.session.selectedOptions, optionId]
    const now = new Date().toISOString()
    const session = {
      ...model.session,
      selectedOptions,
      selectedOptionsByQuestion: {
        ...model.session.selectedOptionsByQuestion,
        [currentQuestion.id]: selectedOptions,
      },
      updatedAt: now,
    }
    const progress = model.progress
      ? { ...model.progress, activeSession: toActiveSession(session), updatedAt: now }
      : null
    commitModel({ ...model, progress, session })
  }, [commitModel, currentQuestion, model])

  const revealSolution = useCallback(() => {
    const now = new Date().toISOString()
    const session = { ...model.session, solutionRevealed: true, updatedAt: now }
    const progress = model.progress
      ? { ...model.progress, activeSession: toActiveSession(session), updatedAt: now }
      : null
    commitModel({ ...model, progress, session })
  }, [commitModel, model])

  const recordAnswer = useCallback((correct: boolean) => {
    if (!exam || !currentQuestion || !model.session.active || !model.progress) return
    if (model.session.answers.some((answer) => answer.questionId === currentQuestion.id)) return
    if (
      model.session.mode === 'exam' &&
      getRemainingSeconds(model.session, Date.now()) === 0
    ) {
      return
    }

    const now = new Date().toISOString()
    const answer: QuizAnswer = {
      questionId: currentQuestion.id,
      questionNumber: currentQuestion.number,
      correct,
    }
    const session = {
      ...model.session,
      solutionRevealed: true,
      answers: [...model.session.answers, answer],
      updatedAt: now,
    }
    const progress = {
      ...recordProgressAnswer(model.progress, answer),
      activeSession: toActiveSession(session),
      updatedAt: now,
    }
    commitModel({ ...model, progress, session })
  }, [commitModel, currentQuestion, exam, model])

  const submitAnswer = useCallback(() => {
    if (!currentQuestion) return
    recordAnswer(answersMatch(model.session.selectedOptions, currentQuestion.correct_answers))
  }, [currentQuestion, model.session.selectedOptions, recordAnswer])

  const setPlacement = useCallback((targetId: string, itemId: string | null) => {
    const interaction = currentQuestion?.interaction
    if (
      !interaction ||
      !model.session.active ||
      currentAnswer ||
      !interaction.targets.some((target) => target.id === targetId) ||
      (itemId !== null && !interaction.items.some((item) => item.id === itemId))
    ) {
      return
    }

    const placements = { ...currentPlacements }
    if (itemId === null) {
      delete placements[targetId]
    } else if (interaction.kind === 'order') {
      for (const [placedTarget, placedItem] of Object.entries(placements)) {
        if (placedItem === itemId) delete placements[placedTarget]
      }
    }
    if (itemId !== null) placements[targetId] = itemId
    const placementsByQuestion = {
      ...model.session.placementsByQuestion,
      [currentQuestion.id]: placements,
    }
    const now = new Date().toISOString()
    const session = { ...model.session, placementsByQuestion, updatedAt: now }
    const progress = model.progress
      ? { ...model.progress, activeSession: toActiveSession(session), updatedAt: now }
      : null
    commitModel({ ...model, progress, session })
  }, [commitModel, currentAnswer, currentPlacements, currentQuestion, model])

  const submitInteraction = useCallback(() => {
    const interaction = currentQuestion?.interaction
    if (!interaction || interaction.targets.some((target) => !currentPlacements[target.id])) return
    recordAnswer(matchesInteractionSolution(interaction, currentPlacements))
  }, [currentPlacements, currentQuestion, recordAnswer])

  const advance = useCallback(() => {
    if (!currentQuestion || !currentAnswer || !model.progress) return
    const nextIndex = model.session.questionIndex + 1
    const nextQuestionId = model.session.questionIds[nextIndex]
    if (nextQuestionId === undefined) return

    const now = new Date().toISOString()
    const session = {
      ...model.session,
      questionIndex: nextIndex,
      selectedOptions: model.session.selectedOptionsByQuestion[nextQuestionId] ?? [],
      solutionRevealed: false,
      updatedAt: now,
    }
    const progress = {
      ...markQuestionSeen(model.progress, nextQuestionId),
      activeSession: toActiveSession(session),
      updatedAt: now,
    }
    commitModel({ ...model, progress, session })
  }, [commitModel, currentAnswer, currentQuestion, model])

  const navigateToQuestion = useCallback((index: number) => {
    if (
      !model.session.active ||
      !model.progress ||
      index < 0 ||
      index >= model.session.questionIds.length
    ) {
      return
    }

    const now = new Date().toISOString()
    const questionId = model.session.questionIds[index]
    const session = {
      ...model.session,
      questionIndex: index,
      selectedOptions: model.session.selectedOptionsByQuestion[questionId] ?? [],
      solutionRevealed: model.session.answers.some((answer) => answer.questionId === questionId),
      updatedAt: now,
    }
    const progress = {
      ...markQuestionSeen(model.progress, questionId),
      activeSession: toActiveSession(session),
      updatedAt: now,
    }
    commitModel({ ...model, progress, session })
  }, [commitModel, model])

  const finish = useCallback((timeExpired = false): QuizAnswer[] => {
    const now = new Date().toISOString()
    let answers = model.session.answers
    let progress = model.progress
    if (timeExpired && exam && model.session.mode === 'exam') {
      const answeredIds = new Set(answers.map((answer) => answer.questionId))
      const unansweredAnswers = model.session.questionIds
        .filter((questionId) => !answeredIds.has(questionId))
        .map((questionId): QuizAnswer => {
          const question = exam.questions.find((item) => item.id === questionId)
          if (!question) throw new Error(`No se encontró la pregunta ${questionId} al cerrar el simulacro.`)
          return {
            questionId,
            questionNumber: question.number,
            correct: false,
          }
        })
      answers = [...answers, ...unansweredAnswers]
      if (progress) {
        progress = unansweredAnswers.reduce(recordProgressAnswer, progress)
      }
    }

    commitModel({
      ...model,
      progress: progress
        ? { ...progress, activeSession: null, updatedAt: now }
        : null,
      session: { ...model.session, answers, active: false, finished: true, updatedAt: now },
    })
    return answers
  }, [commitModel, exam, model])

  const reset = useCallback(() => {
    if (!exam || !model.session.questionIds.length || !model.progress) return
    const now = new Date().toISOString()
    const deadlineAt = model.session.mode === 'exam' && model.session.secondsLeft !== null
      ? new Date(Date.parse(now) + model.session.secondsLeft * 1000).toISOString()
      : null
    const session = fromActiveSession(
      createActiveSession(
        model.session.questionIds,
        model.session.mode,
        model.session.secondsLeft,
        now,
        deadlineAt,
        model.session.shuffleOptions,
      ),
    )
    const progress = {
      ...markQuestionSeen(model.progress, session.questionIds[0]),
      activeSession: toActiveSession(session),
      updatedAt: now,
    }
    commitModel({ ...model, progress, session })
  }, [commitModel, exam, model])

  const toggleFlagged = useCallback(() => {
    if (!currentQuestion || !model.progress) return
    const now = new Date().toISOString()
    const session = { ...model.session, updatedAt: now }
    const progress = {
      ...toggleQuestionFlag(model.progress, currentQuestion.id),
      seenIds: [...new Set([...model.progress.seenIds, currentQuestion.id])],
      activeSession: session.active ? toActiveSession(session) : model.progress.activeSession,
      updatedAt: now,
    }
    commitModel({ ...model, progress, session })
  }, [commitModel, currentQuestion, model])

  return {
    currentQuestion,
    questionIndex: model.session.questionIndex,
    questionIds: model.session.questionIds,
    questionCount: model.session.questionIds.length,
    selectedOptions: model.session.selectedOptions,
    selectedOptionsByQuestion: model.session.selectedOptionsByQuestion,
    currentPlacements,
    placementsByQuestion: model.session.placementsByQuestion,
    solutionRevealed: model.session.solutionRevealed,
    answers: model.session.answers,
    mode: model.session.mode,
    shuffleOptions: model.session.shuffleOptions,
    shuffleSeed: model.session.shuffleSeed,
    secondsLeft: model.session.secondsLeft,
    deadlineAt: model.session.deadlineAt,
    currentAnswer,
    isComplete: model.session.finished,
    isActive: model.session.active,
    isFlagged,
    progress,
    progressReady: model.ready && model.sourceFile === exam?.source_file,
    storageError: model.storageError,
    selectOption,
    setPlacement,
    revealSolution,
    recordAnswer,
    submitAnswer,
    submitInteraction,
    advance,
    navigateToQuestion,
    startDailySession,
    resumeSession,
    importHandoffProgress,
    discardSession,
    resetProgress,
    toggleFlagged,
    finish,
    reset,
  }
}
