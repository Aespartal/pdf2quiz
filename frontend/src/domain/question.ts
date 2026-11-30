export type QuestionType = 'single' | 'multiple' | 'hotspot' | 'drag-drop'

export type Option = {
  id: string
  text: string
}

export type Interaction = {
  kind: 'order' | 'match'
  items: { id: string; text: string }[]
  targets: { id: string; label: string }[]
  correct_placements: Record<string, string>
}

export type Question = {
  id: number
  number: string
  type: QuestionType
  prompt: string
  options: Option[]
  correct_answers: string[]
  explanation: string | null
  images?: string[]
  interaction?: Interaction
}

export function matchesInteractionSolution(
  interaction: Interaction,
  placements: Record<string, string>,
): boolean {
  return (
    Object.keys(placements).length === interaction.targets.length &&
    interaction.targets.every(
      (target) =>
        Object.hasOwn(placements, target.id) &&
        placements[target.id] === interaction.correct_placements[target.id],
    )
  )
}
