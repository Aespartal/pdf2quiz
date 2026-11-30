import { useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import {
  ArrowDownToLine,
  ArrowRight,
  BookOpenCheck,
  Check,
  FileJson,
  FileText,
  FolderOpen,
  LoaderCircle,
  LockKeyhole,
  RotateCcw,
  Smartphone,
  Upload,
} from 'lucide-react'
import type { Exam } from '../domain/exam'
import type { ExamCandidate, ExamLoaderState } from '../hooks/useExamLoader'
import { downloadExamJson } from '../services/examJsonService'

type DropzoneScreenProps = {
  state: ExamLoaderState
  onFiles: (files: FileList | File[]) => void
  onSelect: (candidate: ExamCandidate) => void
  onReset: () => void
  onStartPractice: (exam: Exam) => void
  cacheError: string | null
  handoffPending?: boolean
}

export function DropzoneScreen({
  state,
  onFiles,
  onSelect,
  onReset,
  onStartPractice,
  cacheError,
  handoffPending = false,
}: DropzoneScreenProps) {
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    folderInputRef.current?.setAttribute('webkitdirectory', '')
  }, [])

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    setIsDragging(false)
    onFiles(Array.from(event.dataTransfer.files).filter((file) => /\.(pdf|json)$/i.test(file.name)))
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="wordmark">
          <span className="wordmark-icon"><BookOpenCheck size={18} strokeWidth={2.2} /></span>
          <span>pdf<span>2</span>quiz</span>
        </div>
        <div className="privacy-chip"><LockKeyhole size={13} /> Procesamiento local</div>
      </header>

      <section className="import-layout" aria-labelledby="page-title">
        <div className="intro-column">
          <div className="eyebrow"><span className="eyebrow-line" /> IMPORTAR / EXAMEN</div>
          <h1 id="page-title">Importa un examen.</h1>
          <p className="intro-copy">
            PDF VCE/PassLeader o JSON de pdf2quiz.
          </p>
        </div>

        <div
          className={`import-card${isDragging ? ' is-dragging' : ''}${state.status === 'ready' ? ' is-ready' : ''}`}
          onDragOver={(event) => {
            event.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={(event) => {
            const target = event.relatedTarget
            if (!(target instanceof Node) || !event.currentTarget.contains(target)) setIsDragging(false)
          }}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            className="visually-hidden"
            type="file"
            accept=".pdf,.json,application/pdf,application/json"
            multiple
            aria-label="Seleccionar archivos PDF o JSON"
            aria-hidden="true"
            tabIndex={-1}
            onChange={(event) => {
              if (event.currentTarget.files) onFiles(event.currentTarget.files)
              event.currentTarget.value = ''
            }}
          />
          <input
            ref={folderInputRef}
            className="visually-hidden"
            type="file"
            multiple
            accept=".pdf,.json,application/pdf,application/json"
            aria-label="Seleccionar carpeta de exámenes"
            aria-hidden="true"
            tabIndex={-1}
            onChange={(event) => {
              if (event.currentTarget.files) onFiles(event.currentTarget.files)
              event.currentTarget.value = ''
            }}
          />

          {handoffPending && (
            <div className="handoff-import-note" role="status">
              <Smartphone size={17} />
              <span>
                <strong>Sesión recibida.</strong> Importa el mismo PDF o JSON para continuar desde donde
                se quedó. El examen no se incluye en el QR.
              </span>
            </div>
          )}

          {cacheError && <p className="storage-message" role="alert">{cacheError}</p>}

          {state.status === 'processing' ? (
            <div className="progress-state" aria-live="polite" aria-busy="true">
              <span className="progress-icon"><LoaderCircle size={23} className="spin" /></span>
              <p className="card-kicker">IMPORTANDO EXAMEN {state.fileCount > 1 ? `${state.fileIndex}/${state.fileCount}` : ''}</p>
              <h2>{state.progress
                ? `Analizando página ${state.progress.page} de ${state.progress.pageCount}…`
                : 'Preparando el archivo…'}</h2>
              <p className="progress-file">{state.fileName}</p>
              {state.progress && (
                <progress
                  className="progress-bar"
                  value={state.progress.page}
                  max={state.progress.pageCount}
                  aria-label={`Página ${state.progress.page} de ${state.progress.pageCount}`}
                />
              )}
              <p className="muted-copy">El análisis puede tardar un momento en documentos grandes.</p>
            </div>
          ) : state.status === 'selecting' ? (
            <div className="candidate-state" aria-live="polite">
              <p className="card-kicker">EXÁMENES ENCONTRADOS</p>
              <h2>¿Cuál quieres abrir?</h2>
              <p className="muted-copy">{state.candidates.length} archivos listos para practicar.</p>
              <div className="candidate-list">
                {state.candidates.map((candidate) => (
                  <button
                    className="candidate-card"
                    key={candidate.id}
                    type="button"
                    onClick={() => onSelect(candidate)}
                  >
                    <span className="candidate-file-icon">
                      {candidate.format === 'PDF' ? <FileText size={17} /> : <FileJson size={17} />}
                    </span>
                    <span className="candidate-copy">
                      <strong>{candidate.exam.title}</strong>
                      <small>{candidate.fileName}</small>
                    </span>
                    <span className="question-count">{candidate.exam.total_questions}<small> preguntas</small></span>
                    <ArrowRight size={16} className="candidate-arrow" />
                  </button>
                ))}
              </div>
              {state.errors.length > 0 && (
                <ul className="inline-error-list" role="status">
                  {state.errors.map((error) => <li key={error}>{error}</li>)}
                </ul>
              )}
              <button className="text-button" type="button" onClick={onReset}><RotateCcw size={14} /> Elegir otros archivos</button>
            </div>
          ) : state.status === 'ready' ? (
            <div className="summary-state" aria-live="polite">
              <div className="summary-state-heading">
                <span className="success-icon"><Check size={18} /></span>
                <p className="card-kicker">IMPORTACIÓN COMPLETA</p>
              </div>
              <h2 className="summary-title">Examen listo</h2>
              <div className="result-summary">
                <strong className="result-count">{state.candidate.exam.total_questions}</strong>
                <div className="result-details">
                  <span>preguntas válidas</span>
                  <span className="progress-file">{state.candidate.fileName}</span>
                </div>
              </div>
              {state.candidate.warnings.length > 0 && (
                <details className="parse-details">
                  <summary>{state.candidate.warnings.length} bloques omitidos · ver detalles</summary>
                  <ul>
                    {state.candidate.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                  </ul>
                </details>
              )}
              {state.errors.length > 0 && (
                <ul className="inline-error-list" role="status">
                  {state.errors.map((error) => <li key={error}>{error}</li>)}
                </ul>
              )}
              <div className="summary-actions">
                <button className="primary-button" type="button" onClick={() => onStartPractice(state.candidate.exam)}>
                  Ver examen importado <ArrowRight size={16} />
                </button>
                <button className="secondary-button" type="button" onClick={() => downloadExamJson(state.candidate.exam)}>
                  <ArrowDownToLine size={15} /> Guardar JSON
                </button>
              </div>
              <button className="text-button" type="button" onClick={onReset}><RotateCcw size={14} /> Importar otro examen</button>
            </div>
          ) : state.status === 'error' ? (
            <div className="error-state" aria-live="polite">
              <span className="error-mark">!</span>
              <p className="card-kicker">NO SE PUDO ABRIR</p>
              <h2>Vamos a intentarlo de nuevo.</h2>
              <p className="muted-copy">{state.message}</p>
              <button className="secondary-button retry-button" type="button" onClick={onReset}>
                <RotateCcw size={15} /> Volver a seleccionar
              </button>
            </div>
          ) : (
            <>
              <div className="sheet-specimen" aria-hidden="true">
                <div className="sheet-heading"><span>QUESTION</span><strong>001</strong></div>
                <div className="sheet-rule" />
                <div className="answer-markers">
                  {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((letter) => (
                    <span key={letter}>{letter}</span>
                  ))}
                </div>
              </div>
              <p className="card-kicker">ARCHIVO DE ESTUDIO</p>
              <h2>Arrastra aquí el PDF o la carpeta</h2>
              <p className="muted-copy">También puedes seleccionar archivos sueltos.</p>
              <div className="picker-actions">
                <button className="primary-button" type="button" onClick={() => fileInputRef.current?.click()}>
                  <FileText size={16} /> Seleccionar archivo
                </button>
                <button className="secondary-button" type="button" onClick={() => folderInputRef.current?.click()}>
                  <FolderOpen size={16} /> Seleccionar carpeta
                </button>
              </div>
              <p className="drop-hint"><Upload size={13} /> PDF · JSON · CARPETAS</p>
            </>
          )}
        </div>
      </section>

    </main>
  )
}
