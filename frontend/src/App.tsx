import { useState } from 'react'
import type { Exam } from './domain/exam'
import { DropzoneScreen } from './components/DropzoneScreen'
import { ExamReadyScreen } from './components/ExamReadyScreen'
import { QuizPlayer } from './components/QuizPlayer'
import { ResultsSummary } from './components/ResultsSummary'
import { useExamLoader } from './hooks/useExamLoader'
import { useQuizSession } from './hooks/useQuizSession'
import { saveFailedQuestions, type FailedQuestion } from './services/storageService'
import './App.css'

function App() {
  const { state, loadFiles, selectCandidate, reset } = useExamLoader()
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null)
  const [screen, setScreen] = useState<'import' | 'ready' | 'quiz' | 'results'>('import')
  const [history, setHistory] = useState<FailedQuestion[]>([])
  const [storageError, setStorageError] = useState<string | null>(null)
  const session = useQuizSession(selectedExam)

  if (selectedExam && screen === 'ready') {
    return (
      <ExamReadyScreen
        exam={selectedExam}
        onBack={() => setScreen('import')}
        onStartPractice={() => {
          session.reset()
          setScreen('quiz')
        }}
      />
    )
  }
  if (selectedExam && screen === 'quiz') {
    return (
      <QuizPlayer
        exam={selectedExam}
        session={session}
        onExit={() => setScreen('ready')}
        onComplete={() => {
          try {
            setHistory(saveFailedQuestions(selectedExam, session.answers))
            setStorageError(null)
          } catch (error) {
            setStorageError(error instanceof Error ? error.message : 'No se pudo guardar el historial.')
          }
          setScreen('results')
        }}
      />
    )
  }
  if (selectedExam && screen === 'results') {
    return (
      <ResultsSummary
        exam={selectedExam}
        answers={session.answers}
        history={history}
        storageError={storageError}
        onRestart={() => {
          session.reset()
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
      onStartPractice={(exam) => {
        setSelectedExam(exam)
        setScreen('ready')
      }}
    />
  )
}

export default App
