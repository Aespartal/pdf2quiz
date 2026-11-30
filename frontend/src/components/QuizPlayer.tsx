import { ArrowLeft, ArrowRight, BookOpenCheck, Check, Eye, LockKeyhole } from 'lucide-react'
import type { Exam } from '../domain/exam'
import { useQuizSession } from '../hooks/useQuizSession'

type QuizSession = ReturnType<typeof useQuizSession>

type QuizPlayerProps = {
  exam: Exam
  session: QuizSession
  onExit: () => void
  onComplete: () => void
}

function resolveImageSource(image: string): string {
  return image.startsWith('/exam-assets/')
    ? `${import.meta.env.BASE_URL}${image.slice(1)}`
    : image
}

export function QuizPlayer({ exam, session, onExit, onComplete }: QuizPlayerProps) {
  const question = session.currentQuestion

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
    if (session.questionIndex === exam.questions.length - 1) onComplete()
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
            <ArrowLeft size={14} /> Salir de la práctica
          </button>
        </div>

        <div className="quiz-progress">
          <span>Pregunta {session.questionIndex + 1} de {exam.questions.length}</span>
          <progress
            value={session.questionIndex + 1}
            max={exam.questions.length}
            aria-label={`Pregunta ${session.questionIndex + 1} de ${exam.questions.length}`}
          />
        </div>

        <article className="quiz-card">
          <div className="quiz-card-heading">
            <span className="question-number">QUESTION {question.number}</span>
            <span className="question-type">
              {question.type === 'drag-drop' ? 'DRAG & DROP' : question.type.toUpperCase()}
            </span>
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
              {!session.solutionRevealed ? (
                <>
                  <p className="muted-copy">
                    Revisa el material visual y revela la solución cuando quieras comprobarla.
                  </p>
                  <button className="primary-button" type="button" onClick={session.revealSolution}>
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
                      <button className="primary-button" type="button" onClick={() => session.recordAnswer(true)}>
                        <Check size={16} /> Marcar como acertada
                      </button>
                      <button className="secondary-button" type="button" onClick={() => session.recordAnswer(false)}>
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
                const correct = session.solutionRevealed && question.correct_answers.includes(option.id)
                const incorrect = session.solutionRevealed && selected && !correct
                return (
                  <button
                    className={`quiz-option${selected ? ' is-selected' : ''}${correct ? ' is-correct' : ''}${incorrect ? ' is-incorrect' : ''}`}
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    disabled={Boolean(session.currentAnswer)}
                    onClick={() => session.selectOption(option.id)}
                  >
                    <span className="option-id">{option.id}</span>
                    <span>{option.text}</span>
                  </button>
                )
              })}

              {session.solutionRevealed && (
                <div className="explanation-panel" aria-live="polite">
                  <p className="card-kicker">
                    {session.currentAnswer?.correct ? 'RESPUESTA ACERTADA' : 'RESPUESTA INCORRECTA'}
                  </p>
                  {question.explanation && <p>{question.explanation}</p>}
                </div>
              )}

              {!session.currentAnswer && (
                <button
                  className="primary-button"
                  type="button"
                  disabled={session.selectedOptions.length === 0}
                  onClick={session.submitAnswer}
                >
                  Comprobar respuesta <Check size={16} />
                </button>
              )}
            </div>
          )}

          {session.currentAnswer && (
            <button className="primary-button continue-button" type="button" onClick={continueSession}>
              {session.questionIndex === exam.questions.length - 1 ? 'Ver resultados' : 'Siguiente pregunta'}
              <ArrowRight size={16} />
            </button>
          )}
        </article>
      </section>
    </main>
  )
}
