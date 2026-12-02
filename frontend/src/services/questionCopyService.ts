import type { Question } from '../domain/question'

export type DisplayOption = {
  id: string
  label: string
  text: string
}

export function isQuestionSolutionVisible(
  question: Question,
  isExamMode: boolean,
  solutionRevealed: boolean,
): boolean {
  const isVisualQuestion = question.type === 'hotspot' ||
    (question.type === 'drag-drop' && !question.interaction)
  return solutionRevealed && (!isExamMode || isVisualQuestion)
}

export function createQuestionCopyText(
  question: Question,
  prompt: string,
  options: DisplayOption[],
): string {
  const sections = [`Pregunta ${question.number}`, prompt]

  if (question.interaction) {
    sections.push(
      `Destinos:\n${question.interaction.targets.map((target) => `- ${target.label}`).join('\n')}`,
      `Elementos disponibles:\n${question.interaction.items.map((item) => `- ${item.text}`).join('\n')}`,
    )
  } else if (options.length > 0) {
    sections.push(`Opciones:\n${options.map(({ label, text }) => `${label}. ${text}`).join('\n')}`)
  }

  return sections.join('\n\n')
}

export function createQuestionSolutionCopyText(
  question: Question,
  options: DisplayOption[],
  explanation: string | null,
): string {
  const sections = [`Pregunta ${question.number} — solución`]

  if (question.interaction) {
    const placements = question.interaction.targets.map((target) => {
      const correctItemId = question.interaction?.correct_placements[target.id]
      const correctItem = question.interaction?.items.find((item) => item.id === correctItemId)
      return `${target.label}: ${correctItem?.text ?? ''}`
    })
    sections.push(`Respuesta correcta:\n${placements.join('\n')}`)
  } else if (question.options.length > 0) {
    const correctOptions = options.filter((option) =>
      question.correct_answers.includes(option.id))
    sections.push(
      `Respuesta correcta:\n${correctOptions
        .map(({ label, text }) => `${label}. ${text}`)
        .join('\n')}`,
    )
  }

  if (explanation?.trim()) sections.push(`Por qué:\n${explanation}`)
  return sections.join('\n\n')
}
