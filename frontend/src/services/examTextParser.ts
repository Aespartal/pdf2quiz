import { formatExamTitleFromSource, type Exam, type Question } from '../domain/exam'
import type { ParseResult } from '../domain/parseResult'
import type { Interaction } from '../domain/question'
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
const ORDERED_STEP_LINE_RE = /^Step\s+(\d+)\s*:\s*(.+?)\s*$/i
const MATCH_BOX_LINE_RE = /^Box\s+(\d+)\s*:\s*(.+?)\s*$/i
const REQUIREMENT_LINE_RE = /^[-•]\s+(.+?)\s*$/

type ParsedQuestion = { question: Question | null; warning?: string }

function extractTextInteraction(
  promptLines: string[],
  explanationLines: string[],
): Interaction | null {
  const prompt = promptLines.join('\n')
  const steps = explanationLines.flatMap((line) => {
    const match = ORDERED_STEP_LINE_RE.exec(line)
    return match ? [{ number: Number(match[1]), text: match[2].trim() }] : []
  })
  if (/\b(?:in sequence|correct order|arrange .*order)\b/i.test(prompt)) {
    if (
      steps.length >= 2 &&
      steps.every((step, index) => step.number === index + 1)
    ) {
      return {
        kind: 'order',
        items: steps.map((step) => ({
          id: `item-${step.number}`,
          text: step.text,
        })),
        targets: steps.map((step) => ({
          id: `position-${step.number}`,
          label: String(step.number),
        })),
        correct_placements: Object.fromEntries(
          steps.map((step) => [`position-${step.number}`, `item-${step.number}`]),
        ),
      }
    }
    return null
  }

  const requirementQuestionIndex = promptLines.findIndex((line) =>
    /\bfor each requirement\b/i.test(line))
  const requirementLines = requirementQuestionIndex >= 0
    ? promptLines.slice(0, requirementQuestionIndex)
    : promptLines
  const requirements: string[] = []
  for (const line of requirementLines) {
    const match = REQUIREMENT_LINE_RE.exec(line)
    if (match) requirements.push(match[1].trim())
    else if (requirements.length > 0) {
      requirements[requirements.length - 1] += ` ${line}`
    }
  }
  const boxes = explanationLines.flatMap((line) => {
    const match = MATCH_BOX_LINE_RE.exec(line)
    return match ? [{ number: Number(match[1]), text: match[2].trim() }] : []
  })
  if (
    /\bfor each requirement\b/i.test(prompt) &&
    requirements.length >= 2 &&
    boxes.length === requirements.length &&
    boxes.every((box, index) => box.number === index + 1)
  ) {
    return {
      kind: 'match',
      items: boxes.map((box) => ({
        id: `item-${box.number}`,
        text: box.text,
      })),
      targets: requirements.map((label, index) => ({
        id: `target-${index + 1}`,
        label,
      })),
      correct_placements: Object.fromEntries(
        boxes.map((box, index) => [`target-${index + 1}`, `item-${box.number}`]),
      ),
    }
  }
  return null
}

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

  const interaction = questionType === 'drag-drop'
    ? extractTextInteraction(promptLines, explanationLines)
    : null
  const warning = questionType === 'drag-drop' && !interaction
    ? `Pregunta ${number}: no se pudo convertir a interacción textual; se conserva como pregunta visual.`
    : undefined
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
    ...(interaction ? { interaction } : {}),
  }
  const validation = validateExam({
    title: 'Temporary',
    source_file: 'Temporary.pdf',
    total_questions: 1,
    questions: [candidate],
  })

  if (!validation.valid) return { question: null, warning: validation.errors[0] }
  return { question: validation.exam.questions[0], warning }
}

export function titleFromFileName(fileName: string): string {
  return formatExamTitleFromSource(fileName)
}

export function parseExamText(text: string, sourceFile: string, pages = 0): ParseResult {
  const cleanedText = text
    .split(/\r?\n/)
    .filter((line) => !NOISE_LINE_RE.test(line))
    .join('\n')
  const markers = [...cleanedText.matchAll(QUESTION_SPLIT_RE)]
  if (markers.length === 0) {
    const message = 'No se encontraron preguntas. Comprueba que el PDF contiene texto seleccionable.'
    return {
      success: false,
      error: {
        code: 'NO_QUESTIONS',
        message,
      },
      warnings: [],
      diagnostics: [{
        severity: 'error',
        code: 'NO_QUESTION_MARKERS',
        message,
      }],
    }
  }

  const questions: Question[] = []
  const warnings: string[] = []
  markers.forEach((marker, index) => {
    const start = (marker.index ?? 0) + marker[0].length
    const end = markers[index + 1]?.index ?? cleanedText.length
    const parsed = parseQuestionBlock(index + 1, marker[1], cleanedText.slice(start, end))
    if (parsed.question) {
      questions.push(parsed.question)
      if (parsed.warning) warnings.push(parsed.warning)
    }
    else {
      warnings.push(
        parsed.warning
          ? `Pregunta ${marker[1]} omitida: ${parsed.warning}`
          : `Pregunta ${marker[1]} omitida: faltan enunciado, opciones o respuesta correcta.`,
      )
    }
  })

  if (questions.length === 0) {
    const message = 'Se encontró texto de preguntas, pero ninguna pudo validarse. Revisa el formato del PDF.'
    return {
      success: false,
      error: {
        code: 'NO_QUESTIONS',
        message,
      },
      warnings,
      diagnostics: [
        {
          severity: 'error',
          code: 'NO_VALID_QUESTIONS',
          message,
        },
        ...warnings.map((warning): import('../domain/parseResult').ParseDiagnostic => ({
          severity: 'warning',
          code: 'SKIPPED_BLOCK',
          message: warning,
        })),
      ],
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
    diagnostics: warnings.map((warning): import('../domain/parseResult').ParseDiagnostic => ({
      severity: 'warning',
      code: warning.includes('no se pudo convertir')
        ? 'AMBIGUOUS_INTERACTION'
        : 'SKIPPED_BLOCK',
      message: warning,
      questionNumber: /\bPregunta\s+(\d+)/i.exec(warning)?.[1],
    })),
  }
}
