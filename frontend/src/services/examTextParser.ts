import type { Exam, Question } from '../domain/exam'
import type { ParseResult } from '../domain/parseResult'
import { validateExam } from '../domain/exam'

const NOISE_LINE_RE =
  /^\s*(?:Page\s+\d+(?:\s+of\s+\d+)?|-?\s*\d+\s*-?|(?:PL\s*)?Pass\s*Leader.*|Leader\s+of\s+IT\s+Certifications.*|https?:\/\/\S+)\s*$/i
const QUESTION_SPLIT_RE =
  /(?:^|\n)(?:QUESTION|PREGUNTA)\s*(?:NO\.?|#)?\s*(\d+)\b[:.-]?\s*/gim
const OPTION_LINE_RE = /^([A-H])[.)]\s+(.*)/
const ANSWER_LINE_RE =
  /^(?:Correct\s+Answer|Answer|Respuesta(?:\s+correcta)?)\s*:\s*([A-H](?:[\s,]*[A-H])*)?\s*$/i
const ANSWER_LABEL_RE = /^(?:Correct\s+Answer|Answer|Respuesta(?:\s+correcta)?)\s*:/i
const EXPLANATION_LINE_RE = /^(?:Explanation|Explicaci[oó]n|Reference|Referencia)\s*:\s*(.*)/i
const VISUAL_TYPE_LINE_RE = /^(Hotspot\s+Question|Drag\s*(?:and|&)\s*Drop\s+Question)$/i
const ANSWER_AREA_LINE_RE = /^Answer\s+Area\s*:?\s*$/i

type ParsedQuestion = { question: Question | null; warning?: string }

function parseQuestionBlock(index: number, number: string, block: string): ParsedQuestion {
  const lines = block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const visualType = lines
    .map((line) => VISUAL_TYPE_LINE_RE.exec(line))
    .find((match) => match !== null)?.[1]
  const questionType: Question['type'] = visualType
    ? visualType.toLowerCase().startsWith('hotspot')
      ? 'hotspot'
      : 'drag-drop'
    : 'single'
  const promptLines: string[] = []
  const options: Question['options'] = []
  let correctAnswers: string[] = []
  const explanationLines: string[] = []
  let state: 'prompt' | 'options' | 'visual-area' | 'explanation' = 'prompt'

  for (const line of lines) {
    const answerMatch = ANSWER_LINE_RE.exec(line)
    if (answerMatch) {
      correctAnswers = answerMatch[1]?.toUpperCase().match(/[A-H]/g) ?? []
      state = 'explanation'
      continue
    }

    if (visualType && ANSWER_LABEL_RE.test(line)) {
      state = 'explanation'
      continue
    }

    const explanationMatch = EXPLANATION_LINE_RE.exec(line)
    if (explanationMatch) {
      state = 'explanation'
      const rest = explanationMatch[1].trim()
      if (rest) explanationLines.push(rest)
      continue
    }

    if (visualType && ANSWER_AREA_LINE_RE.test(line)) {
      state = 'visual-area'
      continue
    }

    if (VISUAL_TYPE_LINE_RE.test(line)) continue

    const optionMatch = OPTION_LINE_RE.exec(line)
    if (optionMatch && (state === 'prompt' || state === 'options')) {
      state = 'options'
      options.push({ id: optionMatch[1].toUpperCase(), text: optionMatch[2].trim() })
      continue
    }

    if (state === 'visual-area') continue

    if (state === 'prompt') promptLines.push(line)
    else if (state === 'options' && options.length > 0) {
      options[options.length - 1].text += ` ${line}`
    } else explanationLines.push(line)
  }

  if (promptLines.length === 0) {
    return { question: null }
  }

  const candidate = {
    id: index,
    number,
    type: questionType === 'single' && correctAnswers.length > 1
      ? 'multiple'
      : questionType,
    prompt: promptLines.join('\n').trim(),
    options,
    correct_answers: correctAnswers,
    explanation: explanationLines.join('\n').trim() || null,
    images: [],
  }
  const validation = validateExam({
    title: 'Temporary',
    source_file: 'Temporary.pdf',
    total_questions: 1,
    questions: [candidate],
  })

  if (!validation.valid) return { question: null, warning: validation.errors[0] }
  return { question: validation.exam.questions[0] }
}

function titleFromFileName(fileName: string): string {
  const stem = fileName.replace(/\.[^.]+$/, '')
  return stem
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function parseExamText(text: string, sourceFile: string, pages = 0): ParseResult {
  const cleanedText = text
    .split(/\r?\n/)
    .filter((line) => !NOISE_LINE_RE.test(line))
    .join('\n')
  const markers = [...cleanedText.matchAll(QUESTION_SPLIT_RE)]
  if (markers.length === 0) {
    return {
      success: false,
      error: {
        code: 'NO_QUESTIONS',
        message: 'No se encontraron preguntas. Comprueba que el PDF contiene texto seleccionable.',
      },
      warnings: [],
    }
  }

  const questions: Question[] = []
  const warnings: string[] = []
  markers.forEach((marker, index) => {
    const start = (marker.index ?? 0) + marker[0].length
    const end = markers[index + 1]?.index ?? cleanedText.length
    const parsed = parseQuestionBlock(index + 1, marker[1], cleanedText.slice(start, end))
    if (parsed.question) questions.push(parsed.question)
    else {
      warnings.push(
        parsed.warning
          ? `Pregunta ${marker[1]} omitida: ${parsed.warning}`
          : `Pregunta ${marker[1]} omitida: faltan enunciado, opciones o respuesta correcta.`,
      )
    }
  })

  if (questions.length === 0) {
    return {
      success: false,
      error: {
        code: 'NO_QUESTIONS',
        message: 'Se encontró texto de preguntas, pero ninguna pudo validarse. Revisa el formato del PDF.',
      },
      warnings,
    }
  }

  const exam: Exam = {
    title: titleFromFileName(sourceFile),
    source_file: sourceFile,
    total_questions: questions.length,
    questions,
  }
  return {
    success: true,
    exam,
    stats: {
      pages,
      detectedBlocks: markers.length,
      parsedQuestions: questions.length,
      skippedBlocks: markers.length - questions.length,
    },
    warnings,
  }
}
