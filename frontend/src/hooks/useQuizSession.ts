import { useCallback, useState } from 'react'
import type { Exam } from '../domain/exam'
import type { Question } from '../domain/question'
import type { QuizAnswer } from '../domain/quiz'

type SessionState = {
  questionIndex: number
  selectedOptions: string[]
  solutionRevealed: boolean
  answers: QuizAnswer[]
}

function createSessionState(): SessionState {
  return {
    questionIndex: 0,
    selectedOptions: [],
    solutionRevealed: false,
    answers: [],
  }
}

function answersMatch(selected: readonly string[], correct: readonly string[]): boolean {
  return selected.length === correct.length && correct.every((answer) => selected.includes(answer))
}

export function useQuizSession(exam: Exam | null) {
  const [state, setState] = useState<SessionState>(createSessionState)
  const currentQuestion: Question | null = exam?.questions[state.questionIndex] ?? null
  const currentAnswer = currentQuestion
    ? state.answers.find((answer) => answer.questionId === currentQuestion.id) ?? null
    : null

  const selectOption = useCallback((optionId: string) => {
    if (!currentQuestion || currentQuestion.type === 'hotspot' || currentQuestion.type === 'drag-drop') {
      return
    }

    setState((current) => {
      if (current.answers.some((answer) => answer.questionId === currentQuestion.id)) return current
      if (currentQuestion.type === 'single') {
        return { ...current, selectedOptions: [optionId] }
      }

      const selectedOptions = current.selectedOptions.includes(optionId)
        ? current.selectedOptions.filter((selected) => selected !== optionId)
        : [...current.selectedOptions, optionId]
      return { ...current, selectedOptions }
    })
  }, [currentQuestion])

  const revealSolution = useCallback(() => {
    setState((current) => ({ ...current, solutionRevealed: true }))
  }, [])

  const recordAnswer = useCallback((correct: boolean) => {
    if (!currentQuestion) return
    setState((current) => {
      if (current.answers.some((answer) => answer.questionId === currentQuestion.id)) return current
      return {
        ...current,
        solutionRevealed: true,
        answers: [
          ...current.answers,
          {
            questionId: currentQuestion.id,
            questionNumber: currentQuestion.number,
            correct,
          },
        ],
      }
    })
  }, [currentQuestion])

  const submitAnswer = useCallback(() => {
    if (!currentQuestion) return
    recordAnswer(answersMatch(state.selectedOptions, currentQuestion.correct_answers))
  }, [currentQuestion, recordAnswer, state.selectedOptions])

  const advance = useCallback(() => {
    if (!currentQuestion || !currentAnswer) return
    setState((current) => ({
      ...current,
      questionIndex: current.questionIndex + 1,
      selectedOptions: [],
      solutionRevealed: false,
    }))
  }, [currentAnswer, currentQuestion])

  const reset = useCallback(() => setState(createSessionState()), [])

  return {
    currentQuestion,
    questionIndex: state.questionIndex,
    selectedOptions: state.selectedOptions,
    solutionRevealed: state.solutionRevealed,
    answers: state.answers,
    currentAnswer,
    isComplete: Boolean(exam && state.questionIndex >= exam.questions.length),
    selectOption,
    revealSolution,
    recordAnswer,
    submitAnswer,
    advance,
    reset,
  }
}
