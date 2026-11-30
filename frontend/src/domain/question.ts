export type QuestionType = 'single' | 'multiple' | 'hotspot' | 'drag-drop'

export type Option = {
  id: string
  text: string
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
}
