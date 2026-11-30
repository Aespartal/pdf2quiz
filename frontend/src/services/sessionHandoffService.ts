import type { Exam } from '../domain/exam'
import type { ExamProgress } from '../domain/studyProgress'
import { validateExamProgress } from './storageService'

export type SessionHandoffPayload = {
  version: 1
  examFingerprint: string
  progress: unknown
}

const maxQrUrlBytes = 2600
const maxDecompressedBytes = 1024 * 1024
const base64ChunkSize = 0x8000

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += base64ChunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + base64ChunkSize))
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error('El contenido del QR no tiene un formato válido.')
  }
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  const binary = atob(padded)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

async function readStreamWithLimit(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    totalBytes += value.byteLength
    if (totalBytes > maxBytes) {
      await reader.cancel()
      throw new Error('El estado del QR supera el tamaño permitido.')
    }
    chunks.push(value)
  }

  const result = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.byteLength
  }
  return result
}

function getExamIdentity(exam: Exam): string {
  return JSON.stringify([
    exam.title,
    exam.source_file,
    exam.total_questions,
    exam.questions.map((question) => {
      const base = [
        question.id,
        question.number,
        question.type,
        question.prompt,
        question.options.map((option) => [option.id, option.text]),
        question.correct_answers,
        question.explanation,
      ]
      return question.interaction ? [...base, question.interaction] : base
    }),
  ])
}

async function fingerprintExam(exam: Exam): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Este navegador no permite verificar el examen para la transferencia.')
  }

  const identity = new TextEncoder().encode(getExamIdentity(exam))
  const digest = await globalThis.crypto.subtle.digest('SHA-256', identity)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function createSessionHandoffUrl(
  exam: Exam,
  progress: ExamProgress,
  baseUrl: string,
  currentHref: string,
): Promise<string> {
  if (typeof CompressionStream === 'undefined') {
    throw new Error('Este navegador no permite comprimir la sesión para crear el QR.')
  }
  const validatedProgress = validateExamProgress(progress, exam)
  if (!validatedProgress.activeSession) {
    throw new Error('No hay una sesión activa que se pueda transferir.')
  }

  const payload: SessionHandoffPayload = {
    version: 1,
    examFingerprint: await fingerprintExam(exam),
    progress: validatedProgress,
  }
  const json = new TextEncoder().encode(JSON.stringify(payload))
  const compressed = await readStreamWithLimit(
    new Blob([json]).stream().pipeThrough(new CompressionStream('gzip')),
    maxDecompressedBytes,
  )
  const encoded = bytesToBase64Url(compressed)
  const url = new URL(baseUrl, currentHref)
  url.hash = new URLSearchParams({ handoff: encoded }).toString()

  if (new TextEncoder().encode(url.toString()).byteLength > maxQrUrlBytes) {
    throw new Error(
      'El estado de esta sesión es demasiado grande para un QR. Reduce la tanda antes de transferirla.',
    )
  }
  return url.toString()
}

export async function decodeSessionHandoff(encoded: string): Promise<SessionHandoffPayload> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Este navegador no permite abrir este QR. Actualiza el navegador e inténtalo de nuevo.')
  }
  if (!encoded || new TextEncoder().encode(encoded).byteLength > maxQrUrlBytes) {
    throw new Error('El enlace de sesión está vacío o supera el tamaño permitido.')
  }

  const compressed = base64UrlToBytes(encoded)
  let decoded: Uint8Array
  try {
    const compressedBuffer = new ArrayBuffer(compressed.byteLength)
    new Uint8Array(compressedBuffer).set(compressed)
    decoded = await readStreamWithLimit(
      new Blob([compressedBuffer]).stream().pipeThrough(new DecompressionStream('gzip')),
      maxDecompressedBytes,
    )
  } catch (error) {
    if (error instanceof Error && error.message === 'El estado del QR supera el tamaño permitido.') {
      throw error
    }
    throw new Error('El QR está dañado o no se puede descomprimir.', { cause: error })
  }

  let value: unknown
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decoded)) as unknown
  } catch (error) {
    throw new Error('El QR no contiene una sesión válida.', { cause: error })
  }
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    typeof value.examFingerprint !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.examFingerprint) ||
    !isRecord(value.progress)
  ) {
    throw new Error('El QR no contiene una sesión compatible.')
  }
  return value as SessionHandoffPayload
}

export async function handoffMatchesExam(
  handoff: SessionHandoffPayload,
  exam: Exam,
): Promise<boolean> {
  return handoff.examFingerprint === await fingerprintExam(exam)
}

export function validateHandoffProgress(value: unknown, exam: Exam): ExamProgress {
  const progress = validateExamProgress(value, exam)
  if (!progress.activeSession) {
    throw new Error('El QR no incluye una sesión activa para reanudar.')
  }
  return progress
}
