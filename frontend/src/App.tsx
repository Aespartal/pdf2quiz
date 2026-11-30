import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { Exam } from './domain/exam'
import { DropzoneScreen } from './components/DropzoneScreen'
import { ExamReadyScreen } from './components/ExamReadyScreen'
import { QuizPlayer } from './components/QuizPlayer'
import { ResultsSummary } from './components/ResultsSummary'
import { SharedSessionJoinScreen } from './components/SharedSessionJoinScreen'
import type { BatchSize, StudyMode, StudySource } from './domain/studyProgress'
import { useExamLoader } from './hooks/useExamLoader'
import { useQuizSession } from './hooks/useQuizSession'
import {
  decodeSessionHandoff,
  handoffMatchesExam,
  type SessionHandoffPayload,
} from './services/sessionHandoffService'
import { saveFailedQuestions, type FailedQuestion } from './services/storageService'
import './App.css'

const ShareSessionDialog = lazy(() =>
  import('./components/ShareSessionDialog').then((module) => ({
    default: module.ShareSessionDialog,
  })),
)

type HandoffStatus = 'idle' | 'decoding' | 'waiting' | 'error'
type HandoffState = {
  status: HandoffStatus
  payload: SessionHandoffPayload | null
  error: string | null
}

function readHandoffFromLocation(): string | null {
  return new URLSearchParams(window.location.hash.slice(1)).get('handoff')
}

function clearHandoffFromLocation(): void {
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
}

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
  const [shareDialogOpen, setShareDialogOpen] = useState(false)
  const [handoffCode, setHandoffCode] = useState(readHandoffFromLocation)
  const [handoffAttempt, setHandoffAttempt] = useState(0)
  const [handoff, setHandoff] = useState<HandoffState>(() => ({
    status: handoffCode ? 'decoding' : 'idle',
    payload: null,
    error: null,
  }))
  const processingHandoff = useRef<string | null>(null)
  const activeExam = selectedExam ?? (dismissedCachedExam ? null : restoredExam)
  const activeScreen =
    !selectedExam && restoredExam && !dismissedCachedExam ? 'ready' : screen
  const session = useQuizSession(activeExam)
  const { importHandoffProgress, progressReady } = session

  useEffect(() => {
    if (!handoffCode) return
    let cancelled = false
    void decodeSessionHandoff(handoffCode).then((payload) => {
      if (cancelled) return
      setHandoff({ status: 'waiting', payload, error: null })
    }).catch((error: unknown) => {
      if (cancelled) return
      setHandoff({
        status: 'error',
        payload: null,
        error: error instanceof Error ? error.message : 'No se pudo leer el QR de la sesión.',
      })
    })
    return () => {
      cancelled = true
    }
  }, [handoffAttempt, handoffCode])

  useEffect(() => {
    if (
      handoff.status !== 'waiting' ||
      !handoff.payload ||
      !handoffCode ||
      !activeExam ||
      !progressReady ||
      processingHandoff.current === handoffCode
    ) {
      return
    }

    const code = handoffCode
    const payload = handoff.payload
    let cancelled = false
    processingHandoff.current = code
    void handoffMatchesExam(payload, activeExam).then((matches) => {
      if (cancelled) return
      if (!matches) {
        throw new Error('Este no es el mismo examen. Importa el PDF o JSON usado para crear el QR.')
      }
      importHandoffProgress(payload.progress)
      clearHandoffFromLocation()
      processingHandoff.current = null
      setHandoffCode(null)
      setHandoff({ status: 'idle', payload: null, error: null })
      setSelectedExam(activeExam)
      setDismissedCachedExam(true)
      setDidTimeExpire(false)
      setScreen('quiz')
    }).catch((error: unknown) => {
      if (cancelled) return
      processingHandoff.current = null
      setHandoff({
        status: 'error',
        payload,
        error: error instanceof Error ? error.message : 'No se pudo reanudar la sesión del QR.',
      })
    })
    return () => {
      cancelled = true
    }
  }, [activeExam, handoff, handoffCode, importHandoffProgress, progressReady])

  if (isRestoringLastExam) {
    return (
      <main className="app-shell restore-state" aria-live="polite">
        <p className="card-kicker">REANUDANDO</p>
        <h1>Recuperando tu examen guardado…</h1>
      </main>
    )
  }

  if (
    handoff.status === 'decoding' ||
    handoff.status === 'error' ||
    (handoff.status === 'waiting' && activeExam)
  ) {
    return (
      <SharedSessionJoinScreen
        error={handoff.status === 'error' ? handoff.error : null}
        onRetry={() => {
          setHandoff({ status: 'decoding', payload: null, error: null })
          setHandoffAttempt((attempt) => attempt + 1)
        }}
        onBack={() => {
          clearHandoffFromLocation()
          processingHandoff.current = null
          setHandoffCode(null)
          setHandoff({ status: 'idle', payload: null, error: null })
          setSelectedExam(null)
          setDismissedCachedExam(true)
          setScreen('import')
          reset()
        }}
      />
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
          searchQuery: string,
          shuffleOptions: boolean,
        ) => {
          if (session.startDailySession(
            source,
            size,
            mode,
            timeLimitMinutes,
            searchQuery,
            shuffleOptions,
          ) > 0) {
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
      <>
        <QuizPlayer
          exam={activeExam}
          session={session}
          onShareSession={() => setShareDialogOpen(true)}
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
        {shareDialogOpen && session.progress && (
          <Suspense fallback={
            <div className="share-dialog-backdrop" role="status">
              <section className="share-dialog">Preparando el traspaso…</section>
            </div>
          }>
            <ShareSessionDialog
              exam={activeExam}
              progress={session.progress}
              onClose={() => setShareDialogOpen(false)}
              onTransferred={() => {
                session.discardSession()
                setScreen('ready')
                setShareDialogOpen(false)
              }}
            />
          </Suspense>
        )}
      </>
    )
  }

  if (activeExam && activeScreen === 'results') {
    return (
      <ResultsSummary
        exam={activeExam}
        answers={session.answers}
        placementsByQuestion={session.placementsByQuestion}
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
      handoffPending={handoff.status === 'waiting'}
      onStartPractice={(exam) => {
        setSelectedExam(exam)
        setDismissedCachedExam(true)
        setScreen('ready')
      }}
    />
  )
}

export default App
