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

export type ParseResult =
  | { success: true; exam: Exam; stats: ParseStats; warnings: string[] }
  | {
      success: false
      error: { code: 'NO_QUESTIONS' | 'INVALID_DOCUMENT'; message: string }
      warnings: string[]
    }
