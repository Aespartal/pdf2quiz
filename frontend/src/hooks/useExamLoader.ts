import { useCallback, useEffect, useState } from 'react'
import type { Exam } from '../domain/exam'
import type { ParseProgress, ParseStats } from '../domain/parseResult'
import { parsePdfFile } from '../services/pdfParser'
import { readLastExam, saveLastExam } from '../services/storageService'
import { validateExam } from '../domain/exam'

export type ExamCandidate = {
  id: string
  fileName: string
  format: 'PDF' | 'JSON'
  exam: Exam
  stats?: ParseStats
  warnings: string[]
}

export type ExamLoaderState =
  | { status: 'idle' }
  | {
      status: 'processing'
      fileName: string
      fileIndex: number
      fileCount: number
      progress?: ParseProgress
    }
  | { status: 'selecting'; candidates: ExamCandidate[]; errors: string[] }
  | { status: 'ready'; candidate: ExamCandidate; errors: string[] }
  | { status: 'error'; message: string }

const isSupportedFile = (file: File): boolean => /\.(pdf|json)$/i.test(file.name)

export function useExamLoader() {
  const [state, setState] = useState<ExamLoaderState>({ status: 'idle' })
  const [restoredExam, setRestoredExam] = useState<Exam | null>(null)
  const [isRestoringLastExam, setIsRestoringLastExam] = useState(true)
  const [cacheError, setCacheError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const restoreLastExam = async () => {
      try {
        const exam = await readLastExam()
        if (!cancelled) setRestoredExam(exam)
      } catch (error) {
        if (!cancelled) {
          setCacheError(error instanceof Error ? error.message : 'No se pudo recuperar el examen guardado.')
        }
      } finally {
        if (!cancelled) setIsRestoringLastExam(false)
      }
    }
    void restoreLastExam()
    return () => {
      cancelled = true
    }
  }, [])

  const cacheExam = useCallback(async (exam: Exam) => {
    try {
      await saveLastExam(exam)
      setCacheError(null)
    } catch (error) {
      setCacheError(error instanceof Error ? error.message : 'No se pudo guardar el examen para reanudarlo.')
    }
  }, [])

  const loadFiles = useCallback(async (inputFiles: FileList | File[]) => {
    const files = Array.from(inputFiles).filter(isSupportedFile)
    if (files.length === 0) {
      setState({
        status: 'error',
        message: 'No encontramos archivos PDF o JSON. Elige una carpeta o selecciona un archivo compatible.',
      })
      return
    }

    const candidates: ExamCandidate[] = []
    const errors: string[] = []

    for (const [index, file] of files.entries()) {
      setState({
        status: 'processing',
        fileName: file.name,
        fileIndex: index + 1,
        fileCount: files.length,
      })

      if (/\.json$/i.test(file.name)) {
        try {
          const parsed: unknown = JSON.parse(await file.text())
          const validation = validateExam(parsed)
          if (!validation.valid) {
            errors.push(`${file.name}: ${validation.errors[0]}`)
          } else {
            candidates.push({
              id: `${index}-${file.name}`,
              fileName: file.name,
              format: 'JSON',
              exam: validation.exam,
              warnings: [],
            })
          }
        } catch {
          errors.push(`${file.name}: no se pudo leer. Comprueba que el JSON tenga un formato válido.`)
        }
        continue
      }

      const result = await parsePdfFile(file, (progress) => {
        setState({
          status: 'processing',
          fileName: file.name,
          fileIndex: index + 1,
          fileCount: files.length,
          progress,
        })
      })
      if (!result.success) {
        errors.push(`${file.name}: ${result.error.message}`)
      } else {
        candidates.push({
          id: `${index}-${file.name}`,
          fileName: file.name,
          format: 'PDF',
          exam: result.exam,
          stats: result.stats,
          warnings: result.warnings,
        })
      }
    }

    if (candidates.length === 0) {
      setState({
        status: 'error',
        message: errors[0] ?? 'No se pudo abrir ningún examen de los archivos seleccionados.',
      })
    } else if (candidates.length === 1) {
      await cacheExam(candidates[0].exam)
      setState({ status: 'ready', candidate: candidates[0], errors })
    } else {
      setState({ status: 'selecting', candidates, errors })
    }
  }, [cacheExam])

  const selectCandidate = useCallback(async (candidate: ExamCandidate) => {
    await cacheExam(candidate.exam)
    setState((current) => ({
      status: 'ready',
      candidate,
      errors: current.status === 'selecting' ? current.errors : [],
    }))
  }, [cacheExam])

  const reset = useCallback(() => setState({ status: 'idle' }), [])

  return {
    state,
    loadFiles,
    selectCandidate,
    reset,
    restoredExam,
    isRestoringLastExam,
    cacheError,
  }
}
