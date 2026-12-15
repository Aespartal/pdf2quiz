import type { Exam } from '../domain/exam'
import {
  EXAM_SCHEMA_VERSION,
  normalizeCachedExamTitle,
  validateExam,
} from '../domain/exam'
import type { QuizAnswer } from '../domain/quiz'
import {
  createEmptyExamProgress,
  validateActiveSession,
  type ExamProgress,
} from '../domain/studyProgress'

export type FailedQuestion = {
  sourceFile: string
  questionNumber: string
  prompt: string
  explanation: string | null
  recordedAt: string
}

const FAILED_QUESTIONS_KEY = 'pdf2quiz.failedQuestions'
const EXAM_PROGRESS_KEY = 'pdf2quiz.examProgress.v1'
const EXAM_CACHE_DATABASE = 'pdf2quiz-exam-cache'
const EXAM_CACHE_STORE = 'exams'
const LAST_EXAM_KEY = 'last'
const EXAM_TITLE_KEY = 'pdf2quiz.examTitles'

type StoredExamProgress = {
  version: 1
  exams: Record<string, unknown>
  legacyImported: string[]
}

type CachedExam = {
  key: string
  schemaVersion: number
  exam: Exam
  updatedAt: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const progressKey = (sourceFile: string): string => sourceFile.trim().toLowerCase()

function readStoredProgress(): StoredExamProgress {
  const stored = localStorage.getItem(EXAM_PROGRESS_KEY)
  if (!stored) return { version: 1, exams: {}, legacyImported: [] }

  let value: unknown
  try {
    value = JSON.parse(stored)
  } catch {
    throw new Error('El progreso guardado no es JSON válido.')
  }
  if (
    !isRecord(value) ||
    (value.version !== undefined && value.version !== 1) ||
    !isRecord(value.exams) ||
    !Array.isArray(value.legacyImported) ||
    value.legacyImported.some((source) => typeof source !== 'string')
  ) {
    throw new Error('El progreso guardado tiene un formato no válido.')
  }
  return {
    version: 1,
    exams: value.exams,
    legacyImported: value.legacyImported as string[],
  }
}

export function validateExamProgress(value: unknown, exam: Exam): ExamProgress {
  if (!isRecord(value)) throw new Error('El progreso de este examen tiene un formato no válido.')
  const { sourceFile, seenIds, masteredIds, failedIds, flaggedIds, activeSession, updatedAt } = value
  const validIds = new Set(exam.questions.map((question) => question.id))
  const isIdList = (ids: unknown): ids is number[] =>
    Array.isArray(ids) &&
    ids.every((id) => typeof id === 'number' && Number.isInteger(id) && validIds.has(id))

  if (
    typeof sourceFile !== 'string' ||
    progressKey(sourceFile) !== progressKey(exam.source_file) ||
    !isIdList(seenIds) ||
    !isIdList(masteredIds) ||
    !isIdList(failedIds) ||
    !isIdList(flaggedIds) ||
    (activeSession !== null && validateActiveSession(activeSession, exam) === null) ||
    typeof updatedAt !== 'string' ||
    !Number.isFinite(Date.parse(updatedAt))
  ) {
    throw new Error('El progreso de este examen no coincide con las preguntas cargadas.')
  }
  const seen = new Set(seenIds)
  const mastered = new Set(masteredIds)
  const boxLevels: Record<number, number> = {}
  const correctStreaks: Record<number, number> = {}
  const readQuestionState = (
    field: unknown,
    target: Record<number, number>,
    min: number,
    max: number,
  ): boolean => {
    if (!isRecord(field)) return false
    for (const [rawId, level] of Object.entries(field)) {
      const id = Number(rawId)
      if (
        !Number.isInteger(id) ||
        !validIds.has(id) ||
        typeof level !== 'number' ||
        !Number.isInteger(level) ||
        level < min ||
        level > max
      ) {
        return false
      }
      target[id] = level
    }
    return true
  }
  const hasBoxLevels = value.boxLevels !== undefined
  const hasCorrectStreaks = value.correctStreaks !== undefined
  if (
    (hasBoxLevels && !readQuestionState(value.boxLevels, boxLevels, 1, 3)) ||
    (hasCorrectStreaks && !readQuestionState(value.correctStreaks, correctStreaks, 0, 2))
  ) {
    throw new Error('El progreso de este examen contiene niveles de repaso no válidos.')
  }
  if (!hasBoxLevels) {
    for (const id of masteredIds) boxLevels[id] = 3
    for (const id of failedIds) boxLevels[id] = 1
  }
  if (!hasCorrectStreaks) {
    for (const [rawId, level] of Object.entries(boxLevels)) {
      correctStreaks[Number(rawId)] = level === 1 ? 0 : level - 1
    }
  }
  if (
    failedIds.some((id) => mastered.has(id)) ||
    [...masteredIds, ...failedIds, ...flaggedIds].some((id) => !seen.has(id)) ||
    masteredIds.some((id) => boxLevels[id] !== 3) ||
    failedIds.some((id) => boxLevels[id] !== 1) ||
    Object.entries(boxLevels).some(([id, level]) =>
      (level === 3) !== mastered.has(Number(id))) ||
    Object.entries(correctStreaks).some(([id, streak]) =>
      (boxLevels[Number(id)] ?? 0) > 0 && (
        (boxLevels[Number(id)] === 1 && streak !== 0) ||
        (boxLevels[Number(id)] === 2 && streak !== 1) ||
        (boxLevels[Number(id)] === 3 && streak !== 2)
      ))
  ) {
    throw new Error('El progreso de este examen contiene estados incompatibles.')
  }

  return {
    sourceFile: exam.source_file,
    seenIds: [...new Set(seenIds)],
    masteredIds: [...new Set(masteredIds)],
    failedIds: [...new Set(failedIds)],
    flaggedIds: [...new Set(flaggedIds)],
    boxLevels,
    correctStreaks,
    activeSession: activeSession === null ? null : validateActiveSession(activeSession, exam),
    updatedAt,
  }
}

function migrateFailedQuestionHistory(exam: Exam): ExamProgress {
  const history = readFailedQuestionHistory()
  const legacySource = progressKey(exam.source_file)
  const legacyQuestionNumbers = new Set(
    history
      .filter((entry) => progressKey(entry.sourceFile) === legacySource)
      .map((entry) => entry.questionNumber),
  )
  const failedIds = exam.questions
    .filter((question) => legacyQuestionNumbers.has(question.number))
    .map((question) => question.id)

  return {
    ...createEmptyExamProgress(exam.source_file),
    seenIds: failedIds,
    failedIds,
    boxLevels: Object.fromEntries(failedIds.map((id) => [id, 1])),
    correctStreaks: Object.fromEntries(failedIds.map((id) => [id, 0])),
  }
}

function writeStoredProgress(store: StoredExamProgress): void {
  localStorage.setItem(EXAM_PROGRESS_KEY, JSON.stringify(store))
}

export function readExamProgress(exam: Exam): ExamProgress {
  const store = readStoredProgress()
  const key = progressKey(exam.source_file)
  const storedProgress = store.exams[key]
  if (storedProgress !== undefined) return validateExamProgress(storedProgress, exam)

  const alreadyMigrated = store.legacyImported.includes(key)
  const progress = alreadyMigrated
    ? createEmptyExamProgress(exam.source_file)
    : migrateFailedQuestionHistory(exam)
  writeStoredProgress({
    ...store,
    exams: { ...store.exams, [key]: progress },
    legacyImported: alreadyMigrated ? store.legacyImported : [...store.legacyImported, key],
  })
  return progress
}

export function saveExamProgress(exam: Exam, progress: ExamProgress): void {
  if (progress.sourceFile !== exam.source_file) {
    throw new Error('No se puede guardar progreso asociado a otro examen.')
  }
  const validatedProgress = validateExamProgress(progress, exam)
  const store = readStoredProgress()
  const key = progressKey(exam.source_file)
  writeStoredProgress({
    ...store,
    exams: { ...store.exams, [key]: validatedProgress },
    legacyImported: store.legacyImported.includes(key)
      ? store.legacyImported
      : [...store.legacyImported, key],
  })
}

export function resetExamProgress(exam: Exam): ExamProgress {
  const progress = createEmptyExamProgress(exam.source_file)
  saveExamProgress(exam, progress)
  return progress
}

function openExamCache(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('Este navegador no permite guardar el examen para reanudarlo.'))
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(EXAM_CACHE_DATABASE, 1)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(EXAM_CACHE_STORE)) {
        database.createObjectStore(EXAM_CACHE_STORE, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => {
      const database = request.result
      database.onversionchange = () => database.close()
      resolve(database)
    }
    request.onerror = () => {
      reject(new Error(`No se pudo abrir la caché del examen: ${request.error?.message ?? 'error desconocido'}`))
    }
    request.onblocked = () => reject(new Error('La caché del examen está bloqueada por otra pestaña.'))
  })
}

