import type { ProgressInfo, TranslationOutput } from '@huggingface/transformers'
import type { Question } from '../domain/question'

const modelId = 'Xenova/opus-mt-en-es'
const translationCacheDatabase = 'pdf2quiz-translation-cache'
const translationCacheStore = 'questions'

export type QuestionTranslation = {
  prompt: string
  optionTexts: string[]
  explanation: string | null
}

type TranslationProgress = (progress: number) => void
type TranslationCacheWarning = (message: string) => void
type Translator = (texts: string[]) => Promise<TranslationOutput>
type CachedTranslation = {
  key: string
  sourceSignature: string
  translation: QuestionTranslation
}

let translatorPromise: Promise<Translator> | null = null
let translationCacheDatabasePromise: Promise<IDBDatabase> | null = null
let inferenceQueue: Promise<void> = Promise.resolve()
const translationCache = new Map<string, Promise<QuestionTranslation>>()

function getSourceSignature(question: Question): string {
  return JSON.stringify([
    question.prompt,
    question.options.map((option) => option.text),
    question.explanation,
  ])
}

function getTranslationKey(sourceFile: string, question: Question): string {
  return JSON.stringify([modelId, sourceFile, question.id])
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isQuestionTranslation(value: unknown): value is QuestionTranslation {
  return isRecord(value) &&
    typeof value.prompt === 'string' &&
    Array.isArray(value.optionTexts) &&
    value.optionTexts.every((text) => typeof text === 'string') &&
    (typeof value.explanation === 'string' || value.explanation === null)
}

function openTranslationCache(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  if (translationCacheDatabasePromise) return translationCacheDatabasePromise

  const databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(translationCacheDatabase, 1)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(translationCacheStore)) {
        database.createObjectStore(translationCacheStore, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => {
      const database = request.result
      database.onversionchange = () => {
        database.close()
        translationCacheDatabasePromise = null
      }
      resolve(database)
    }
    request.onerror = () => reject(new Error(
      `No se pudo abrir la caché de traducciones: ${request.error?.message ?? 'error desconocido'}`,
    ))
    request.onblocked = () => reject(new Error('La caché de traducciones está bloqueada por otra pestaña.'))
  })
  const cachedDatabasePromise = databasePromise.catch((error: unknown) => {
    translationCacheDatabasePromise = null
    throw error
  })
  translationCacheDatabasePromise = cachedDatabasePromise
  return cachedDatabasePromise
}

async function readCachedTranslation(
  key: string,
  sourceSignature: string,
): Promise<QuestionTranslation | null> {
  const database = await openTranslationCache()
  if (!database) return null

  const stored = await new Promise<unknown>((resolve, reject) => {
    const transaction = database.transaction(translationCacheStore, 'readonly')
    const request = transaction.objectStore(translationCacheStore).get(key)
    let result: unknown
    request.onsuccess = () => {
      result = request.result
    }
    request.onerror = () => reject(new Error(
      `No se pudo leer la caché de traducciones: ${request.error?.message ?? 'error desconocido'}`,
    ))
    transaction.oncomplete = () => resolve(result)
    transaction.onerror = () => reject(new Error(
      `No se pudo leer la caché de traducciones: ${transaction.error?.message ?? 'error desconocido'}`,
    ))
    transaction.onabort = () => reject(new Error('Se canceló la lectura de la caché de traducciones.'))
  })

  if (
    !isRecord(stored) ||
    stored.sourceSignature !== sourceSignature ||
    !isQuestionTranslation(stored.translation)
  ) {
    return null
  }
  return stored.translation
}

async function writeCachedTranslation(
  key: string,
  sourceSignature: string,
  translation: QuestionTranslation,
): Promise<boolean> {
  const database = await openTranslationCache()
  if (!database) return false

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(translationCacheStore, 'readwrite')
    transaction.objectStore(translationCacheStore).put({
      key,
      sourceSignature,
      translation,
    } satisfies CachedTranslation)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(new Error(
      `No se pudo guardar la caché de traducciones: ${transaction.error?.message ?? 'error desconocido'}`,
    ))
    transaction.onabort = () => reject(new Error('Se canceló el guardado de la caché de traducciones.'))
  })
  return true
}

