import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  Clock3,
  Copy,
  Eye,
  Flag,
  Languages,
  LockKeyhole,
  Smartphone,
} from 'lucide-react'
import type { Exam } from '../domain/exam'
import { getRemainingSeconds } from '../domain/studyProgress'
import { useQuizSession } from '../hooks/useQuizSession'
import { DragDropInteraction } from './DragDropInteraction'
import {
  translateQuestion,
  type QuestionTranslation,
} from '../services/translationService'
import {
  createQuestionCopyText,
  createQuestionSolutionCopyText,
  isQuestionSolutionVisible,
  type DisplayOption,
} from '../services/questionCopyService'

type QuizSession = ReturnType<typeof useQuizSession>

type QuizPlayerProps = {
  exam: Exam
  session: QuizSession
  onShareSession: () => void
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

function createSeededRandom(seed: string): () => number {
  let state = 0
  for (const character of seed) {
    state = (Math.imul(state, 31) + character.charCodeAt(0)) >>> 0
  }
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
}

export function QuizPlayer({
  exam,
  session,
  onShareSession,
  onExit,
  onComplete,
}: QuizPlayerProps) {
  const question = session.currentQuestion
  const isExamMode = session.mode === 'exam'
  const {
    isActive: sessionIsActive,
    navigateToQuestion,
    questionCount,
    questionIndex,
    shuffleSeed,
  } = session
  const [now, setNow] = useState<number | null>(null)
  const [translations, setTranslations] = useState<Record<string, QuestionTranslation>>({})
  const [loadingTranslations, setLoadingTranslations] = useState<string[]>([])
  const [translationProgress, setTranslationProgress] = useState<Record<string, number>>({})
  const [translationErrors, setTranslationErrors] = useState<Record<string, string>>({})
  const [translationWarnings, setTranslationWarnings] = useState<Record<string, string>>({})
  const [visibleTranslation, setVisibleTranslation] = useState<string | null>(null)
  const [copyFeedback, setCopyFeedback] = useState<{
    message: string
    isError: boolean
  } | null>(null)
  const completionHandled = useRef(false)
  const remainingSeconds = session.deadlineAt && now !== null
    ? getRemainingSeconds(
      { deadlineAt: session.deadlineAt, secondsLeft: session.secondsLeft },
      now,
    )
    : null
  const timeExpired = isExamMode && remainingSeconds === 0
  const displayOptions = useMemo(() => {
    const options = question?.options.map((option, originalIndex) => ({ option, originalIndex })) ?? []
    if (!session.shuffleOptions) return options
    const random = createSeededRandom(`${shuffleSeed}:${question?.id ?? ''}`)
    for (let index = options.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1))
      const currentOption = options[index]
      options[index] = options[swapIndex]
      options[swapIndex] = currentOption
    }
    return options
  }, [question, session.shuffleOptions, shuffleSeed])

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

  useEffect(() => {
    if (!sessionIsActive) return
    const navigate = (event: KeyboardEvent) => {
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)))
      ) {
        return
      }
      if (event.key === 'ArrowLeft' && questionIndex > 0) {
        event.preventDefault()
        navigateToQuestion(questionIndex - 1)
      } else if (event.key === 'ArrowRight' && questionIndex < questionCount - 1) {
        event.preventDefault()
        navigateToQuestion(questionIndex + 1)
      }
    }
    window.addEventListener('keydown', navigate)
    return () => window.removeEventListener('keydown', navigate)
  }, [navigateToQuestion, questionCount, questionIndex, sessionIsActive])

  useEffect(() => {
    setCopyFeedback(null)
  }, [session.currentQuestion?.id])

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

  const visual = question.type === 'hotspot' ||
    (question.type === 'drag-drop' && !question.interaction)
  const images = question.images ?? []
  const questionTranslationKey = JSON.stringify([
    exam.source_file,
    question.id,
    question.prompt,
    question.options.map((option) => option.text),
    question.explanation,
  ])
  const translatedQuestion = translations[questionTranslationKey]
  const isTranslationVisible = visibleTranslation === questionTranslationKey
  const isTranslationLoading = loadingTranslations.includes(questionTranslationKey)
  const displayCopyOptions: DisplayOption[] = displayOptions.map(
    ({ option, originalIndex }, optionIndex) => ({
      id: option.id,
      label: session.shuffleOptions
        ? String.fromCharCode(65 + optionIndex)
        : option.id,
      text: isTranslationVisible && translatedQuestion
        ? translatedQuestion.optionTexts[originalIndex] ?? option.text
        : option.text,
    }),
  )
  const questionCopyText = createQuestionCopyText(
    question,
    isTranslationVisible && translatedQuestion
      ? translatedQuestion.prompt
      : question.prompt,
    displayCopyOptions,
  )
  const canCopySolution = isQuestionSolutionVisible(
    question,
    isExamMode,
    session.solutionRevealed,
  )
  const solutionCopyText = createQuestionSolutionCopyText(
    question,
    displayCopyOptions,
    isTranslationVisible && translatedQuestion
      ? translatedQuestion.explanation
      : question.explanation,
  )
  const continueSession = () => {
    if (session.questionIndex === session.questionCount - 1) onComplete(false)
    else session.advance()
  }

  const toggleTranslation = async () => {
    if (translatedQuestion) {
      setVisibleTranslation(isTranslationVisible ? null : questionTranslationKey)
      return
    }
    if (isTranslationLoading) return

    setLoadingTranslations((current) => [...current, questionTranslationKey])
    setTranslationErrors((current) => {
      const next = { ...current }
      delete next[questionTranslationKey]
      return next
    })
    setTranslationWarnings((current) => {
      const next = { ...current }
      delete next[questionTranslationKey]
      return next
    })
    try {
      const translation = await translateQuestion(
        exam.source_file,
        question,
        (progress) => setTranslationProgress((current) => ({
          ...current,
          [questionTranslationKey]: progress,
        })),
        (warning) => setTranslationWarnings((current) => ({
          ...current,
          [questionTranslationKey]: warning,
        })),
      )
      setTranslations((current) => ({ ...current, [questionTranslationKey]: translation }))
      setVisibleTranslation(questionTranslationKey)
    } catch (error) {
      setTranslationErrors((current) => ({
        ...current,
        [questionTranslationKey]: error instanceof Error
          ? error.message
          : 'No se pudo traducir la pregunta. Vuelve a intentarlo.',
      }))
    } finally {
      setLoadingTranslations((current) =>
        current.filter((key) => key !== questionTranslationKey))
      setTranslationProgress((current) => {
        const next = { ...current }
        delete next[questionTranslationKey]
        return next
      })
    }
  }

  const copyText = async (text: string, successMessage: string) => {
    if (!navigator.clipboard?.writeText) {
      setCopyFeedback({
        message: 'El portapapeles no está disponible en este navegador o contexto.',
        isError: true,
      })
      return
    }

    try {
      await navigator.clipboard.writeText(text)
      setCopyFeedback({ message: successMessage, isError: false })
    } catch {
      setCopyFeedback({
        message: 'No se pudo copiar. Comprueba los permisos del portapapeles del navegador.',
        isError: true,
      })
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="wordmark">
          <span className="wordmark-icon"><BookOpenCheck size={18} strokeWidth={2.2} /></span>
          <span>pdf<span>2</span>quiz</span>
        </div>
        <div className="privacy-chip">
          <LockKeyhole size={13} /> Sesión local
        </div>
      </header>

      <section className="quiz-layout" aria-labelledby="question-title">
        <div className="quiz-heading">
          <p className="eyebrow"><span className="eyebrow-line" /> {exam.title.toUpperCase()}</p>
          <div className="quiz-heading-actions">
            <button
              className="secondary-button share-session-button"
              type="button"
              onClick={onShareSession}
            >
              <Smartphone size={14} /> Pasar al móvil
            </button>
            <button className="text-button" type="button" onClick={onExit}>
              <ArrowLeft size={14} /> {isExamMode ? 'Salir del simulacro' : 'Salir de la práctica'}
            </button>
          </div>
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
        <nav className="question-navigation" aria-label="Navegar por preguntas">
          <button
            className="secondary-button"
            type="button"
            disabled={session.questionIndex === 0}
            onClick={() => session.navigateToQuestion(session.questionIndex - 1)}
          >
            <ArrowLeft size={14} /> Anterior
          </button>
          <span>{session.answers.length} respondidas</span>
          <button
            className="secondary-button"
            type="button"
            disabled={session.questionIndex === session.questionCount - 1}
            onClick={() => session.navigateToQuestion(session.questionIndex + 1)}
          >
            Siguiente <ArrowRight size={14} />
          </button>
        </nav>

        {session.storageError && (
          <p className="storage-message" role="alert">
            {session.storageError}
          </p>
        )}

        <article className="quiz-card">
          <div className="quiz-card-heading">
            <span className="question-number">QUESTION {question.number}</span>
            <div className="question-controls">
              <span className="question-type">
                {question.type === 'drag-drop' ? 'DRAG & DROP' : question.type.toUpperCase()}
              </span>
              <button
                className="secondary-button translation-button"
                type="button"
                aria-pressed={isTranslationVisible}
                disabled={isTranslationLoading}
                onClick={() => void toggleTranslation()}
              >
                <Languages size={14} />
                {isTranslationLoading
                  ? 'Traduciendo…'
                  : isTranslationVisible
                    ? 'Ver original'
                    : 'Traducir al español'}
              </button>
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
          {isTranslationLoading && (
            <p className="translation-status" role="status" aria-live="polite">
              {translationProgress[questionTranslationKey] === undefined
                ? 'Preparando el motor de traducción… La primera descarga puede tardar.'
                : `Descargando el modelo de traducción… ${Math.round(translationProgress[questionTranslationKey])}%`}
            </p>
          )}
          {translationErrors[questionTranslationKey] && (
            <p className="storage-message" role="alert">
              {translationErrors[questionTranslationKey]}
            </p>
          )}
          {translationWarnings[questionTranslationKey] && (
            <p className="translation-status" role="status">
              {translationWarnings[questionTranslationKey]}
            </p>
          )}
          {isTranslationVisible && (
            <p className="translation-note">
              Traducción automática para ayudar al estudio. Consulta el original si hay matices técnicos.
            </p>
          )}
          <div className="question-prompt-row">
            <h1 id="question-title" className="quiz-prompt">
              {isTranslationVisible && translatedQuestion
                ? translatedQuestion.prompt
                : question.prompt}
            </h1>
            <button
              className="secondary-button copy-button"
              type="button"
              onClick={() => void copyText(questionCopyText, 'Pregunta y opciones copiadas.')}
            >
              <Copy size={14} /> Copiar pregunta
            </button>
          </div>

          {images.length > 0 && !question.interaction && (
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

          {question.interaction ? (
            <div className="quiz-options" role="group" aria-label="Actividad de ordenar o relacionar">
              <DragDropInteraction
                interaction={question.interaction}
                placements={session.currentPlacements}
                disabled={Boolean(session.currentAnswer) || timeExpired}
                onPlace={session.setPlacement}
              />
              {session.currentAnswer && !isExamMode && (
                <div className="explanation-panel" aria-live="polite">
                  <p className="card-kicker">
                    {session.currentAnswer.correct ? 'RESPUESTA ACERTADA' : 'RESPUESTA INCORRECTA'}
                  </p>
                  <p>
                    {question.interaction.targets.map((target) => {
                      const correctItem = question.interaction?.items.find(
                        (item) => item.id === question.interaction?.correct_placements[target.id],
                      )
                      return `${target.label}: ${correctItem?.text ?? ''}`
                    }).join('\n')}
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
                  disabled={
                    question.interaction.targets.some(
                      (target) => !session.currentPlacements[target.id],
                    ) || timeExpired
                  }
                  onClick={session.submitInteraction}
                >
                  {isExamMode ? 'Guardar respuesta' : 'Comprobar respuesta'}
                  <Check size={16} />
                </button>
              )}
            </div>
          ) : visual ? (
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
                    <p>
                      {isTranslationVisible && translatedQuestion
                        ? translatedQuestion.explanation
                        : question.explanation}
                    </p>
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
              {displayOptions.map(({ option, originalIndex }, optionIndex) => {
                const selected = session.selectedOptions.includes(option.id)
                const showFeedback = !isExamMode && session.solutionRevealed
                const correct = showFeedback && question.correct_answers.includes(option.id)
                const incorrect = showFeedback && selected && !correct
                const optionLabel = session.shuffleOptions
                  ? String.fromCharCode(65 + optionIndex)
                  : option.id
                return (
                  <button
                    className={`quiz-option${selected ? ' is-selected' : ''}${correct ? ' is-correct' : ''}${incorrect ? ' is-incorrect' : ''}`}
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    disabled={Boolean(session.currentAnswer) || timeExpired}
                    onClick={() => session.selectOption(option.id)}
                  >
                    <span className="option-id">{optionLabel}</span>
                      <span>
                        {isTranslationVisible && translatedQuestion
                          ? translatedQuestion.optionTexts[originalIndex] ?? option.text
                          : option.text}
                      </span>
                  </button>
                )
              })}

              {session.solutionRevealed && !isExamMode && (
                <div className="explanation-panel" aria-live="polite">
                  <p className="card-kicker">
                    {session.currentAnswer?.correct ? 'RESPUESTA ACERTADA' : 'RESPUESTA INCORRECTA'}
                  </p>
                    {question.explanation && (
                      <p>
                        {isTranslationVisible && translatedQuestion
                          ? translatedQuestion.explanation
                          : question.explanation}
                      </p>
                    )}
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

          {canCopySolution && (
            <button
              className="secondary-button copy-button solution-copy-button"
              type="button"
              onClick={() => void copyText(solutionCopyText, 'Respuesta y explicación copiadas.')}
            >
              <Copy size={14} /> Copiar respuesta y explicación
            </button>
          )}
          {copyFeedback && (
            <p
              className={`copy-feedback${copyFeedback.isError ? ' is-error' : ''}`}
              role={copyFeedback.isError ? 'alert' : 'status'}
              aria-live={copyFeedback.isError ? 'assertive' : 'polite'}
            >
              {copyFeedback.message}
            </p>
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
