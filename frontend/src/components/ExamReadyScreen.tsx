import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  Clock3,
  GraduationCap,
  LockKeyhole,
  RotateCcw,
  RotateCw,
  Search,
  Shuffle,
} from 'lucide-react'
import type { Exam } from '../domain/exam'
import {
  selectDailyQuestionIds,
  type BatchSize,
  type ExamProgress,
  type StudyMode,
  type StudySource,
} from '../domain/studyProgress'

type ExamReadyScreenProps = {
  exam: Exam
  progress: ExamProgress
  storageError: string | null
  cacheError: string | null
  onBack: () => void
  onStartSession: (
    source: StudySource,
    size: BatchSize,
    mode: StudyMode,
    timeLimitMinutes: number | null,
    searchQuery: string,
    shuffleOptions: boolean,
  ) => void
  onResumeSession: () => void
  onDiscardSession: () => void
  onResetProgress: () => void
}

const studySources: { value: StudySource; label: string; description: string }[] = [
  { value: 'pending', label: 'Pendientes', description: 'Preguntas que aún no has visto' },
  { value: 'review', label: 'Repaso', description: 'Preguntas falladas o marcadas' },
  { value: 'all', label: 'Todas', description: 'Simulacro global del examen' },
  { value: 'search', label: 'Buscar', description: 'Preguntas que contienen tu búsqueda' },
]

const batchSizes: { value: BatchSize; label: string }[] = [
  { value: 10, label: '10' },
  { value: 20, label: '20' },
  { value: 30, label: '30' },
  { value: 60, label: '60' },
  { value: 'all', label: 'Todas' },
]

