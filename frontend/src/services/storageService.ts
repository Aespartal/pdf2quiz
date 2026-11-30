import type { Exam } from '../domain/exam'
import type { QuizAnswer } from '../domain/quiz'

export type FailedQuestion = {
  sourceFile: string
  questionNumber: string
  prompt: string
  explanation: string | null
  recordedAt: string
}

const FAILED_QUESTIONS_KEY = 'pdf2quiz.failedQuestions'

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