export async function saveLastExam(exam: Exam): Promise<void> {
  const database = await openExamCache()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(EXAM_CACHE_STORE, 'readwrite')
    transaction.objectStore(EXAM_CACHE_STORE).put({
      key: LAST_EXAM_KEY,
      schemaVersion: EXAM_SCHEMA_VERSION,
      exam,
      updatedAt: new Date().toISOString(),
    } satisfies CachedExam)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(new Error(
      `No se pudo guardar el examen para reanudarlo: ${transaction.error?.message ?? 'error desconocido'}`,
    ))
    transaction.onabort = () => reject(new Error('Se canceló el guardado del examen para reanudarlo.'))
  }).finally(() => database.close())
}

export async function readLastExam(): Promise<Exam | null> {
  const database = await openExamCache()
  const stored = await new Promise<unknown>((resolve, reject) => {
    const transaction = database.transaction(EXAM_CACHE_STORE, 'readonly')
    const request = transaction.objectStore(EXAM_CACHE_STORE).get(LAST_EXAM_KEY)
    let result: unknown
    request.onsuccess = () => {
      result = request.result
    }
    request.onerror = () => reject(new Error(
      `No se pudo recuperar el examen guardado: ${request.error?.message ?? 'error desconocido'}`,
    ))
    transaction.oncomplete = () => resolve(result)
    transaction.onerror = () => reject(new Error(
      `No se pudo leer el examen guardado: ${transaction.error?.message ?? 'error desconocido'}`,
    ))
    transaction.onabort = () => reject(new Error('Se canceló la lectura del examen guardado.'))
  }).finally(() => database.close())

  if (stored === undefined) return null
  if (!isRecord(stored)) throw new Error('El examen guardado tiene un formato no válido.')
  if (
    stored.schemaVersion !== undefined &&
    (typeof stored.schemaVersion !== 'number' ||
      stored.schemaVersion !== EXAM_SCHEMA_VERSION)
  ) {
    throw new Error(`La caché usa un esquema no compatible. Se requiere la versión ${EXAM_SCHEMA_VERSION}.`)
  }
  const validation = validateExam(stored.exam)
  if (!validation.valid) {
    throw new Error(`El examen guardado no es válido: ${validation.errors[0]}`)
  }
  const customTitle = readExamTitle(validation.exam)
  return customTitle
    ? { ...validation.exam, title: customTitle }
    : { ...validation.exam, title: normalizeCachedExamTitle(validation.exam) }
}

