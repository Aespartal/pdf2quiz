import { useState } from 'react'
import type { Exam } from './domain/exam'
import { DropzoneScreen } from './components/DropzoneScreen'
import { ExamReadyScreen } from './components/ExamReadyScreen'
import { QuizPlayer } from './components/QuizPlayer'
import { ResultsSummary } from './components/ResultsSummary'
import type { BatchSize, StudyMode, StudySource } from './domain/studyProgress'
import { useExamLoader } from './hooks/useExamLoader'
import { useQuizSession } from './hooks/useQuizSession'
import { saveFailedQuestions, type FailedQuestion } from './services/storageService'
import './App.css'

function App() {
  const {
    state,
    loadFiles,
    selectCandidate,
    reset,
    restoredExam,
    isRestoringLastExam,
    cacheError,
  } = useExamLoader()
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null)
  const [screen, setScreen] = useState<'import' | 'ready' | 'quiz' | 'results'>('import')
  const [dismissedCachedExam, setDismissedCachedExam] = useState(false)
  const [history, setHistory] = useState<FailedQuestion[]>([])
  const [storageError, setStorageError] = useState<string | null>(null)
  const [didTimeExpire, setDidTimeExpire] = useState(false)
  const activeExam = selectedExam ?? (dismissedCachedExam ? null : restoredExam)
  const activeScreen =
    !selectedExam && restoredExam && !dismissedCachedExam ? 'ready' : screen
  const session = useQuizSession(activeExam)

  if (isRestoringLastExam) {
    return (
      <main className="app-shell restore-state" aria-live="polite">
        <p className="card-kicker">REANUDANDO</p>
        <h1>Recuperando tu examen guardado…</h1>
      </main>
    )
  }

  if (activeExam && activeScreen === 'ready') {
    if (!session.progressReady || !session.progress) {
      return (
        <main className="app-shell restore-state" aria-live="polite">
          <p className="card-kicker">PROGRESO</p>
          <h1>Preparando tu plan de estudio…</h1>
        </main>
      )
    }
    return (
      <ExamReadyScreen
        exam={activeExam}
        progress={session.progress}
        storageError={session.storageError}
        cacheError={cacheError}
        onBack={() => {
          setSelectedExam(null)
          setDismissedCachedExam(true)
          setScreen('import')
        }}
        onStartSession={(
          source: StudySource,
          size: BatchSize,
          mode: StudyMode,
          timeLimitMinutes: number | null,
        ) => {
          if (session.startDailySession(source, size, mode, timeLimitMinutes) > 0) {
            setDidTimeExpire(false)
            setSelectedExam(activeExam)
            setScreen('quiz')
          }
        }}
        onResumeSession={() => {
          if (session.resumeSession()) {
            setDidTimeExpire(false)
            setSelectedExam(activeExam)
            setScreen('quiz')
          }
        }}
        onDiscardSession={session.discardSession}
        onResetProgress={session.resetProgress}
      />
    )
  }
  if (activeExam && activeScreen === 'quiz') {
    if (!session.progressReady) {
      return (
        <main className="app-shell restore-state" aria-live="polite">
          <p className="card-kicker">SESIÓN</p>
          <h1>Preparando tu sesión…</h1>
        </main>
      )
    }
    return (
      <QuizPlayer
        exam={activeExam}
        session={session}
        onExit={() => setScreen('ready')}
        onComplete={(timeExpired = false) => {
          const completedAnswers = session.finish(timeExpired)
          setDidTimeExpire(timeExpired)
          try {
            setHistory(saveFailedQuestions(activeExam, completedAnswers))
            setStorageError(null)
          } catch (error) {
            setStorageError(error instanceof Error ? error.message : 'No se pudo guardar el historial.')
          }
          setScreen('results')
        }}
      />
    )
  }
  if (activeExam && activeScreen === 'results') {
    return (
      <ResultsSummary
        exam={activeExam}
        answers={session.answers}
        questionCount={session.questionCount}
        mode={session.mode}
        didTimeExpire={didTimeExpire}
        history={history}
        storageError={storageError ?? session.storageError}
        onRestart={() => {
          session.reset()
          setDidTimeExpire(false)
          setScreen('quiz')
        }}
        onReturn={() => setScreen('ready')}
      />
    )
  }

  return (
    <DropzoneScreen
      state={state}
      onFiles={loadFiles}
      onSelect={selectCandidate}
      onReset={reset}
      cacheError={cacheError}
      onStartPractice={(exam) => {
        setSelectedExam(exam)
        setDismissedCachedExam(true)
        setScreen('ready')
      }}
    />
  )
}

export default App