export function ExamReadyScreen({
  exam,
  progress,
  storageError,
  cacheError,
  onBack,
  onStartSession,
  onResumeSession,
  onDiscardSession,
  onResetProgress,
}: ExamReadyScreenProps) {
  const [studySource, setStudySource] = useState<StudySource>('pending')
  const [batchSize, setBatchSize] = useState<BatchSize>(20)
  const [customSizeSelected, setCustomSizeSelected] = useState(false)
  const [customQuestionCount, setCustomQuestionCount] = useState('15')
  const [studyMode, setStudyMode] = useState<StudyMode>('practice')
  const [timeLimitEnabled, setTimeLimitEnabled] = useState(true)
  const [timeLimitMinutes, setTimeLimitMinutes] = useState('120')
  const [searchQuery, setSearchQuery] = useState('')
  const [shuffleOptions, setShuffleOptions] = useState(true)
  const pendingCount = selectDailyQuestionIds(exam, progress, 'pending', 'all').length
  const searchMatchCount = selectDailyQuestionIds(exam, progress, 'search', 'all', searchQuery).length
  const availableCount = selectDailyQuestionIds(
    exam,
    progress,
    studySource,
    'all',
    searchQuery,
  ).length
  const masteredCount = progress.masteredIds.length
  const boxOneCount = Object.values(progress.boxLevels).filter((level) => level === 1).length
  const boxTwoCount = Object.values(progress.boxLevels).filter((level) => level === 2).length
  const activeSession = progress.activeSession
  const canReset = masteredCount === exam.questions.length && exam.questions.length > 0
  const customCount = Number(customQuestionCount)
  const selectedBatchSize = customSizeSelected ? customCount : batchSize
  const parsedTimeLimit = Number(timeLimitMinutes)
  const validCustomCount =
    Number.isInteger(customCount) && customCount > 0 && customCount <= availableCount
  const validTimeLimit =
    Number.isInteger(parsedTimeLimit) && parsedTimeLimit > 0 && parsedTimeLimit <= 600
  const selectedQuestionCount = customSizeSelected && !validCustomCount
    ? 0
    : Math.min(
      availableCount,
      selectedBatchSize === 'all' ? availableCount : selectedBatchSize,
    )
  const canStart = !activeSession &&
    availableCount > 0 &&
    (!customSizeSelected || validCustomCount) &&
    (studyMode !== 'exam' || !timeLimitEnabled || validTimeLimit)

  const handleResetProgress = () => {
    if (window.confirm('¿Reiniciar el progreso de este examen? Se borrarán las preguntas dominadas, falladas y marcadas.')) {
      onResetProgress()
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="wordmark">
          <span className="wordmark-icon"><BookOpenCheck size={18} strokeWidth={2.2} /></span>
          <span>pdf<span>2</span>quiz</span>
        </div>
        <div className="privacy-chip"><LockKeyhole size={13} /> Procesamiento privado en tu navegador</div>
      </header>
      <section className="ready-layout">
        <p className="eyebrow"><span className="eyebrow-line" /> PLAN DE ESTUDIO</p>
        <h1>{exam.title}</h1>
        <div className="result-summary">
          <strong className="result-count">{exam.total_questions}</strong>
          <div className="result-details">
            <span>preguntas válidas</span>
            <span className="progress-file">{exam.source_file}</span>
          </div>
        </div>

        <section className="study-progress-panel" aria-label="Progreso acumulado del examen">
          <div className="study-progress-heading">
            <p className="card-kicker">TU PROGRESO</p>
            <span>{masteredCount} / {exam.questions.length} dominadas</span>
          </div>
          <progress
            className="study-progress-bar"
            value={masteredCount}
            max={Math.max(exam.questions.length, 1)}
            aria-label={`${masteredCount} de ${exam.questions.length} preguntas dominadas`}
          />
          <div className="study-progress-stats">
            <span><strong>{pendingCount}</strong> pendientes</span>
            <span><strong>{boxOneCount}</strong> caja 1</span>
            <span><strong>{boxTwoCount}</strong> caja 2</span>
            <span><strong>{progress.failedIds.length}</strong> falladas</span>
            <span><strong>{progress.flaggedIds.length}</strong> marcadas</span>
          </div>
        </section>

        {activeSession && (
          <section className="resume-card" aria-labelledby="resume-session-title">
            <div className="resume-copy">
              <p className="card-kicker">SESIÓN EN CURSO</p>
              <h2 id="resume-session-title">Continúa donde lo dejaste</h2>
              <p>
                Pregunta {activeSession.currentIndex + 1} de {activeSession.questionIds.length}
                {' · '}{activeSession.answers.length} respondidas
                {' · '}{activeSession.mode === 'exam' ? 'Modo examen' : 'Modo práctica'}
              </p>
            </div>
            <div className="resume-actions">
              <button className="primary-button" type="button" onClick={onResumeSession}>
                <RotateCw size={15} /> Reanudar sesión
              </button>
              <button className="text-button" type="button" onClick={onDiscardSession}>
                Descartar
              </button>
            </div>
          </section>
        )}

        <section className="daily-plan" aria-labelledby="daily-plan-title">
          <div className="daily-plan-heading">
            <p className="card-kicker">SIGUIENTE TANDA</p>
            <h2 id="daily-plan-title">¿Qué quieres estudiar hoy?</h2>
          </div>
          <label className="question-search">
            <span><Search size={15} /> Buscar preguntas</span>
            <input
              type="search"
              value={searchQuery}
              placeholder="Ej. audit log, Enterprise, IP indemnity"
              aria-label="Buscar en enunciados, opciones y explicaciones"
              disabled={Boolean(activeSession)}
              onChange={(event) => setSearchQuery(event.currentTarget.value)}
            />
            <small>
              {searchQuery.trim()
                ? `${searchMatchCount} coincidencias en el banco`
                : 'Busca conceptos en el enunciado, las opciones y la explicación.'}
            </small>
          </label>
          <fieldset className="study-source-options" disabled={Boolean(activeSession)}>
            <legend className="visually-hidden">Origen de las preguntas</legend>
            {studySources.map((source) => (
              <button
                className={`study-source-option${studySource === source.value ? ' is-selected' : ''}`}
                key={source.value}
                type="button"
                aria-pressed={studySource === source.value}
                disabled={source.value === 'search' && searchMatchCount === 0}
                onClick={() => setStudySource(source.value)}
              >
                <strong>{source.label}</strong>
                <small>{source.description}</small>
              </button>
            ))}
          </fieldset>
          {studySource === 'search' && searchMatchCount === 0 && (
            <p className="form-validation-message" role="status">
              Escribe un término para buscar preguntas del examen.
            </p>
          )}

          <div className="batch-size-picker" aria-label="Tamaño de la tanda">
            <span>Tamaño</span>
            <div className="batch-size-options">
              {batchSizes.map((size) => (
                <button
                  className={`batch-size-option${!customSizeSelected && batchSize === size.value ? ' is-selected' : ''}`}
                  key={size.label}
                  type="button"
                  aria-pressed={!customSizeSelected && batchSize === size.value}
                  disabled={Boolean(activeSession)}
                  onClick={() => {
                    setCustomSizeSelected(false)
                    setBatchSize(size.value)
                  }}
                >
                  {size.label}
                </button>
              ))}
            </div>
            <label className={`custom-size-control${customSizeSelected ? ' is-selected' : ''}`}>
              <span>Otra cantidad</span>
              <input
                type="number"
                min={1}
                max={Math.max(availableCount, 1)}
                step={1}
                value={customQuestionCount}
                aria-label="Cantidad personalizada de preguntas"
                disabled={Boolean(activeSession) || availableCount === 0}
                aria-invalid={customSizeSelected && !validCustomCount}
                onFocus={() => setCustomSizeSelected(true)}
                onChange={(event) => {
                  setCustomSizeSelected(true)
                  setCustomQuestionCount(event.currentTarget.value)
                }}
              />
            </label>
          </div>
          {customSizeSelected && !validCustomCount && (
            <p className="form-validation-message" role="alert">
              Elige entre 1 y {availableCount} preguntas.
            </p>
          )}

          <fieldset className="session-mode-options" disabled={Boolean(activeSession)}>
            <legend>Modo de estudio</legend>
            <button
              className={`session-mode-option${studyMode === 'practice' ? ' is-selected' : ''}`}
              type="button"
              aria-pressed={studyMode === 'practice'}
              onClick={() => setStudyMode('practice')}
            >
              <BookOpenCheck size={17} />
              <span>
                <strong>Práctica</strong>
                <small>Comprueba cada respuesta y aprende sobre la marcha.</small>
              </span>
            </button>
            <button
              className={`session-mode-option${studyMode === 'exam' ? ' is-selected' : ''}`}
              type="button"
              aria-pressed={studyMode === 'exam'}
              onClick={() => setStudyMode('exam')}
            >
              <GraduationCap size={18} />
              <span>
                <strong>Modo examen</strong>
                <small>Corrección al final; actividades visuales requieren autoevaluación.</small>
              </span>
            </button>
          </fieldset>

          <label className="shuffle-options-toggle">
            <input
              type="checkbox"
              checked={shuffleOptions}
              disabled={Boolean(activeSession)}
              onChange={(event) => setShuffleOptions(event.currentTarget.checked)}
            />
            <Shuffle size={15} />
            <span>
              <strong>Mezclar opciones</strong>
              <small>Baraja las alternativas en cada tanda.</small>
            </span>
          </label>

          {studyMode === 'exam' && (
            <div className="exam-timer-settings">
              <label className="timer-toggle">
                <input
                  type="checkbox"
                  checked={timeLimitEnabled}
                  disabled={Boolean(activeSession)}
                  onChange={(event) => setTimeLimitEnabled(event.currentTarget.checked)}
                />
                <Clock3 size={15} />
                <span>Usar límite de tiempo</span>
              </label>
              {timeLimitEnabled && (
                <label className="time-limit-input">
                  <span>Duración del simulacro</span>
                  <span className="time-limit-field">
                    <input
                      type="number"
                      min={1}
                      max={600}
                      step={1}
                      value={timeLimitMinutes}
                      aria-label="Duración en minutos"
                      aria-invalid={!validTimeLimit}
                      disabled={Boolean(activeSession)}
                      onChange={(event) => setTimeLimitMinutes(event.currentTarget.value)}
                    />
                    <span>minutos</span>
                  </span>
                </label>
              )}
              {timeLimitEnabled && !validTimeLimit && (
                <p className="form-validation-message" role="alert">
                  Elige entre 1 y 600 minutos.
                </p>
              )}
            </div>
          )}

          <div className="daily-plan-actions">
            <p className="muted-copy">
              {activeSession
                ? 'Reanuda o descarta la sesión actual antes de iniciar otra tanda.'
                : customSizeSelected && !validCustomCount
                  ? `Elige entre 1 y ${availableCount} preguntas.`
                  : `${selectedQuestionCount} preguntas disponibles`}
            </p>
            <button
              className="primary-button"
              type="button"
              disabled={!canStart}
              onClick={() => onStartSession(
                studySource,
                selectedBatchSize,
                studyMode,
                studyMode === 'exam' && timeLimitEnabled ? parsedTimeLimit : null,
                searchQuery,
                shuffleOptions,
              )}
            >
              {studyMode === 'exam' ? 'Empezar simulacro' : 'Empezar tanda'}
              <ArrowRight size={16} />
            </button>
          </div>
        </section>

        {canReset && (
          <div className="progress-reset">
            <p><Check size={15} /> Has dominado todas las preguntas. Puedes empezar una segunda vuelta.</p>
            <button className="text-button" type="button" onClick={handleResetProgress}>
              <RotateCcw size={14} /> Reiniciar progreso del examen
            </button>
          </div>
        )}

        {(storageError || cacheError) && (
          <p className="storage-message" role="alert">
            {storageError ?? cacheError}
          </p>
        )}
        <button className="text-button setup-back-button" type="button" onClick={onBack}>
          <ArrowLeft size={15} /> Volver a importar
        </button>
      </section>
    </main>
  )
}
