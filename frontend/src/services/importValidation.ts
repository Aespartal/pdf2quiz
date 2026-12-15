export const MAX_PDF_BYTES = 50 * 1024 * 1024
export const MAX_JSON_BYTES = 10 * 1024 * 1024
export const MAX_PDF_PAGES = 1000

export type ImportFileValidation =
  | { valid: true }
  | { valid: false; message: string }

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function validateImportFile(file: File): ImportFileValidation {
  const isPdf = /\.pdf$/i.test(file.name)
  const isJson = /\.json$/i.test(file.name)
  if (!isPdf && !isJson) {
    return { valid: false, message: `${file.name}: tipo de archivo no compatible.` }
  }
  if (file.size === 0) {
    return { valid: false, message: `${file.name}: el archivo está vacío.` }
  }

  const maxBytes = isPdf ? MAX_PDF_BYTES : MAX_JSON_BYTES
  const label = isPdf ? 'PDF' : 'JSON'
  if (file.size > maxBytes) {
    return {
      valid: false,
      message: `${file.name}: el ${label} supera el límite de ${formatFileSize(maxBytes)}.`,
    }
  }
  return { valid: true }
}

export async function validatePdfSignature(file: File): Promise<ImportFileValidation> {
  try {
    const header = new Uint8Array(await file.slice(0, 5).arrayBuffer())
    const signature = String.fromCharCode(...header)
    if (!signature.startsWith('%PDF-')) {
      return { valid: false, message: `${file.name}: no es un PDF válido.` }
    }
    return { valid: true }
  } catch {
    return { valid: false, message: `${file.name}: no se pudo leer la cabecera del PDF.` }
  }
}
