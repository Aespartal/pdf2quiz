import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  Clock3,
  CircleHelp,
  GraduationCap,
  LockKeyhole,
  Pencil,
  RotateCcw,
  RotateCw,
  Search,
  Shuffle,
  X,
} from 'lucide-react'
import type { Exam } from '../domain/exam'
import {
  selectDailyQuestionIds,
  type BatchSize,
  type ExamProgress,
  type StudyMode,
  type StudySource,
} from '../domain/studyProgress'
import { readExamTitle, saveExamTitle } from '../services/storageService'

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

const studySources: {
  value: Exclude<StudySource, 'search'>
  label: string
  description: string
}[] = [
  { value: 'pending', label: 'Pendientes', description: 'Preguntas que aún no has visto' },
  { value: 'review', label: 'Repaso', description: 'Preguntas falladas o marcadas' },
  { value: 'all', label: 'Todas', description: 'Grupo completo; tamaño a elegir abajo' },
]

type TimeLimitChoice = 'none' | '30' | '60' | '90' | 'custom'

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
  const [customQuestionCount, setCustomQuestionCount] = useState('')
  const [studyMode, setStudyMode] = useState<StudyMode>('practice')
  const [timeLimitChoice, setTimeLimitChoice] = useState<TimeLimitChoice>('60')
  const [customTimeLimit, setCustomTimeLimit] = useState('120')
  const [searchQuery, setSearchQuery] = useState('')
  const [shuffleOptions, setShuffleOptions] = useState(true)
  const [displayTitle, setDisplayTitle] = useState(() => readExamTitle(exam) ?? exam.title)
  const [titleDraft, setTitleDraft] = useState(displayTitle)
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleError, setTitleError] = useState<string | null>(null)

  const searchText = searchQuery.trim()
  const groupCounts = useMemo(() => ({
    pending: selectDailyQuestionIds(exam, progress, 'pending', 'all', searchQuery).length,
    review: selectDailyQuestionIds(exam, progress, 'review', 'all', searchQuery).length,
    all: selectDailyQuestionIds(exam, progress, 'all', 'all', searchQuery).length,
  }), [exam, progress, searchQuery])
  const pendingCount = selectDailyQuestionIds(exam, progress, 'pending', 'all').length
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
  const customSizeSelected = customQuestionCount !== ''
  const selectedBatchSize: BatchSize = customSizeSelected ? customCount : batchSize
  const parsedCustomTimeLimit = Number(customTimeLimit)
  const selectedTimeLimit = timeLimitChoice === 'none'
    ? null
    : timeLimitChoice === 'custom'
      ? parsedCustomTimeLimit
      : Number(timeLimitChoice)
  const validCustomCount =
    Number.isInteger(customCount) && customCount > 0 && customCount <= availableCount
  const validTimeLimit = timeLimitChoice !== 'custom' ||
    (Number.isInteger(parsedCustomTimeLimit) &&
      parsedCustomTimeLimit > 0 &&
      parsedCustomTimeLimit <= 600)
  const selectedQuestionCount = customSizeSelected && !validCustomCount
    ? 0
    : Math.min(
      availableCount,
      selectedBatchSize === 'all' ? availableCount : selectedBatchSize,
    )
  const canStart = !activeSession &&
    availableCount > 0 &&
    (!customSizeSelected || validCustomCount) &&
    (studyMode !== 'exam' || selectedTimeLimit === null || validTimeLimit)

  const handleResetProgress = () => {
    if (window.confirm('¿Reiniciar el progreso de este examen? Se borrarán las preguntas dominadas, falladas y marcadas.')) {
      onResetProgress()
    }
  }

  const saveTitle = () => {
    const normalized = titleDraft.trim()
    if (!normalized) {
      setTitleError('El título no puede estar vacío.')
      return
    }
    saveExamTitle(exam, normalized)
    setDisplayTitle(normalized)
    setEditingTitle(false)
    setTitleError(null)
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
        <div className="ready-heading-row">
          <p className="eyebrow"><span className="eyebrow-line" /> PLAN DE ESTUDIO</p>
          <button className="setup-back-button" type="button" onClick={onBack}>
            <ArrowLeft size={14} aria-hidden="true" /> <span>Volver a importar</span>
          </button>
        </div>
        {editingTitle ? (
          <div className="exam-title-editor">
            <label>
              <span className="visually-hidden">Nombre del examen</span>
              <input
                type="text"
                value={titleDraft}
                maxLength={120}
                aria-invalid={Boolean(titleError)}
                aria-describedby={titleError ? 'exam-title-error' : undefined}
                autoFocus
                onChange={(event) => {
                  setTitleDraft(event.currentTarget.value)
                  setTitleError(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') saveTitle()
                  if (event.key === 'Escape') {
                    setTitleDraft(displayTitle)
                    setEditingTitle(false)
                    setTitleError(null)
                  }
                }}
              />
            </label>
            <button className="secondary-button" type="button" onClick={saveTitle}>
              <Check size={14} /> Guardar
            </button>
            {titleError && <p id="exam-title-error" className="form-validation-message" role="alert">{titleError}</p>}
          </div>
        ) : (
          <button
            className="exam-title-button"
            type="button"
            aria-label={`Renombrar examen: ${displayTitle}`}
            onClick={() => {
              setTitleDraft(displayTitle)
              setEditingTitle(true)
            }}
          >
            <h1>{displayTitle}</h1>
            <Pencil size={16} className="exam-title-pencil" aria-hidden="true" />
          </button>
        )}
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
          <details className="study-progress-help">
            <summary><CircleHelp size={14} /> ¿Qué significan estas cifras?</summary>
            <div>
              <p><strong>Pendientes:</strong> preguntas que todavía no has visto.</p>
              <p><strong>Caja 1:</strong> preguntas falladas que conviene repasar primero.</p>
              <p><strong>Caja 2:</strong> preguntas acertadas una vez y que necesitan otro repaso.</p>
              <p><strong>Dominadas:</strong> preguntas acertadas dos veces seguidas. Forman parte de la caja 3.</p>
              <p><strong>Falladas:</strong> preguntas cuyo último intento fue incorrecto.</p>
              <p><strong>Marcadas:</strong> preguntas que señalaste manualmente con la bandera.</p>
            </div>
          </details>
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
            <div className="question-search-control">
              <input
                type="search"
                value={searchQuery}
                placeholder="Ej. audit log, Enterprise, IP indemnity"
                aria-label="Buscar en enunciados, opciones y explicaciones"
                disabled={Boolean(activeSession)}
                onChange={(event) => {
                  const nextQuery = event.currentTarget.value
                  if (searchQuery.trim() === '' && nextQuery.trim() !== '') {
                    setStudySource('all')
                  }
                  setSearchQuery(nextQuery)
                }}
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  className="search-clear-button"
                  aria-label="Limpiar búsqueda"
                  disabled={Boolean(activeSession)}
                  onClick={() => setSearchQuery('')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
            <small>
              {searchQuery.trim()
                ? `${availableCount} coincidencias en el grupo seleccionado`
                : 'Busca conceptos en el enunciado, las opciones y la explicación.'}
            </small>
          </label>
          <fieldset className="study-source-options" disabled={Boolean(activeSession)}>
            <legend>Grupo de preguntas</legend>
            {studySources.map((source) => (
              <button
                className={`study-source-option${studySource === source.value ? ' is-selected' : ''}`}
                key={source.value}
                type="button"
                aria-pressed={studySource === source.value}
                aria-disabled={
                  Boolean(activeSession) ||
                  groupCounts[source.value] === 0
                }
                disabled={Boolean(activeSession) || groupCounts[source.value] === 0}
                onClick={() => setStudySource(source.value)}
              >
                <strong>
                  {source.label}
                  <span className="study-source-count">{groupCounts[source.value]}</span>
                </strong>
                <small>{source.description}</small>
              </button>
            ))}
          </fieldset>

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
                    setCustomQuestionCount('')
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
                placeholder="Ej. 15"
                aria-label="Cantidad personalizada de preguntas"
                disabled={Boolean(activeSession) || availableCount === 0}
                aria-invalid={customSizeSelected && !validCustomCount}
                onChange={(event) => {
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
              <Clock3 size={15} />
              <span className="timer-setting-label">Límite de tiempo</span>
              <div className="time-limit-options" role="group" aria-label="Límite de tiempo">
                {([
                  ['none', 'Sin límite'],
                  ['30', '30 min'],
                  ['60', '60 min'],
                  ['90', '90 min'],
                  ['custom', 'Personalizado'],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={timeLimitChoice === value ? 'is-selected' : ''}
                    aria-pressed={timeLimitChoice === value}
                    disabled={Boolean(activeSession)}
                    onClick={() => setTimeLimitChoice(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {timeLimitChoice === 'custom' && (
                <label className="time-limit-input">
                  <span>Minutos</span>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    step={1}
                    value={customTimeLimit}
                    aria-label="Duración personalizada en minutos"
                    aria-invalid={!validTimeLimit}
                    disabled={Boolean(activeSession)}
                    onChange={(event) => setCustomTimeLimit(event.currentTarget.value)}
                  />
                </label>
              )}
              {!validTimeLimit && (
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
                : availableCount === 0
                  ? searchText
                    ? 'No hay preguntas que coincidan con tu búsqueda'
                    : 'No hay preguntas que coincidan con el filtro'
                  : customSizeSelected && !validCustomCount
                    ? `Elige entre 1 y ${availableCount} preguntas.`
                    : batchSize === 'all' && !customSizeSelected
                      ? `Tanda de todas las preguntas disponibles: ${availableCount}`
                      : `Tanda de ${selectedQuestionCount} preguntas (de ${availableCount} disponibles)`}
            </p>
            <button
              className="primary-button"
              type="button"
              disabled={!canStart}
              onClick={() => onStartSession(
                studySource,
                selectedBatchSize,
                studyMode,
                studyMode === 'exam' ? selectedTimeLimit : null,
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
      </section>
    </main>
  )
}