async function loadTranslator(onProgress: TranslationProgress): Promise<Translator> {
  if (!translatorPromise) {
    translatorPromise = (async () => {
      try {
        const { pipeline } = await import('@huggingface/transformers')
        const translationPipeline = await pipeline('translation', modelId, {
          dtype: 'q8',
          progress_callback: (progress: ProgressInfo) => {
            if (progress.status === 'progress' || progress.status === 'progress_total') {
              onProgress(progress.progress)
            }
          },
        })
        return (texts: string[]) => translationPipeline(texts)
      } catch (error) {
        translatorPromise = null
        throw new Error(
          'No se pudo cargar el modelo de traducción. Comprueba tu conexión e inténtalo de nuevo.',
          { cause: error },
        )
      }
    })()
  }
  return translatorPromise
}

function runInQueue<T>(task: () => Promise<T>): Promise<T> {
  const result = inferenceQueue.then(task)
  inferenceQueue = result.then(() => undefined, () => undefined)
  return result
}

async function translateQuestionText(
  sourceFile: string,
  question: Question,
  onProgress: TranslationProgress,
  onCacheWarning?: TranslationCacheWarning,
): Promise<QuestionTranslation> {
  const key = getTranslationKey(sourceFile, question)
  const sourceSignature = getSourceSignature(question)
  const canCacheTranslations = typeof indexedDB !== 'undefined'
  if (!canCacheTranslations) {
    onCacheWarning?.('Este navegador no permite guardar traducciones para usarlas otra vez.')
  } else {
    try {
      const cachedTranslation = await readCachedTranslation(key, sourceSignature)
      if (cachedTranslation?.optionTexts.length === question.options.length) {
        return cachedTranslation
      }
    } catch {
      onCacheWarning?.('No se pudo leer la caché local; se volverá a traducir esta pregunta.')
    }
  }

  const sourceTexts = [
    question.prompt,
    ...question.options.map((option) => option.text),
    ...(question.explanation === null ? [] : [question.explanation]),
  ]

  const translator = await loadTranslator(onProgress)
  let output: TranslationOutput
  try {
    output = await translator(sourceTexts)
  } catch (error) {
    throw new Error('No se pudo traducir la pregunta. Vuelve a intentarlo.', { cause: error })
  }

  if (
    !Array.isArray(output) ||
    output.length !== sourceTexts.length ||
    output.some((item) => !isRecord(item) || typeof item.translation_text !== 'string')
  ) {
    throw new Error('El modelo devolvió una traducción incompleta.')
  }

  let index = 0
  const prompt = output[index++].translation_text
  const optionTexts = question.options.map(() => output[index++].translation_text)
  const explanation = question.explanation === null
    ? null
    : output[index].translation_text

  const translation = { prompt, optionTexts, explanation }
  if (canCacheTranslations) {
    try {
      const wasCached = await writeCachedTranslation(key, sourceSignature, translation)
      if (!wasCached) {
        onCacheWarning?.('La traducción estará disponible solo durante esta sesión.')
      }
    } catch {
      onCacheWarning?.('No se pudo guardar esta traducción en el dispositivo.')
    }
  }
  return translation
}

export function translateQuestion(
  sourceFile: string,
  question: Question,
  onProgress: TranslationProgress,
  onCacheWarning?: TranslationCacheWarning,
): Promise<QuestionTranslation> {
  const key = JSON.stringify([
    getTranslationKey(sourceFile, question),
    getSourceSignature(question),
  ])
  const cachedTranslation = translationCache.get(key)
  if (cachedTranslation) return cachedTranslation

  const translation = runInQueue(() =>
    translateQuestionText(sourceFile, question, onProgress, onCacheWarning))
    .catch((error: unknown) => {
      translationCache.delete(key)
      throw error
    })
  translationCache.set(key, translation)
  return translation
}
