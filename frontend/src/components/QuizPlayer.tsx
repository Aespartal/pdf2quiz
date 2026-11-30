import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  Clock3,
  Eye,
  Flag,
  LockKeyhole,
} from 'lucide-react'
import type { Exam } from '../domain/exam'
import { getRemainingSeconds } from '../domain/studyProgress'
import { useQuizSession } from '../hooks/useQuizSession'

type QuizSession = ReturnType<typeof useQuizSession>

type QuizPlayerProps = {
  exam: Exam
  session: QuizSession
  onExit: () => void
  onComplete: (timeExpired?: boolean) => void
}

function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = seconds % 60
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
}

function resolveImageSource(image: string): string {
  return image.startsWith('/exam-assets/')
    ? `${import.meta.env.BASE_URL}${image.slice(1)}`
    : image
}

export function QuizPlayer({ exam, session, onExit, onComplete }: QuizPlayerProps) {
  const question = session.currentQuestion
  const isExamMode = session.mode === 'exam'
  const [now, setNow] = useState<number | null>(null)
  const completionHandled = useRef(false)
  const remainingSeconds = session.deadlineAt && now !== null
    ? getRemainingSeconds(
      { deadlineAt: session.deadlineAt, secondsLeft: session.secondsLeft },
      now,
    )
    : null
  const timeExpired = isExamMode && remainingSeconds === 0

  useEffect(() => {
    if (!isExamMode || !session.deadlineAt) return
    completionHandled.current = false
    const updateTime = () => setNow(Date.now())
    updateTime()
    const intervalId = window.setInterval(updateTime, 1000)
    return () => window.clearInterval(intervalId)
  }, [isExamMode, session.deadlineAt])

  useEffect(() => {
    if (!timeExpired || completionHandled.current) return
    completionHandled.current = true
    onComplete(true)
  }, [onComplete, timeExpired])

  if (!question) {
    return (
      <main className="app-shell">
        <p className="muted-copy">No hay una pregunta disponible en esta sesión.</p>
        <button className="secondary-button" type="button" onClick={onExit}>
          <ArrowLeft size={15} /> Volver al examen
        </button>
      </main>
    )
  }

  const visual = question.type === 'hotspot' || question.type === 'drag-drop'
  const images = question.images ?? []
  const continueSession = () => {
    if (session.questionIndex === session.questionCount - 1) onComplete(false)
    else session.advance()
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="wordmark">
          <span className="wordmark-icon"><BookOpenCheck size={18} strokeWidth={2.2} /></span>
          <span>pdf<span>2</span>quiz</span>
        </div>
        <div className="privacy-chip"><LockKeyhole size={13} /> Sesión local</div>
      </header>

      <section className="quiz-layout" aria-labelledby="question-title">
        <div className="quiz-heading">
          <p className="eyebrow"><span className="eyebrow-line" /> {exam.title.toUpperCase()}</p>
          <button className="text-button" type="button" onClick={onExit}>
            <ArrowLeft size={14} /> {isExamMode ? 'Salir del simulacro' : 'Salir de la práctica'}
          </button>
        </div>

        <div className="session-indicators">
          <span className={`session-mode-badge${isExamMode ? ' is-exam' : ''}`}>
            {isExamMode ? 'MODO EXAMEN' : 'MODO PRÁCTICA'}
          </span>
          {isExamMode && (
            <span
              className={`session-timer${remainingSeconds !== null && remainingSeconds < 300 ? ' is-urgent' : ''}`}
              role="timer"
              aria-label={session.deadlineAt && remainingSeconds === null
                ? 'Calculando tiempo restante'
                : remainingSeconds === null
                ? 'Simulacro sin límite de tiempo'
                : `Tiempo restante: ${formatTime(remainingSeconds)}`}
            >
              <Clock3 size={15} />
              {session.deadlineAt && remainingSeconds === null
                ? '…'
                : remainingSeconds === null
                  ? 'Sin límite'
                  : formatTime(remainingSeconds)}
            </span>
          )}
        </div>

        <div className="quiz-progress">
          <span>Pregunta {session.questionIndex + 1} de {session.questionCount}</span>
          <progress
            value={session.questionIndex + 1}
            max={session.questionCount}
            aria-label={`Pregunta ${session.questionIndex + 1} de ${session.questionCount}`}
          />
        </div>

        {session.storageError && (
          <p className="storage-message" role="alert">{session.storageError}</p>
        )}

        <article className="quiz-card">
          <div className="quiz-card-heading">
            <span className="question-number">QUESTION {question.number}</span>
            <div className="question-controls">
              <span className="question-type">
                {question.type === 'drag-drop' ? 'DRAG & DROP' : question.type.toUpperCase()}
              </span>
              <button
                className={`flag-question-button${session.isFlagged ? ' is-flagged' : ''}`}
                type="button"
                aria-pressed={session.isFlagged}
                onClick={session.toggleFlagged}
              >
                <Flag size={14} /> {session.isFlagged ? 'Marcada' : 'Marcar'}
              </button>
            </div>
          </div>
          <h1 id="question-title" className="quiz-prompt">{question.prompt}</h1>

          {images.length > 0 && (
            <div className="question-images" aria-label="Material visual de la pregunta">
              {images.map((image, index) => (
                <img
                  key={`${question.number}-${index}`}
                  src={resolveImageSource(image)}
                  alt={`Material visual ${index + 1} de la pregunta ${question.number}`}
                />
              ))}
            </div>
          )}

          {visual ? (
            <div className="visual-answer">
              {isExamMode && !session.solutionRevealed && (
                <p className="muted-copy">
                  Esta actividad requiere autoevaluación; su solución se mostrará antes de continuar.
                </p>
              )}
              {!session.solutionRevealed ? (
                <>
                  {!isExamMode && (
                    <p className="muted-copy">
                      Revisa el material visual y revela la solución cuando quieras comprobarla.
                    </p>
                  )}
                  <button
                    className="primary-button"
                    type="button"
                    disabled={timeExpired}
                    onClick={session.revealSolution}
                  >
                    <Eye size={16} /> Revelar solución y explicación
                  </button>
                </>
              ) : (
                <>
                  <div className="explanation-panel" aria-live="polite">
                    <p className="card-kicker">SOLUCIÓN Y EXPLICACIÓN</p>
                    <p>{question.explanation}</p>
                  </div>
                  {!session.currentAnswer && (
                    <div className="self-assessment" aria-label="Autoevaluación">
                      <p>¿Tu respuesta coincidía con la solución?</p>
                      <button
                        className="primary-button"
                        type="button"
                        disabled={timeExpired}
                        onClick={() => session.recordAnswer(true)}
                      >
                        <Check size={16} /> Marcar como acertada
                      </button>
                      <button
                        className="secondary-button"
                        type="button"
                        disabled={timeExpired}
                        onClick={() => session.recordAnswer(false)}
                      >
                        Marcar como fallada
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="quiz-options" role="group" aria-label="Opciones de respuesta">
              {question.type === 'multiple' && (
                <p className="muted-copy">Selecciona todas las opciones que correspondan.</p>
              )}
              {question.options.map((option) => {
                const selected = session.selectedOptions.includes(option.id)
                const showFeedback = !isExamMode && session.solutionRevealed
                const correct = showFeedback && question.correct_answers.includes(option.id)
                const incorrect = showFeedback && selected && !correct
                return (
                  <button
                    className={`quiz-option${selected ? ' is-selected' : ''}${correct ? ' is-correct' : ''}${incorrect ? ' is-incorrect' : ''}`}
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    disabled={Boolean(session.currentAnswer) || timeExpired}
                    onClick={() => session.selectOption(option.id)}
                  >
                    <span className="option-id">{option.id}</span>
                    <span>{option.text}</span>
                  </button>
                )
              })}

              {session.solutionRevealed && !isExamMode && (
                <div className="explanation-panel" aria-live="polite">
                  <p className="card-kicker">
                    {session.currentAnswer?.correct ? 'RESPUESTA ACERTADA' : 'RESPUESTA INCORRECTA'}
                  </p>
                  {question.explanation && <p>{question.explanation}</p>}
                </div>
              )}

              {session.currentAnswer && isExamMode && (
                <p className="exam-answer-saved" role="status">
                  Respuesta guardada. La corrección aparecerá al terminar el simulacro.
                </p>
              )}

              {!session.currentAnswer && (
                <button
                  className="primary-button"
                  type="button"
                  disabled={session.selectedOptions.length === 0 || timeExpired}
                  onClick={session.submitAnswer}
                >
                  {isExamMode ? 'Guardar respuesta' : 'Comprobar respuesta'}
                  <Check size={16} />
                </button>
              )}
            </div>
          )}

          {timeExpired && (
            <p className="timer-expired-message" role="status">
              Se agotó el tiempo. Entregando el simulacro…
            </p>
          )}

          {session.currentAnswer && (
            <button
              className="primary-button continue-button"
              type="button"
              disabled={timeExpired}
              onClick={continueSession}
            >
              {session.questionIndex === session.questionCount - 1
                ? isExamMode ? 'Entregar simulacro' : 'Ver resultados'
                : 'Siguiente pregunta'}
              <ArrowRight size={16} />
            </button>
          )}
        </article>
      </section>
    </main>
  )
}
