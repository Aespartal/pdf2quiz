import type { Exam } from './exam'

export type ParseProgress = {
  page: number
  pageCount: number
}

export type ParseStats = {
  pages: number
  detectedBlocks: number
  parsedQuestions: number
  skippedBlocks: number
}

export type ParseDiagnosticCode =
  | 'NO_QUESTION_MARKERS'
  | 'NO_VALID_QUESTIONS'
  | 'SKIPPED_BLOCK'
  | 'AMBIGUOUS_INTERACTION'
  | 'INVALID_DOCUMENT'
  | 'PROTECTED_DOCUMENT'
  | 'PAGE_LIMIT_EXCEEDED'
  | 'NO_SELECTABLE_TEXT'

export type ParseDiagnosticSeverity = 'error' | 'warning' | 'info'

export type ParseDiagnostic = {
  severity: ParseDiagnosticSeverity
  code: ParseDiagnosticCode
  message: string
  questionNumber?: string
  page?: number
}

export type ParseResult =
  | {
      success: true
      exam: Exam
      stats: ParseStats
      warnings: string[]
      diagnostics: ParseDiagnostic[]
    }
  | {
      success: false
      error: { code: 'NO_QUESTIONS' | 'INVALID_DOCUMENT'; message: string }
      warnings: string[]
      diagnostics: ParseDiagnostic[]
    }
