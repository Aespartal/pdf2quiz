import { describe, expect, it } from 'vitest'
import {
  MAX_JSON_BYTES,
  MAX_PDF_BYTES,
  formatFileSize,
  validateImportFile,
  validatePdfSignature,
} from './importValidation'

describe('import file validation', () => {
  it('rejects unsupported and empty files', () => {
    expect(validateImportFile(new File([''], 'empty.txt'))).toMatchObject({ valid: false })
    expect(validateImportFile(new File([], 'empty.pdf'))).toMatchObject({ valid: false })
  })

  it('rejects files over format limits', () => {
    expect(validateImportFile({
      name: 'large.pdf',
      size: MAX_PDF_BYTES + 1,
    } as File)).toMatchObject({ valid: false })
    expect(validateImportFile({
      name: 'large.json',
      size: MAX_JSON_BYTES + 1,
    } as File)).toMatchObject({ valid: false })
  })

  it('accepts a supported file within limits', () => {
    expect(validateImportFile({
      name: 'exam.json',
      size: 1024,
    } as File)).toEqual({ valid: true })
  })

  it('formats file sizes', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(2048)).toBe('2 KB')
    expect(formatFileSize(1024 * 1024)).toBe('1.0 MB')
  })

  it('validates a PDF signature', async () => {
    expect(await validatePdfSignature(new File(['%PDF-1.7'], 'exam.pdf'))).toEqual({ valid: true })
    expect(await validatePdfSignature(new File(['not a pdf'], 'exam.pdf'))).toMatchObject({ valid: false })
  })
})
