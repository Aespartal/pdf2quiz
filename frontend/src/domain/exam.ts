import type { Interaction, Option, Question, QuestionType } from './question'

export type { Option, Question, QuestionType } from './question'

export type Exam = {
  title: string
  source_file: string
  total_questions: number
  questions: Question[]
}

export type ExamValidationResult =
  | { valid: true; exam: Exam }
  | { valid: false; errors: string[] }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isString = (value: unknown): value is string => typeof value === 'string'

const isNonEmptyString = (value: unknown): value is string =>
  isString(value) && value.trim().length > 0

function validateInteraction(value: unknown): Interaction | null {
  if (!isRecord(value) || (value.kind !== 'order' && value.kind !== 'match')) return null
  if (
    !Array.isArray(value.items) ||
    value.items.length < 2 ||
    value.items.some((item) =>
      !isRecord(item) || !isNonEmptyString(item.id) || !isNonEmptyString(item.text)) ||
    !Array.isArray(value.targets) ||
    value.targets.length < 2 ||
    value.targets.some((target) =>
      !isRecord(target) || !isNonEmptyString(target.id) || !isNonEmptyString(target.label)) ||
    !isRecord(value.correct_placements)
  ) {
    return null
  }

  const items = value.items as { id: string; text: string }[]
  const targets = value.targets as { id: string; label: string }[]
  const placements = value.correct_placements
  const itemIds = items.map((item) => item.id)
  const targetIds = targets.map((target) => target.id)
  const placementIds = Object.keys(placements)
  const placementItems = Object.values(placements)

  if (
    new Set(itemIds).size !== itemIds.length ||
    new Set(targetIds).size !== targetIds.length ||
    targetIds.length !== placementIds.length ||
    targetIds.some((id) => !Object.hasOwn(placements, id)) ||
    placementItems.some((id) => typeof id !== 'string' || !itemIds.includes(id)) ||
    (value.kind === 'order' && (
      itemIds.length !== targetIds.length ||
      new Set(placementItems).size !== itemIds.length ||
      itemIds.some((id) => !placementItems.includes(id))
    ))
  ) {
    return null
  }

  return {
    kind: value.kind,
    items,
    targets,
    correct_placements: placements as Record<string, string>,
  }
}

export function validateExam(value: unknown): ExamValidationResult {
  const errors: string[] = []
  if (!isRecord(value)) {
    return { valid: false, errors: ['El JSON debe contener un objeto de examen.'] }
  }

  const { title, source_file: sourceFile, total_questions: totalQuestions, questions } = value
  if (!isString(title)) errors.push('title debe ser texto.')
  if (!isString(sourceFile)) errors.push('source_file debe ser texto.')
  if (typeof totalQuestions !== 'number' || !Number.isInteger(totalQuestions)) {
    errors.push('total_questions debe ser un entero.')
  }
  if (!Array.isArray(questions)) {
    errors.push('questions debe ser una lista.')
  } else {
    questions.forEach((question, questionIndex) => {
      const path = `Pregunta ${questionIndex + 1}`
      if (!isRecord(question)) {
        errors.push(`${path}: debe ser un objeto.`)
        return
      }

      const {
        id,
        number,
        type,
        prompt,
        options: rawOptions,
        correct_answers: correctAnswers,
        explanation,
        images,
        interaction: rawInteraction,
      } = question
      if (typeof id !== 'number' || !Number.isInteger(id)) {
        errors.push(`${path}: id debe ser un entero.`)
      }
      if (typeof number !== 'string') errors.push(`${path}: number debe ser texto.`)
      if (!isNonEmptyString(prompt)) errors.push(`${path}: falta el enunciado.`)
      const isVisualQuestion = type === 'hotspot' || type === 'drag-drop'
      if (type !== undefined && type !== 'single' && type !== 'multiple' && !isVisualQuestion) {
        errors.push(`${path}: type no es válido.`)
      }
      const options = isVisualQuestion && rawOptions === undefined ? [] : rawOptions

      if (!Array.isArray(options)) {
        errors.push(`${path}: options debe ser una lista.`)
      } else {
        options.forEach((option, optionIndex) => {
          if (!isRecord(option) || !isString(option.id) || !isNonEmptyString(option.text)) {
            errors.push(`${path}: la opción ${optionIndex + 1} no es válida.`)
          }
        })
      }

      const normalizedAnswers =
        isVisualQuestion && correctAnswers === undefined ? [] : correctAnswers
      if (!Array.isArray(normalizedAnswers)) {
        errors.push(`${path}: correct_answers debe ser una lista.`)
      } else if (normalizedAnswers.some((answer) => typeof answer !== 'string')) {
        errors.push(`${path}: correct_answers debe contener texto.`)
      } else if (!isVisualQuestion && normalizedAnswers.length === 0) {
        errors.push(`${path}: necesita al menos una respuesta correcta.`)
      } else if (!isVisualQuestion && Array.isArray(options)) {
        const optionIds = new Set(
          options.filter(isRecord).map((option) => option.id).filter((id): id is string => typeof id === 'string'),
        )
        if (normalizedAnswers.some((answer) => typeof answer !== 'string' || !optionIds.has(answer))) {
          errors.push(`${path}: una respuesta correcta no coincide con ninguna opción.`)
        }
      }

      if (isVisualQuestion && !isNonEmptyString(explanation)) {
        errors.push(`${path}: las preguntas visuales necesitan una explicación no vacía.`)
      }
      if (rawInteraction !== undefined && rawInteraction !== null) {
        const interaction = validateInteraction(rawInteraction)
        if (!interaction) errors.push(`${path}: interaction no es válida.`)
        if (type !== 'drag-drop') {
          errors.push(`${path}: interaction solo se permite en preguntas drag-drop.`)
        }
      }
      if (explanation !== undefined && explanation !== null && typeof explanation !== 'string') {
        errors.push(`${path}: explanation debe ser texto o null.`)
      }
      if (images !== undefined && (!Array.isArray(images) || images.some((image) => !isNonEmptyString(image)))) {
        errors.push(`${path}: images debe ser una lista de rutas o imágenes.`)
      }
    })
  }

  if (errors.length > 0) return { valid: false, errors }

  const normalizedQuestions = (questions as Record<string, unknown>[]).map((question) => {
    const answers = (question.correct_answers as string[] | undefined) ?? []
    const type: QuestionType =
      question.type === 'hotspot' || question.type === 'drag-drop'
        ? question.type
        : answers.length > 1 || question.type === 'multiple'
          ? 'multiple'
          : 'single'
    return {
      id: question.id as number,
      number: question.number as string,
      type,
      prompt: question.prompt as string,
      options: (question.options as Option[] | undefined) ?? [],
      correct_answers: answers,
      explanation: (question.explanation as string | null | undefined) ?? null,
      images: (question.images as string[] | undefined) ?? [],
      ...(question.interaction === undefined || question.interaction === null
        ? {}
        : { interaction: validateInteraction(question.interaction) ?? undefined }),
    }
  })

  return {
    valid: true,
    exam: {
      title: title as string,
      source_file: sourceFile as string,
      total_questions: totalQuestions as number,
      questions: normalizedQuestions,
    },
  }
}
