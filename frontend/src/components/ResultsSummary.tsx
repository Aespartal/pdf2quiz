import { ArrowLeft, BookOpenCheck, LockKeyhole, RotateCcw } from 'lucide-react'
import type { Exam } from '../domain/exam'
import type { QuizAnswer } from '../domain/quiz'
import type { StudyMode } from '../domain/studyProgress'
import type { FailedQuestion } from '../services/storageService'

type ResultsSummaryProps = {
  exam: Exam
  answers: readonly QuizAnswer[]
  placementsByQuestion: Record<number, Record<string, string>>
  questionCount: number
  mode: StudyMode
  didTimeExpire: boolean
  history: FailedQuestion[]
  storageError: string | null
  onRestart: () => void
  onReturn: () => void
}

export function ResultsSummary({
  exam,
  answers,
  placementsByQuestion,
  questionCount,
  mode,
  didTimeExpire,
  history,
  storageError,
  onRestart,
  onReturn,
}: ResultsSummaryProps) {
  const correctCount = answers.filter((answer) => answer.correct).length
  const failedAnswers = answers.filter((answer) => !answer.correct)
  const unansweredCount = Math.max(0, questionCount - answers.length)
  const score = questionCount === 0 ? 0 : Math.round((correctCount / questionCount) * 100)

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="wordmark">
          <span className="wordmark-icon"><BookOpenCheck size={18} strokeWidth={2.2} /></span>
          <span>pdf<span>2</span>quiz</span>
        </div>
        <div className="privacy-chip"><LockKeyhole size={13} /> Resultados locales</div>
      </header>

      <section className="results-layout" aria-labelledby="results-title">
        <p className="eyebrow">
          <span className="eyebrow-line" /> RESULTADOS / {mode === 'exam' ? 'SIMULACRO' : 'PRÁCTICA'}
        </p>
        <h1 id="results-title">Sesión completada.</h1>
        <p className="results-exam-title">{exam.title}</p>
        {didTimeExpire && (
          <p className="timer-expired-message" role="status">
            Se agotó el tiempo; el simulacro se entregó automáticamente y las preguntas restantes se marcaron para repasar.
          </p>
        )}

        <div className="results-score">
          <strong>{score}%</strong>
          <div>
            <span>{correctCount} de {questionCount} acertadas</span>
            <span>{failedAnswers.length} para repasar</span>
            {unansweredCount > 0 && <span>{unansweredCount} sin responder</span>}
          </div>
        </div>

        {storageError ? (
          <p className="storage-message" role="status">{storageError}</p>
        ) : (
          <p className="storage-message" role="status">
            {failedAnswers.length > 0
              ? `Historial local actualizado · ${history.length} preguntas falladas guardadas`
              : unansweredCount > 0
                ? 'Las preguntas sin responder no se han marcado como falladas.'
                : 'No hay preguntas falladas que guardar en esta sesión.'}
          </p>
        )}

        {failedAnswers.length > 0 && (
          <section className="failed-list" aria-labelledby="failed-title">
            <h2 id="failed-title">Preguntas para repasar</h2>
            <ul>
              {failedAnswers.map((answer) => {
                const question = exam.questions.find((item) => item.id === answer.questionId)
                const correctOptions = question
                  ? question.options
                    .filter((option) => question.correct_answers.includes(option.id))
                    .map((option) => `${option.id}. ${option.text}`)
                  : []
                const interaction = question?.interaction
                const correctPlacements = interaction
                  ? interaction.targets.map((target) => {
                    const item = interaction.items.find(
                      (candidate) => candidate.id === interaction.correct_placements[target.id],
                    )
                    return `${target.label}: ${item?.text ?? ''}`
                  })
                  : []
                const submittedPlacements = interaction
                  ? interaction.targets.map((target) => {
                    const item = interaction.items.find(
                      (candidate) =>
                        candidate.id === placementsByQuestion[answer.questionId]?.[target.id],
                    )
                    return `${target.label}: ${item?.text ?? 'Sin respuesta'}`
                  })
                  : []
                return (
                  <li key={answer.questionId}>
                    <strong>QUESTION {answer.questionNumber}</strong>
                    <p>{question?.prompt}</p>
                    {mode === 'exam' && question && (
                      <div className="exam-review-answer">
                        {correctOptions.length > 0 && (
                          <p><strong>Respuesta correcta:</strong> {correctOptions.join(' · ')}</p>
                        )}
                        {correctPlacements.length > 0 && (
                          <>
                            <p><strong>Solución correcta:</strong> {correctPlacements.join(' · ')}</p>
                            <p><strong>Tu respuesta:</strong> {submittedPlacements.join(' · ')}</p>
                          </>
                        )}
                        {question.explanation && <p>{question.explanation}</p>}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <div className="results-actions">
          <button className="primary-button" type="button" onClick={onRestart}>
            <RotateCcw size={15} />
            {mode === 'exam' ? 'Repetir simulacro' : 'Practicar otra vez'}
          </button>
          <button className="secondary-button" type="button" onClick={onReturn}>
            <ArrowLeft size={15} /> Volver al examen
          </button>
        </div>
      </section>
    </main>
  )
}
