import { ArrowLeft, BookOpenCheck, LockKeyhole, RotateCcw } from 'lucide-react'
import type { Exam } from '../domain/exam'
import type { QuizAnswer } from '../domain/quiz'
import type { FailedQuestion } from '../services/storageService'

type ResultsSummaryProps = {
  exam: Exam
  answers: readonly QuizAnswer[]
  history: FailedQuestion[]
  storageError: string | null
  onRestart: () => void
  onReturn: () => void
}

export function ResultsSummary({
  exam,
  answers,
  history,
  storageError,
  onRestart,
  onReturn,
}: ResultsSummaryProps) {
  const correctCount = answers.filter((answer) => answer.correct).length
  const failedAnswers = answers.filter((answer) => !answer.correct)
  const score = answers.length === 0 ? 0 : Math.round((correctCount / answers.length) * 100)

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
        <p className="eyebrow"><span className="eyebrow-line" /> RESULTADOS / PRÁCTICA</p>
        <h1 id="results-title">Sesión completada.</h1>
        <p className="results-exam-title">{exam.title}</p>

        <div className="results-score">
          <strong>{score}%</strong>
          <div>
            <span>{correctCount} de {answers.length} acertadas</span>
            <span>{failedAnswers.length} para repasar</span>
          </div>
        </div>

        {storageError ? (
          <p className="storage-message" role="status">{storageError}</p>
        ) : (
          <p className="storage-message" role="status">
            {failedAnswers.length > 0
              ? `Historial local actualizado · ${history.length} preguntas falladas guardadas`
              : 'No hay preguntas falladas que guardar en esta sesión.'}
          </p>
        )}

        {failedAnswers.length > 0 && (
          <section className="failed-list" aria-labelledby="failed-title">
            <h2 id="failed-title">Preguntas para repasar</h2>
            <ul>
              {failedAnswers.map((answer) => {
                const question = exam.questions.find((item) => item.id === answer.questionId)
                return (
                  <li key={answer.questionId}>
                    <strong>QUESTION {answer.questionNumber}</strong>
                    <p>{question?.prompt}</p>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <div className="results-actions">
          <button className="primary-button" type="button" onClick={onRestart}>
            <RotateCcw size={15} /> Practicar otra vez
          </button>
          <button className="secondary-button" type="button" onClick={onReturn}>
            <ArrowLeft size={15} /> Volver al examen
          </button>
        </div>
      </section>
    </main>
  )
}