export function readExamTitle(exam: Exam): string | null {
  try {
    const stored = localStorage.getItem(EXAM_TITLE_KEY)
    if (!stored) return null
    const titles = JSON.parse(stored) as unknown
    if (!isRecord(titles)) return null
    const title = titles[progressKey(exam.source_file)]
    return typeof title === 'string' && title.trim().length > 0 ? title.trim() : null
  } catch {
    return null
  }
}

export function saveExamTitle(exam: Exam, title: string): void {
  const normalized = title.trim()
  if (!normalized) throw new Error('El título no puede estar vacío.')
  let titles: Record<string, unknown> = {}
  try {
    const stored = localStorage.getItem(EXAM_TITLE_KEY)
    const parsed = stored ? JSON.parse(stored) as unknown : {}
    if (isRecord(parsed)) titles = parsed
  } catch {
    titles = {}
  }
  localStorage.setItem(EXAM_TITLE_KEY, JSON.stringify({
    ...titles,
    [progressKey(exam.source_file)]: normalized,
  }))
}

function isFailedQuestion(value: unknown): value is FailedQuestion {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.sourceFile === 'string' &&
    typeof entry.questionNumber === 'string' &&
    typeof entry.prompt === 'string' &&
    (typeof entry.explanation === 'string' || entry.explanation === null) &&
    typeof entry.recordedAt === 'string'
  )
}

export function readFailedQuestionHistory(): FailedQuestion[] {
  const stored = localStorage.getItem(FAILED_QUESTIONS_KEY)
  if (!stored) return []

  let value: unknown
  try {
    value = JSON.parse(stored)
  } catch {
    throw new Error('El historial guardado de preguntas falladas no es JSON válido.')
  }
  if (!Array.isArray(value)) {
    throw new Error('El historial guardado de preguntas falladas tiene un formato no válido.')
  }
  const entries = (value as unknown[]).filter(isFailedQuestion)
  if (entries.length !== value.length) {
    throw new Error('El historial guardado de preguntas falladas contiene registros no válidos.')
  }
  return entries
}

export function saveFailedQuestions(
  exam: Exam,
  answers: readonly QuizAnswer[],
): FailedQuestion[] {
  const history = readFailedQuestionHistory()
  const knownEntries = new Set(
    history.map((entry) => `${entry.sourceFile}:${entry.questionNumber}`),
  )

  for (const answer of answers) {
    if (answer.correct) continue
    const key = `${exam.source_file}:${answer.questionNumber}`
    if (knownEntries.has(key)) continue
    const question = exam.questions.find((item) => item.id === answer.questionId)
    if (!question) {
      throw new Error(`No se encontró la pregunta ${answer.questionNumber} para guardarla en el historial.`)
    }
    history.push({
      sourceFile: exam.source_file,
      questionNumber: question.number,
      prompt: question.prompt,
      explanation: question.explanation,
      recordedAt: new Date().toISOString(),
    })
    knownEntries.add(key)
  }

  localStorage.setItem(FAILED_QUESTIONS_KEY, JSON.stringify(history))
  return history
}
