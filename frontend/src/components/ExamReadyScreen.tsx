import { ArrowLeft, ArrowRight, BookOpenCheck, LockKeyhole } from 'lucide-react'
import type { Exam } from '../domain/exam'

type ExamReadyScreenProps = {
  exam: Exam
  onBack: () => void
  onStartPractice: () => void
}

export function ExamReadyScreen({ exam, onBack, onStartPractice }: ExamReadyScreenProps) {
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
        <p className="eyebrow"><span className="eyebrow-line" /> EXAMEN / IMPORTADO</p>
        <h1>{exam.title}</h1>
        <div className="result-summary">
          <strong className="result-count">{exam.total_questions}</strong>
          <div className="result-details">
            <span>preguntas válidas</span>
            <span className="progress-file">{exam.source_file}</span>
          </div>
        </div>
        <div className="ready-panel">
          <p>El examen está listo. Tus respuestas y el historial de repaso se guardan en este navegador.</p>
          <div className="ready-actions">
            <button className="primary-button" type="button" onClick={onStartPractice}>
              Empezar práctica <ArrowRight size={16} />
            </button>
            <button className="secondary-button" type="button" onClick={onBack}>
              <ArrowLeft size={15} /> Volver al resumen
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}
