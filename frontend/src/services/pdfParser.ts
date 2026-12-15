import type { PDFPageProxy } from 'pdfjs-dist'
import type { Question } from '../domain/question'
import type { ParseProgress, ParseResult } from '../domain/parseResult'
import { parseExamText } from './examTextParser'
import {
  reconstructPageLines,
  type PositionedTextItem,
  type ReconstructedTextLine,
} from './pdfTextLayout'
import { MAX_PDF_PAGES } from './importValidation'

type PdfContentItem = Awaited<ReturnType<PDFPageProxy['getTextContent']>>['items'][number]
type PdfTextItem = Extract<PdfContentItem, { str: string }>

function isPdfTextItem(value: PdfContentItem): value is PdfTextItem {
  if (!('str' in value)) return false
  const item = value
  return (
    typeof item.str === 'string' &&
    Array.isArray(item.transform) &&
    item.transform.every((entry) => typeof entry === 'number') &&
    typeof item.width === 'number'
  )
}

function toPositionedItem(item: PdfTextItem): PositionedTextItem {
  const [, , , verticalScale, x, y] = item.transform
  return {
    str: item.str,
    x,
    y,
    width: Math.abs(item.width),
    fontSize: Math.abs(verticalScale),
  }
}

type PageAnalysis = {
  page: PDFPageProxy
  lines: ReconstructedTextLine[]
}

type QuestionMarker = {
  pageIndex: number
  y: number
}

const QUESTION_MARKER_RE = /^(?:QUESTION|PREGUNTA)\s*(?:NO\.?|#)?\s*(\d+)\b/i

function findQuestionMarkers(pages: readonly PageAnalysis[]): QuestionMarker[] {
  return pages.flatMap(({ lines }, pageIndex) =>
    lines.flatMap((line) => (QUESTION_MARKER_RE.test(line.text)
      ? [{ pageIndex, y: line.y }]
      : [])),
  )
}

async function renderQuestionSegment(
  page: PDFPageProxy,
  startY: number,
  endY: number,
): Promise<string | null> {
  const baseViewport = page.getViewport({ scale: 1 })
  const scale = Math.min(1, 900 / baseViewport.width)
  const viewport = page.getViewport({ scale })
  const start = viewport.convertToViewportPoint(0, startY)[1]
  const end = viewport.convertToViewportPoint(0, endY)[1]
  const top = Math.max(0, Math.floor(start - 8))
  const bottom = Math.min(viewport.height, Math.ceil(end - 8))
  if (bottom <= top) return null

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(viewport.width))
  canvas.height = Math.max(1, bottom - top)
  try {
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No se pudo crear el contexto de imagen.')
    const renderTask = page.render({
      canvas: null,
      canvasContext: context,
      viewport,
      transform: [1, 0, 0, 1, 0, -top],
      background: 'white',
    })
    await renderTask.promise
    return canvas.toDataURL('image/webp', 0.62)
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

async function attachVisualImages(
  questions: readonly Question[],
  pages: readonly PageAnalysis[],
  warnings: string[],
): Promise<Question[]> {
  const markers = findQuestionMarkers(pages)
  const result: Question[] = []

  for (const question of questions) {
    if (question.interaction) {
      result.push(question)
      continue
    }
    if (question.type !== 'hotspot' && question.type !== 'drag-drop') {
      result.push(question)
      continue
    }

    const markerIndex = question.id - 1
    const marker = markers[markerIndex]
    if (!marker) {
      warnings.push(`No se encontró la página visual de la pregunta ${question.number}.`)
      result.push(question)
      continue
    }

    const nextMarker = markers[markerIndex + 1]
    const lastPageIndex = nextMarker?.pageIndex ?? pages.length - 1
    const images: string[] = []

    for (let pageIndex = marker.pageIndex; pageIndex <= lastPageIndex; pageIndex += 1) {
      const currentPage = pages[pageIndex]
      const startY = pageIndex === marker.pageIndex ? marker.y : currentPage.page.view[3]
      const endY = nextMarker?.pageIndex === pageIndex
        ? nextMarker.y
        : 0

      try {
        const image = await renderQuestionSegment(currentPage.page, startY, endY)
        if (image) images.push(image)
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error)
        warnings.push(`No se pudo representar la página visual de la pregunta ${question.number}: ${detail}`)
      }
    }

    result.push({ ...question, images })
  }

  return result
}

export async function parsePdfFile(
  file: File,
  onProgress?: (progress: ParseProgress) => void,
): Promise<ParseResult> {
  let loadingTask: Awaited<ReturnType<typeof import('pdfjs-dist').getDocument>> | undefined
  const pages: PageAnalysis[] = []
  try {
    const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ])
    GlobalWorkerOptions.workerSrc = worker.default
    const data = new Uint8Array(await file.arrayBuffer())
    loadingTask = getDocument({ data })
    const document = await loadingTask.promise
    if (document.numPages > MAX_PDF_PAGES) {
      const message = `El PDF contiene ${document.numPages} páginas y supera el límite de ${MAX_PDF_PAGES}. Divide el examen en archivos más pequeños.`
      return {
        success: false,
        error: {
          code: 'INVALID_DOCUMENT',
          message,
        },
        warnings: [],
        diagnostics: [{
          severity: 'error',
          code: 'PAGE_LIMIT_EXCEEDED',
          message,
        }],
      }
    }
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      const textItems = content.items.filter(isPdfTextItem).map(toPositionedItem)
      pages.push({ page, lines: reconstructPageLines(textItems) })
      onProgress?.({ page: pageNumber, pageCount: document.numPages })
    }

    const parsed = parseExamText(
      pages.map(({ lines }) => lines.map(({ text }) => text).join('\n')).join('\n'),
      file.name,
      document.numPages,
    )
    if (!parsed.success) return parsed

    const warnings = [...parsed.warnings]
    const questions = await attachVisualImages(parsed.exam.questions, pages, warnings)
    return {
      ...parsed,
      exam: { ...parsed.exam, questions },
      warnings,
    }
  } catch {
    const message = `No se pudo leer ${file.name}. Comprueba que sea un PDF válido, no esté protegido y contenga texto seleccionable.`
    return {
      success: false,
      error: {
        code: 'INVALID_DOCUMENT',
        message,
      },
      warnings: [],
      diagnostics: [{
        severity: 'error',
        code: 'INVALID_DOCUMENT',
        message,
      }],
    }
  } finally {
    pages.forEach(({ page }) => page.cleanup())
    await loadingTask?.destroy()
  }
}
